/**
 * M0 spike S5 smoke (dev only): a rig-shaped Skia scene (body, head, blinking eyes, two swinging arms, a
 * blurred lamp glow and 24 drifting glints: ~35 draw ops, one blur) driven on the UI thread by one
 * Reanimated frame callback, as the Skia rig (ADR-0012) will be. The same callback records frame intervals,
 * so the numbers are UI-thread frame pacing, not JS-thread FPS. On the emulator this is an indication
 * only: the S5 pass/fail needs a low-end Android and an iPhone (DEFERRED). Owner: O (M0 spike); W1 keeps
 * or deletes it.
 */
import { BlurMask, Canvas, Circle, Group, RoundedRect } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { BRASS, INK, INK_SOFT } from './theme';

const RUN_MS = 10_000;
const JANK_MS = 1000 / 60 + 8; // a frame that took longer than ~1.5 vsyncs at 60 Hz
const GLINTS = Array.from({ length: 24 }, (_, i) => i);

function Glint({ i, t }: { readonly i: number; readonly t: SharedValue<number> }) {
  const cx = useDerivedValue(() => 30 + ((i * 37 + t.value * (20 + i)) % 300));
  const cy = useDerivedValue(() => 40 + ((i * 53) % 200) + Math.sin(t.value * 2 + i) * 8);
  return <Circle cx={cx} cy={cy} r={2 + (i % 3)} color={BRASS} opacity={0.6} />;
}

function Rig({ t }: { readonly t: SharedValue<number> }) {
  const blink = useDerivedValue(() => [{ scaleY: Math.sin(t.value * 1.3) > 0.97 ? 0.1 : 1 }]);
  const armL = useDerivedValue(() => [{ rotate: Math.sin(t.value * 1.7) * 0.5 }]);
  const armR = useDerivedValue(() => [{ rotate: -Math.sin(t.value * 1.7 + 1) * 0.5 }]);
  const sway = useDerivedValue(() => [{ translateX: Math.sin(t.value) * 6 }]);
  return (
    <Canvas style={styles.canvas}>
      <Circle cx={280} cy={60} r={36} color={BRASS} opacity={0.5}>
        <BlurMask blur={18} style="normal" />
      </Circle>
      {GLINTS.map((i) => (
        <Glint key={i} i={i} t={t} />
      ))}
      <Group transform={sway}>
        <RoundedRect x={130} y={120} width={100} height={120} r={30} color={INK_SOFT} />
        <Group origin={{ x: 135, y: 140 }} transform={armL}>
          <RoundedRect x={95} y={135} width={45} height={14} r={7} color={INK_SOFT} />
        </Group>
        <Group origin={{ x: 225, y: 140 }} transform={armR}>
          <RoundedRect x={220} y={135} width={45} height={14} r={7} color={INK_SOFT} />
        </Group>
        <Circle cx={180} cy={90} r={42} color={INK} />
        <Group origin={{ x: 180, y: 85 }} transform={blink}>
          <Circle cx={165} cy={85} r={6} color="white" />
          <Circle cx={195} cy={85} r={6} color="white" />
        </Group>
      </Group>
    </Canvas>
  );
}

/** Renders the rig for RUN_MS and then reports frame pacing. */
export function RigSmoke() {
  const t = useSharedValue(0);
  const frames = useSharedValue(0);
  const jank = useSharedValue(0);
  const worst = useSharedValue(0);
  const elapsed = useSharedValue(0);
  const [result, setResult] = useState('running for 10 s…');
  useFrameCallback((f) => {
    t.value = f.timeSinceFirstFrame / 1000;
    const dt = f.timeSincePreviousFrame;
    if (dt === null || elapsed.value >= RUN_MS) return;
    frames.value += 1;
    elapsed.value += dt;
    if (dt > JANK_MS) jank.value += 1;
    if (dt > worst.value) worst.value = dt;
  });
  useEffect(() => {
    const id = setTimeout(() => {
      const n = frames.get();
      const fps = (n * 1000) / Math.max(1, elapsed.get());
      setResult(
        `S5 avg ${fps.toFixed(1)} fps · frames ${String(n)} · janky ${String(jank.get())} · worst ${worst.get().toFixed(1)} ms`,
      );
    }, RUN_MS + 500);
    return () => {
      clearTimeout(id);
    };
  }, [frames, elapsed, jank, worst]);
  return (
    <View>
      <Rig t={t} />
      <Text style={styles.result} testID="spike-s5">
        {result}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { height: 280, width: 360 },
  result: { color: INK, fontSize: 14, marginTop: 8 },
});
