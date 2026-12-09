/**
 * `<HollisWorld pose timeOfDay onHollisTap />`: Hollis in his glasshouse, live, through expo-gl and
 * @react-three/fiber's native Canvas. It mounts the framework-agnostic scene kit (kit.ts) once and feeds prop
 * changes into it; the kit's springs do the blending, so changing `pose` never snaps.
 *
 * Frames run only while `active` (the caller's screen is focused) and the app is in the foreground; otherwise
 * the frame loop is 'never', so a hidden world costs no GPU or JS frames. With the system's reduce-motion
 * setting on, idle motion shrinks, the camera holds still and time-of-day changes cut instead of blending.
 * Imported directly by routes (never through a ui index) so three loads only where Hollis is shown.
 */
// Must run before three loads: gives React Native's `process` the emitWarning three calls.
import '../ui/hollis-3d/process-shim';
import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { PerspectiveCamera } from 'three';
import { FOV_DEG, type Framing } from './camera-rig';
import { createHollisScene, type HollisScene } from './hollis-scene';
import type { Pose } from './pose-machine';
import type { TimeOfDay } from './time-of-day';
import { useTap } from './use-tap';
import { useForeground, useReduceMotion } from './use-world-active';

export interface HollisWorldProps {
  readonly pose?: Pose;
  readonly timeOfDay?: TimeOfDay;
  /** 'hollis' (default) frames him close in his window; 'diorama' shows the whole glasshouse. */
  readonly framing?: Framing;
  /** A letter waiting in the letterbox: the flag goes up and the envelope peeks out. */
  readonly letterWaiting?: boolean;
  /** False while the caller's screen is not focused. Defaults to true. */
  readonly active?: boolean;
  /** Shadow map on the sun; turn off on weak GPUs (Hollis then gets a soft blob shadow). */
  readonly shadows?: boolean;
  /** Called when a tap lands on Hollis. Any tap makes him look toward it. */
  readonly onHollisTap?: () => void;
  /** Screen-reader name for the scene; the caller's copy. */
  readonly label: string;
  readonly hint?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

interface StageProps {
  readonly scene: HollisScene;
  /** Hands the canvas's camera out, for tap hit tests. */
  readonly onCamera: (camera: PerspectiveCamera | null) => void;
}

/** Inside the Canvas: shares the camera and advances the scene once per frame. */
function Stage({ scene, onCamera }: StageProps) {
  const live = useThree((s) => s.camera);
  const camera = live instanceof PerspectiveCamera ? live : null;
  useEffect(() => {
    onCamera(camera);
  }, [onCamera, camera]);
  useFrame((_, delta) => {
    if (camera !== null) scene.update(delta, camera);
  });
  return <primitive object={scene.root} />;
}

function useSceneProps(scene: HollisScene, props: HollisWorldProps, reduce: boolean) {
  const {
    pose = 'idle',
    timeOfDay = 'afternoon',
    framing = 'hollis',
    letterWaiting = false,
    shadows = true,
  } = props;
  useEffect(() => {
    scene.setReduceMotion(reduce);
  }, [scene, reduce]);
  useEffect(() => {
    scene.setPose(pose);
  }, [scene, pose]);
  useEffect(() => {
    scene.setTimeOfDay(timeOfDay);
  }, [scene, timeOfDay]);
  useEffect(() => {
    scene.setFraming(framing);
  }, [scene, framing]);
  useEffect(() => {
    scene.setLetter(letterWaiting);
  }, [scene, letterWaiting]);
  useEffect(() => {
    scene.setShadows(shadows);
  }, [scene, shadows]);
}

export function HollisWorld(props: HollisWorldProps) {
  const { active = true, shadows = true, onHollisTap, label, hint, style, testID } = props;
  const foreground = useForeground();
  const reduce = useReduceMotion();
  // Built once per mount with the first props; later changes go through the setters (useSceneProps).
  const scene = useMemo(
    () =>
      createHollisScene({
        pose: props.pose ?? 'idle',
        timeOfDay: props.timeOfDay ?? 'afternoon',
        framing: props.framing ?? 'hollis',
        shadows,
      }),
    [],
  );
  useEffect(
    () => () => {
      scene.dispose();
    },
    [scene],
  );
  useSceneProps(scene, props, reduce);
  const camera = useRef<PerspectiveCamera | null>(null);
  const onCamera = useCallback((c: PerspectiveCamera | null) => {
    camera.current = c;
  }, []);
  const size = useRef({ width: 1, height: 1 });
  const onLayout = (e: LayoutChangeEvent) => {
    size.current = { width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height };
  };
  const tap = useTap((locationX, locationY) => {
    if (camera.current === null) return;
    const x = (locationX / size.current.width) * 2 - 1;
    const y = 1 - (locationY / size.current.height) * 2;
    if (scene.tap(x, y, camera.current)) onHollisTap?.();
  });
  // Screen readers reach the same tap through the activate action (a double tap in TalkBack or VoiceOver).
  const a11yTap =
    onHollisTap === undefined
      ? {}
      : {
          accessibilityActions: ACTIVATE,
          onAccessibilityAction: (e: AccessibilityActionEvent) => {
            if (e.nativeEvent.actionName === 'activate') onHollisTap();
          },
        };
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityRole="image"
      {...(hint === undefined ? {} : { accessibilityHint: hint })}
      {...a11yTap}
      {...tap}
      onLayout={onLayout}
      style={[styles.stage, style]}
      testID={testID}
    >
      {/* The Canvas's own PanResponder would claim every touch (and block a parent ScrollView on Android): the
          scene uses no r3f pointer events, so touches go to this View's tap handlers instead. */}
      <View pointerEvents="none" style={styles.stage}>
        <Canvas
          camera={{ fov: FOV_DEG, near: 0.1, far: 200 }}
          // No filmic tone mapping: the palette lands on screen as picked.
          flat
          frameloop={active && foreground ? 'always' : 'never'}
          gl={{ antialias: true }}
          shadows={shadows ? 'percentage' : false}
        >
          <Stage onCamera={onCamera} scene={scene} />
        </Canvas>
      </View>
    </View>
  );
}

const ACTIVATE = [{ name: 'activate' }];

const styles = StyleSheet.create({ stage: { flex: 1 } });
