/**
 * Rig spike (owner W1; SPEC-021 §15 Wave 1, slice W1-S1). Fifteen placeholder parts (flat shapes, no AI pixels)
 * posed by the pure rig core in packages/character. One Reanimated frame callback runs the whole frame on the
 * UI thread: clamp inputs → blink/breath/glance → springs → FK → finiteness guard, then each part reads its
 * world matrix. The same callback measures frame pacing and the cost of `evaluateFrame` (a histogram, so p95
 * needs no sorting) and reports every 10 s. Emulator numbers are an indication only (SPEC-021 A1 needs real
 * phones). Results: docs/design/review/rig-spike.md.
 */
import { Canvas, Group, Oval, RoundedRect, type Matrix3 } from '@shopify/react-native-skia';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  AFF,
  B,
  createRigState,
  createStats,
  EYE,
  evaluateFrame,
  IN,
  NECK_DEFAULT,
  recordFrame,
  SPIKE_RIG,
  STAT,
  summariseStats,
  sweepInputs,
  type FrameSample,
  type RigState,
} from '../../../../packages/character/src/index';
import { Button, SCUTE_SWATCHES, Text, useTheme } from '../../../../packages/design-system/src/index';
import { GalleryFrame, Section } from '../../../../packages/design-system/src/gallery/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

const SEED = 7;
const WINDOW_MS = 10_000;
const IDENTITY: Matrix3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

type Rig = SharedValue<RigState | null>;

function clock(): number {
  'worklet';
  return typeof performance === 'undefined' ? Date.now() : performance.now();
}

function Part({
  rig,
  tick,
  bone,
  children,
}: {
  rig: Rig;
  tick: SharedValue<number>;
  bone: number;
  children: ReactNode;
}) {
  const matrix = useDerivedValue<Matrix3>(() => {
    const st = rig.value;
    if (st === null || tick.value < 0) return IDENTITY;
    const w = st.world;
    const o = bone * AFF;
    return [w[o] ?? 1, w[o + 2] ?? 0, w[o + 4] ?? 0, w[o + 1] ?? 0, w[o + 3] ?? 1, w[o + 5] ?? 0, 0, 0, 1];
  });
  return <Group matrix={matrix}>{children}</Group>;
}

const SHELL = SCUTE_SWATCHES[3];
const SKIN = SCUTE_SWATCHES[4];
const DARK = SCUTE_SWATCHES[0];

function Legs({ rig, tick }: { rig: Rig; tick: SharedValue<number> }) {
  const legs = [B.legFrontFar, B.legBackFar, B.legFrontNear, B.legBackNear];
  return legs.map((bone) => (
    <Part key={bone} rig={rig} tick={tick} bone={bone}>
      <RoundedRect x={-11} y={-4} width={22} height={44} r={9} color={SKIN.shadow} />
    </Part>
  ));
}

function Hollis({ rig, tick, eyeWhite }: { rig: Rig; tick: SharedValue<number>; eyeWhite: string }) {
  const neck = [B.neck0, B.neck1, B.neck2];
  return (
    <Group transform={[{ translateX: 150 }, { translateY: 160 }, { scale: 0.92 }]}>
      <Part rig={rig} tick={tick} bone={B.tail}>
        <RoundedRect x={-26} y={-6} width={30} height={12} r={6} color={SKIN.shadow} />
      </Part>
      <Legs rig={rig} tick={tick} />
      {neck.map((bone) => (
        <Part key={bone} rig={rig} tick={tick} bone={bone}>
          <RoundedRect x={-6} y={-10} width={30} height={20} r={10} color={SKIN.base} />
        </Part>
      ))}
      <Part rig={rig} tick={tick} bone={B.body}>
        <Oval x={-112} y={-78} width={224} height={110} color={SHELL.base} />
        <Oval x={-104} y={6} width={208} height={30} color={SHELL.shadow} />
      </Part>
      <Part rig={rig} tick={tick} bone={B.head}>
        <Oval x={-8} y={-20} width={48} height={34} color={SKIN.base} />
        <Oval
          x={10 - EYE.radius}
          y={-6 - EYE.radius}
          width={EYE.radius * 2}
          height={EYE.radius * 2}
          color={eyeWhite}
        />
      </Part>
      <Part rig={rig} tick={tick} bone={B.jaw}>
        <RoundedRect x={-8} y={-3} width={26} height={7} r={3} color={SKIN.shadow} />
      </Part>
      <Part rig={rig} tick={tick} bone={B.eye}>
        <Oval
          x={-EYE.pupil}
          y={-EYE.pupil}
          width={EYE.pupil * 2}
          height={EYE.pupil * 2}
          color={DARK.shadow}
        />
      </Part>
      <Part rig={rig} tick={tick} bone={B.lidUpper}>
        <RoundedRect
          x={-EYE.radius - 1}
          y={0}
          width={EYE.radius * 2 + 2}
          height={EYE.lidHeight}
          r={6}
          color={SKIN.light}
        />
      </Part>
    </Group>
  );
}

interface Pose {
  readonly gazeX: number;
  readonly neck: number;
  readonly blink: number;
}

interface LoopProps {
  readonly pose: Pose;
  readonly sweep: boolean;
  readonly reduce: boolean;
  readonly onReport: (line: string) => void;
}

/** One frame callback on the UI thread; per-frame state lives in preallocated shared values (no allocation). */
function useRigLoop({ pose, sweep, reduce, onReport }: LoopProps) {
  const rig = useSharedValue<RigState | null>(null);
  const tick = useSharedValue(0);
  const inputs = useSharedValue([0, 0, NECK_DEFAULT, 0, 0]);
  const swept = useSharedValue([0, 0, NECK_DEFAULT, 0, 0]);
  const stats = useSharedValue(createStats());
  const sample = useSharedValue<FrameSample>({ dt: 0, cost: 0, updated: false });
  const mode = useSharedValue(0);
  useEffect(() => {
    inputs.value = [pose.gazeX, 0, pose.neck, pose.blink, reduce ? 1 : 0];
    mode.value = sweep ? 1 : 0;
  }, [inputs, mode, pose, sweep, reduce]);
  useFrameCallback((f) => {
    let st = rig.value;
    if (st === null) {
      st = createRigState(SEED, SPIKE_RIG);
      rig.value = st;
    }
    const smp = sample.value;
    smp.dt = f.timeSincePreviousFrame ?? 1000 / 60;
    const raw = mode.value === 1 ? swept.value : inputs.value;
    if (mode.value === 1) sweepInputs(raw, f.timeSinceFirstFrame, inputs.value[IN.reduceMotion] ?? 0);
    const t0 = clock();
    smp.updated = evaluateFrame(st, raw, smp.dt);
    smp.cost = clock() - t0;
    if (smp.updated) tick.value += 1;
    const s = stats.value;
    recordFrame(s, smp);
    if ((s[STAT.elapsed] ?? 0) < WINDOW_MS) return;
    scheduleOnRN(onReport, summariseStats(s, mode.value === 1 ? 'sweep' : 'idle'));
    s.fill(0);
  });
  return { rig, tick };
}

function RigBody() {
  const [pose, setPose] = useState<Pose>({ gazeX: 0, neck: NECK_DEFAULT, blink: 0 });
  const [sweep, setSweep] = useState(true);
  const [lines, setLines] = useState<readonly string[]>([]);
  const theme = useTheme();
  const onReport = useCallback((line: string) => {
    setLines((xs) => [line, ...xs].slice(0, 8));
  }, []);
  const { rig, tick } = useRigLoop({ pose, sweep, reduce: theme.reduceMotion, onReport });
  const set = (p: Partial<Pose>) => () => {
    setSweep(false);
    setPose((x) => ({ ...x, ...p }));
  };
  return (
    <>
      <View style={styles.stage}>
        <Canvas style={styles.canvas}>
          <Hollis rig={rig} tick={tick} eyeWhite={theme.color.surface.card} />
        </Canvas>
      </View>
      <Section title="Inputs">
        <Button
          label={sweep ? 'Sweeping all inputs' : 'Sweep all inputs'}
          onPress={() => {
            setSweep(true);
          }}
        />
        <Button label="Look left" variant="secondary" onPress={set({ gazeX: -1 })} />
        <Button label="Look right" variant="secondary" onPress={set({ gazeX: 1 })} />
        <Button label="Neck in" variant="secondary" onPress={set({ neck: 0 })} />
        <Button label="Neck out" variant="secondary" onPress={set({ neck: 1 })} />
        <Button
          label={pose.blink === 1 ? 'Open eyes' : 'Close eyes'}
          variant="quiet"
          onPress={set({ blink: 1 - pose.blink })}
        />
      </Section>
      <Section title="Frame pacing (10 s windows)">
        {lines.length === 0 ? <Text tone="secondary">Measuring…</Text> : null}
        {lines.map((l, i) => (
          <Text key={`${String(i)}-${l}`} variant="tabular" testID={`rig-spike-line-${String(i)}`}>
            {l}
          </Text>
        ))}
      </Section>
    </>
  );
}

export default function RigSpike() {
  return (
    <GalleryFrame title="Rig spike" testID="dev-rig-spike">
      <RigBody />
    </GalleryFrame>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center' },
  canvas: { height: 280, width: 360 },
});
