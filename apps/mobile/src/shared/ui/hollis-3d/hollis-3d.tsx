/**
 * Live Hollis: a procedural toon tortoise drawn with three.js through expo-gl, mounted by @react-three/fiber's
 * native Canvas. He breathes, blinks, turns his head slowly toward a tap and gives a small lift when tapped.
 *
 * `LiveHollis` is the home's canvas. It renders only while `active` (the screen is focused and the app is in
 * the foreground); otherwise the frame loop is 'never', so a hidden Hollis costs no GPU or JS frames.
 * `Hollis3D` is the dev route: the same scene full screen with a frame-pacing readout (JS-thread frames handed
 * to expo-gl, i.e. the rate the scene is actually redrawn at).
 * Imported directly by routes, never through the ui index, so three loads only where Hollis is shown.
 */
// Must run before three loads (see the file).
import './process-shim';
import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { INK, INK_SOFT } from '../theme';
import { createAnimator, type Tap } from './animate';
import { buildLights, buildTortoise } from './model';
import { RUN_MS, createPacingMeter, type PacingReading } from './motion';
import { SKY } from './palette';

const FOV_DEG = 36;
/** Half the width the camera must show: the tortoise, its turned head and a margin. */
const HALF_WIDTH = 1.95;
const MIN_DISTANCE = 5.5;

/** Backs the camera off on narrow (portrait) canvases so the whole tortoise stays in frame. */
function CameraFit() {
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  useEffect(() => {
    const halfFov = (FOV_DEG * Math.PI) / 360;
    const distance = Math.max(MIN_DISTANCE, HALF_WIDTH / (Math.tan(halfFov) * (width / height)));
    // A little above him, looking down, so the lawn fills the lower window and he sits at its centre.
    camera.position.set(0, distance * 0.42, distance);
    camera.lookAt(0, 0.35, 0);
    camera.updateProjectionMatrix();
  }, [camera, width, height]);
  return null;
}

interface TortoiseProps {
  readonly tap: RefObject<Tap>;
  readonly onPacing?: ((reading: PacingReading) => void) | undefined;
}

function Tortoise({ tap, onPacing }: TortoiseProps) {
  const parts = useMemo(buildTortoise, []);
  const lights = useMemo(buildLights, []);
  const animate = useMemo(() => createAnimator(parts), [parts]);
  const meter = useMemo(createPacingMeter, []);
  const clock = useRef(0);
  useEffect(
    () => () => {
      parts.dispose();
    },
    [parts],
  );
  useFrame((_, delta) => {
    // A resumed app or screen can report one huge delta; cap it so the pose does not jump.
    const dt = Math.min(delta, 0.1);
    clock.current += dt;
    animate(clock.current, dt, tap.current);
    if (onPacing !== undefined && meter.tick(delta * 1000, clock.current * 1000)) onPacing(meter.read());
  });
  return (
    <>
      <primitive object={lights} />
      <primitive object={parts.root} />
    </>
  );
}

export interface LiveHollisProps {
  /** Render frames only while true (screen focused, app in the foreground). */
  readonly active: boolean;
  /** Screen-reader name for the canvas; the caller's copy. */
  readonly label: string;
  readonly hint?: string;
  readonly onPacing?: (reading: PacingReading) => void;
  readonly onTap?: () => void;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

export function LiveHollis({ active, label, hint, onPacing, onTap, style, testID }: LiveHollisProps) {
  const tap = useRef<Tap>({ x: 0, y: 0, seq: 0 });
  const size = useRef({ width: 1, height: 1 });
  const onLayout = (e: LayoutChangeEvent) => {
    size.current = { width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height };
  };
  const onTouchStart = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    tap.current = {
      x: (locationX / size.current.width) * 2 - 1,
      y: 1 - (locationY / size.current.height) * 2,
      seq: tap.current.seq + 1,
    };
    onTap?.();
  };
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityRole="image"
      {...(hint === undefined ? {} : { accessibilityHint: hint })}
      onLayout={onLayout}
      onTouchStart={onTouchStart}
      style={[styles.stage, style]}
      testID={testID}
    >
      <Canvas
        camera={{ fov: FOV_DEG, near: 0.1, far: 80 }}
        // No filmic tone mapping: the palette's colours land on screen as picked, not greyed.
        flat
        frameloop={active ? 'always' : 'never'}
        gl={{ antialias: true }}
      >
        <color attach="background" args={[SKY]} />
        <CameraFit />
        <Tortoise onPacing={onPacing} tap={tap} />
      </Canvas>
    </View>
  );
}

function runLine(p: PacingReading): string {
  const numbers = `avg ${p.averageFps.toFixed(1)} fps · ${String(p.frames)} frames · worst ${p.worstMs.toFixed(0)} ms · janky ${String(p.janky)}`;
  if (p.complete) return `${String(RUN_MS / 1000)} s run done · ${numbers}`;
  return `${String(RUN_MS / 1000)} s run ${(p.elapsedMs / 1000).toFixed(0)} s · ${numbers}`;
}

/** Dev only: Hollis full screen with the frame-pacing readout. Developer text, not user copy. */
export function Hollis3D() {
  const [pacing, setPacing] = useState<PacingReading | null>(null);
  return (
    <View style={styles.root} testID="hollis-3d">
      <LiveHollis active label="Hollis" onPacing={setPacing} />
      <View pointerEvents="none" style={styles.readout}>
        <Text style={styles.fps} testID="hollis-3d-fps">
          {pacing === null ? '… fps' : `${pacing.liveFps.toFixed(1)} fps`}
        </Text>
        <Text style={styles.run} testID="hollis-3d-run">
          {pacing === null ? 'warming up…' : runLine(pacing)}
        </Text>
        <Text style={styles.hint}>three.js · expo-gl · r3f native. Tap anywhere and Hollis looks there.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: SKY, flex: 1 },
  stage: { flex: 1 },
  readout: { left: 20, position: 'absolute', right: 20, top: 52 },
  fps: { color: INK, fontSize: 34, fontVariant: ['tabular-nums'], fontWeight: '700' },
  run: { color: INK, fontSize: 13, fontVariant: ['tabular-nums'], marginTop: 2 },
  hint: { color: INK_SOFT, fontSize: 12, marginTop: 4 },
});
