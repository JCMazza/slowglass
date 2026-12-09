/**
 * HollisFigure: the thin local seam for Hollis on the Sit screen (SPEC-033). Today it draws the 2D figure from
 * hollis-shape.ts with Skia; when `shared/ui/hollis-3d` lands, swap the body of this one component for the 3D
 * figure and keep the props (`pose`, `size`). Colours are theme tokens only; the shell's 13 scutes take the
 * palette's brightest semantic colours. A pose change settles with the `settle` motion token (critically
 * damped, never overshoots; a 200 ms fade under Reduce Motion). Nothing loops and nothing bounces.
 */
import { Canvas, Group, Path } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef } from 'react';
import { Animated } from 'react-native';
import { animation, motionFor, useTheme } from '../../../shared/ui/index';
import { HOLLIS_BOX, poseShapes, SCUTES, SHELL_RIM, type HollisPose, type ScuteRow } from './hollis-shape';

export type { HollisPose } from './hollis-shape';

export interface HollisFigureProps {
  readonly pose: HollisPose;
  /** Width in points; the height follows the drawing box. */
  readonly size?: number;
  /** Spoken name for screen readers (plain register). */
  readonly label: string;
  readonly testID?: string;
}

interface ShellInks {
  readonly vertebral: readonly string[];
  readonly left: readonly string[];
  readonly right: readonly string[];
}

export function HollisFigure({ pose, size = 200, label, testID = 'hollis-figure' }: HollisFigureProps) {
  const { color, reduceMotion } = useTheme();
  const shapes = poseShapes(pose);
  const settle = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    settle.setValue(0);
    const run = animation(settle, 1, motionFor('settle', reduceMotion));
    run.start();
    return () => {
      run.stop();
    };
  }, [pose, reduceMotion, settle]);

  const inks = useMemo<ShellInks>(
    () => ({
      vertebral: [color.precious.amber, color.ritual.shotDay],
      left: [color.accent.primary, color.emphasis.fig],
      right: [color.emphasis.fig, color.accent.primary],
    }),
    [color],
  );
  const inkFor = (row: ScuteRow, i: number): string => {
    const set = inks[row];
    return set[i % set.length] ?? color.precious.amber;
  };

  const scale = size / HOLLIS_BOX.width;
  const height = HOLLIS_BOX.height * scale;
  const outline = color.text.primary;
  const skin = color.accent.pigment;
  const lift = reduceMotion
    ? { opacity: settle }
    : { transform: [{ translateY: settle.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] };

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[{ width: size, height }, lift]}
      testID={testID}
    >
      <Canvas style={{ width: size, height }}>
        <Group transform={[{ scale }]}>
          {shapes.feet.map((d) => (
            <Group key={d}>
              <Path path={d} color={skin} />
              <Path path={d} color={outline} style="stroke" strokeWidth={3} />
            </Group>
          ))}
          <Path path={SHELL_RIM} color={color.trust.brass} />
          <Path path={SHELL_RIM} color={outline} style="stroke" strokeWidth={3} />
          {SCUTES.map((s) => (
            <Group key={`${s.row}-${String(s.index)}`}>
              <Path path={s.d} color={inkFor(s.row, s.index)} />
              <Path path={s.d} color={outline} style="stroke" strokeWidth={3} strokeJoin="round" />
            </Group>
          ))}
          <Path path={shapes.head} color={skin} />
          <Path path={shapes.head} color={outline} style="stroke" strokeWidth={3} />
          {shapes.cheeks.map((d) => (
            <Path key={d} path={d} color={color.ritual.shotDay} opacity={0.35} />
          ))}
          {shapes.eyes.map((d) =>
            shapes.eyesClosed ? (
              <Path key={d} path={d} color={outline} style="stroke" strokeWidth={3} strokeCap="round" />
            ) : (
              <Path key={d} path={d} color={outline} />
            ),
          )}
          <Path path={shapes.smile} color={outline} style="stroke" strokeWidth={3} strokeCap="round" />
        </Group>
      </Canvas>
    </Animated.View>
  );
}
