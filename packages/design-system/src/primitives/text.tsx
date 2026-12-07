/**
 * Text and Heading (SPEC-029 SG-UI-011..013). Every variant scales with the OS text size to at least 200%;
 * display and title stop at 200% so one line still fits a narrow phone. Until the brand faces load, text uses
 * the platform serif or sans with the matching weight, so nothing blocks on fonts.
 */
import { useMemo, type ReactNode } from 'react';
import { Text as RNText, type StyleProp, type TextStyle } from 'react-native';
import { useTheme, type Theme } from '../theme/theme-provider';
import { FALLBACK_FAMILY, TYPE_SCALE, type TypeVariant } from '../tokens/type';

export const TEXT_TONES = [
  'primary',
  'secondary',
  'tertiary',
  'link',
  'onAccent',
  'problem',
  'trust',
  'precious',
] as const;
export type TextTone = (typeof TEXT_TONES)[number];

export function toneColor(theme: Theme, tone: TextTone): string {
  const c = theme.color;
  switch (tone) {
    case 'primary':
      return c.text.primary;
    case 'secondary':
      return c.text.secondary;
    case 'tertiary':
      return c.text.tertiary;
    case 'link':
      return c.text.link;
    case 'onAccent':
      return c.text.onAccent;
    case 'problem':
      return c.feedback.problem;
    case 'trust':
      return c.trust.text;
    case 'precious':
      return c.precious.text;
  }
}

/** Resolved RN style for a variant in a theme. O(1). */
export function typeStyle(variant: TypeVariant, fontsLoaded: boolean): TextStyle {
  const s = TYPE_SCALE[variant];
  const face: TextStyle = fontsLoaded
    ? { fontFamily: s.family }
    : {
        fontFamily: FALLBACK_FAMILY[s.fallback],
        fontWeight: s.fallbackWeight,
        fontStyle: s.italic ? 'italic' : 'normal',
      };
  return {
    ...face,
    fontSize: s.size,
    lineHeight: s.lineHeight,
    letterSpacing: s.letterSpacing,
    ...(s.uppercase ? { textTransform: 'uppercase' } : {}),
    ...(s.tabularNums ? { fontVariant: ['tabular-nums'] } : {}),
  };
}

export interface TextProps {
  readonly children: ReactNode;
  readonly variant?: TypeVariant;
  readonly tone?: TextTone;
  readonly numberOfLines?: number;
  readonly selectable?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<TextStyle>;
  /** Screen readers ignore this text (it repeats something already announced). */
  readonly decorative?: boolean;
}

export function Text({
  children,
  variant = 'body',
  tone = 'primary',
  numberOfLines,
  selectable,
  testID,
  style,
  decorative = false,
}: TextProps) {
  const theme = useTheme();
  const base = useMemo(
    () => ({ ...typeStyle(variant, theme.fontsLoaded), color: toneColor(theme, tone) }),
    [variant, theme, tone],
  );
  return (
    <RNText
      allowFontScaling
      maxFontSizeMultiplier={TYPE_SCALE[variant].maxScale}
      style={[base, style]}
      testID={testID}
      selectable={selectable ?? false}
      {...(numberOfLines === undefined ? {} : { numberOfLines })}
      {...(decorative ? { accessibilityElementsHidden: true, importantForAccessibility: 'no' as const } : {})}
    >
      {children}
    </RNText>
  );
}

export const HEADING_LEVELS = ['display', 'title', 'letterHeading'] as const;
export type HeadingLevel = (typeof HEADING_LEVELS)[number];

export interface HeadingProps {
  readonly children: ReactNode;
  readonly level?: HeadingLevel;
  readonly tone?: TextTone;
  readonly testID?: string;
  readonly style?: StyleProp<TextStyle>;
}

/** A Text with the header role, so screen readers can jump between sections. */
export function Heading({ children, level = 'title', tone = 'primary', testID, style }: HeadingProps) {
  const theme = useTheme();
  const base = useMemo(
    () => ({ ...typeStyle(level, theme.fontsLoaded), color: toneColor(theme, tone) }),
    [level, theme, tone],
  );
  return (
    <RNText
      accessibilityRole="header"
      allowFontScaling
      maxFontSizeMultiplier={TYPE_SCALE[level].maxScale}
      style={[base, style]}
      testID={testID}
    >
      {children}
    </RNText>
  );
}
