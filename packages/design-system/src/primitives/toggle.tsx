/**
 * Toggle (SPEC-029 SG-UI-014..016, SG-UI-019, SG-UI-008). The whole row is the target and carries the switch
 * role and checked state, so a screen reader reads "Lamplight, switch, on". The thumb settles with a critically
 * damped spring (no overshoot); under Reduce Motion it moves at once and fades in over 200 ms instead.
 */
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { animation } from '../theme/animate';
import { useTheme } from '../theme/theme-provider';
import { motionFor } from '../tokens/motion';
import { MIN_TARGET, RADIUS, SPACE } from '../tokens/space';
import { Text } from './text';

export const TRACK = { width: 52, height: 32, thumb: 24, inset: 4 } as const;
const TRAVEL = TRACK.width - TRACK.thumb - TRACK.inset * 2;

export interface ToggleProps {
  readonly label: string;
  readonly value: boolean;
  readonly onValueChange: (next: boolean) => void;
  /** A second line under the label (read as part of the name). */
  readonly description?: string;
  readonly disabled?: boolean;
  readonly testID?: string;
}

function useThumb(value: boolean, reduceMotion: boolean) {
  const x = useRef(new Animated.Value(value ? TRAVEL : 0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const to = value ? TRAVEL : 0;
    const spec = motionFor('settle', reduceMotion);
    if (spec.kind === 'fade') {
      x.setValue(to);
      opacity.setValue(0);
      animation(opacity, 1, spec).start();
      return;
    }
    animation(x, to, spec).start();
  }, [value, reduceMotion, x, opacity]);
  return { x, opacity };
}

export function Toggle({ label, value, onValueChange, description, disabled = false, testID }: ToggleProps) {
  const theme = useTheme();
  const c = theme.color;
  const { x, opacity } = useThumb(value, theme.reduceMotion);
  const name = description === undefined ? label : `${label}, ${description}`;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={name}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        onValueChange(!value);
      }}
      testID={testID}
      style={[styles.row, disabled ? styles.inert : null]}
    >
      <View style={styles.text}>
        <Text variant="body">{label}</Text>
        {description === undefined ? null : (
          <Text variant="caption" tone="secondary">
            {description}
          </Text>
        )}
      </View>
      <View
        style={[
          styles.track,
          {
            backgroundColor: value ? c.accent.primary : c.surface.sunken,
            borderColor: value ? c.accent.primary : c.line.control,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            {
              backgroundColor: value ? c.text.onAccent : c.text.secondary,
              opacity,
              transform: [{ translateX: x }],
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACE.md,
    minHeight: MIN_TARGET,
    paddingVertical: SPACE.sm,
  },
  text: { flex: 1, gap: SPACE.hair },
  track: {
    borderRadius: RADIUS.round,
    borderWidth: 1,
    height: TRACK.height,
    justifyContent: 'center',
    paddingHorizontal: TRACK.inset - 1,
    width: TRACK.width,
  },
  thumb: { borderRadius: RADIUS.round, height: TRACK.thumb, width: TRACK.thumb },
  inert: { opacity: 0.5 },
});
