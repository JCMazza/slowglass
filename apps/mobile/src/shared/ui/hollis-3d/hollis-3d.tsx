/**
 * Native 3D spike (dev only, ws/o-native-3d-spike): a procedural toon tortoise drawn with three.js through
 * expo-gl, mounted by @react-three/fiber's native Canvas. It breathes, blinks, turns its head toward a tap
 * and shows frame pacing: a live readout, then the average of a 20 s run that starts after a 1 s warm-up.
 *
 * The numbers are JS-thread frames handed to expo-gl (r3f's loop runs on requestAnimationFrame), so they are
 * the rate the scene is actually redrawn at. Findings: docs/design/review/native-3d-spike.md.
 * Owner: O (spike). Imported directly by the route, never through the ui index, so three loads only there.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { INK, INK_SOFT } from '../theme';
import { createAnimator, type Tap } from './animate';
import { buildLights, buildTortoise } from './model';
import { RUN_MS, createPacingMeter, type PacingReading } from './motion';
import { SKY } from './palette';

const FOV_DEG = 38;
/** Half the width the camera must show: the tortoise, its turned head and a margin. */
const HALF_WIDTH = 2.15;
const MIN_DISTANCE = 6.5;

/** Backs the camera off on narrow (portrait) canvases so the whole tortoise stays in frame. */
function CameraFit() {
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  useEffect(() => {
    const halfFov = (FOV_DEG * Math.PI) / 360;
    const distance = Math.max(MIN_DISTANCE, HALF_WIDTH / (Math.tan(halfFov) * (width / height)));
    camera.position.set(0, distance * 0.3, distance);
    camera.lookAt(0, 0.8, 0);
    camera.updateProjectionMatrix();
  }, [camera, width, height]);
  return null;
}

interface TortoiseProps {
  readonly tap: RefObject<Tap>;
  readonly onPacing: (reading: PacingReading) => void;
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
    // A resumed app can report one huge delta; cap it so the pose does not jump.
    const dt = Math.min(delta, 0.1);
    clock.current += dt;
    animate(clock.current, dt, tap.current);
    if (meter.tick(delta * 1000, clock.current * 1000)) onPacing(meter.read());
  });
  return (
    <>
      <primitive object={lights} />
      <primitive object={parts.root} />
    </>
  );
}

function runLine(p: PacingReading): string {
  const numbers = `avg ${p.averageFps.toFixed(1)} fps · ${String(p.frames)} frames · worst ${p.worstMs.toFixed(0)} ms · janky ${String(p.janky)}`;
  if (p.complete) return `${String(RUN_MS / 1000)} s run done · ${numbers}`;
  return `${String(RUN_MS / 1000)} s run ${(p.elapsedMs / 1000).toFixed(0)} s · ${numbers}`;
}

export function Hollis3D() {
  const tap = useRef<Tap>({ x: 0, y: 0, seq: 0 });
  const size = useRef({ width: 1, height: 1 });
  const [pacing, setPacing] = useState<PacingReading | null>(null);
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
  };
  return (
    <View style={styles.root} testID="hollis-3d">
      <View onLayout={onLayout} onTouchStart={onTouchStart} style={styles.stage}>
        <Canvas camera={{ fov: FOV_DEG, near: 0.1, far: 80 }} gl={{ antialias: true }}>
          <color attach="background" args={[SKY]} />
          <CameraFit />
          <Tortoise onPacing={setPacing} tap={tap} />
        </Canvas>
      </View>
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
