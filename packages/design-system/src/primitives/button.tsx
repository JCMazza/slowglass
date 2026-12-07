/**
 * Button and IconButton (SPEC-029 SG-UI-014..016). Role, name and state come from props, so the accessible
 * thing is the default; every target is at least 44 × 44 pt. Pressed feedback is a colour change only (no
 * scale, no bounce), which Reduce Motion leaves alone. Labels are the caller's copy: primitives hold no words.
 */
import { useMemo } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icons.generated';
import { useTheme, type Theme } from '../theme/theme-provider';
import { MIN_TARGET, RADIUS, SPACE } from '../tokens/space';
import { Text, type TextTone } from './text';

export const BUTTON_VARIANTS = ['primary', 'secondary', 'quiet'] as const;
export type ButtonVariant = (typeof BUTTON_VARIANTS)[number];

interface Look {
  readonly fill: string;
  readonly fillPressed: string;
  readonly edge: string;
  readonly tone: TextTone;
}

function lookFor(theme: Theme, variant: ButtonVariant): Look {
  const c = theme.color;
  switch (variant) {
    case 'primary':
      return {
        fill: c.accent.primary,
        fillPressed: c.accent.primaryPressed,
        edge: c.accent.primary,
        tone: 'onAccent',
      };
    case 'secondary':
      return { fill: c.surface.card, fillPressed: c.surface.sunken, edge: c.line.control, tone: 'primary' };
    case 'quiet':
      return { fill: 'transparent', fillPressed: c.surface.sunken, edge: 'transparent', tone: 'link' };
  }
}

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: ButtonVariant;
  readonly disabled?: boolean;
  /** Work in progress: presses are ignored and assistive technology hears "busy". */
  readonly busy?: boolean;
  /** Leading decorative icon; the label names the button. */
  readonly icon?: IconName;
  /** What happens on press, when the label alone does not say (read after the label). */
  readonly hint?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  icon,
  hint,
  testID,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const look = useMemo(() => lookFor(theme, variant), [theme, variant]);
  const inert = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(hint === undefined ? {} : { accessibilityHint: hint })}
      accessibilityState={{ disabled: inert, busy }}
      disabled={inert}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? look.fillPressed : look.fill, borderColor: look.edge },
        inert ? styles.inert : null,
        style,
      ]}
    >
      {icon === undefined ? null : <Icon name={icon} size={20} tone={look.tone} />}
      <Text variant="action" tone={look.tone}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface IconButtonProps {
  readonly icon: IconName;
  /** Required: an icon-only control must still have a name. */
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly tone?: TextTone;
  readonly hint?: string;
  readonly testID?: string;
}

export function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
  tone = 'primary',
  hint,
  testID,
}: IconButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(hint === undefined ? {} : { accessibilityHint: hint })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.iconButton,
        pressed ? { backgroundColor: theme.color.surface.sunken } : null,
        disabled ? styles.inert : null,
      ]}
    >
      <View pointerEvents="none">
        <Icon name={icon} tone={tone} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: RADIUS.control,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACE.sm,
    justifyContent: 'center',
    minHeight: MIN_TARGET,
    minWidth: MIN_TARGET,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.sm,
  },
  iconButton: {
    alignItems: 'center',
    borderRadius: RADIUS.control,
    height: MIN_TARGET,
    justifyContent: 'center',
    width: MIN_TARGET,
  },
  inert: { opacity: 0.5 },
});
