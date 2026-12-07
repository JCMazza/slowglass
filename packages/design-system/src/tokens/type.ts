/**
 * Type scale (art bible §5; SPEC-029 SG-UI-011..013). Three OFL families shipped as static faces in
 * apps/mobile/assets/fonts: Instrument Serif (display), Newsreader (Hollis's prose), Instrument Sans (interface).
 * Hollis's words are always Newsreader; the person's words are always Instrument Sans.
 *
 * The family names below are the expo-font keys the app registers (one key per static face), so a variant
 * never asks the platform to synthesise a weight or an italic.
 */
import { Platform } from 'react-native';

export const FONT_FAMILIES = [
  'InstrumentSerif-Regular',
  'InstrumentSerif-Italic',
  'Newsreader16pt-Regular',
  'Newsreader16pt-Italic',
  'Newsreader16pt-Medium',
  'Newsreader72pt-Medium',
  'InstrumentSans-Regular',
  'InstrumentSans-Medium',
  'InstrumentSans-SemiBold',
] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export const TYPE_VARIANTS = [
  'display',
  'title',
  'letterHeading',
  'letter',
  'body',
  'action',
  'caption',
  'label',
  'tabular',
] as const;
export type TypeVariant = (typeof TYPE_VARIANTS)[number];

export interface TypeSpec {
  readonly family: FontFamily;
  /** Generic family used until the brand faces load, or if they fail (SG-UI-013). */
  readonly fallback: 'serif' | 'sans';
  readonly fallbackWeight: '400' | '500' | '600';
  readonly italic: boolean;
  readonly size: number;
  readonly lineHeight: number;
  readonly letterSpacing: number;
  readonly uppercase: boolean;
  readonly tabularNums: boolean;
  /** Cap on OS text scaling; 0 means no cap. Every cap is ≥ 2 (SG-UI-012: text reaches 200%). */
  readonly maxScale: number;
}

const base = {
  fallbackWeight: '400',
  italic: false,
  letterSpacing: 0,
  uppercase: false,
  tabularNums: false,
  maxScale: 0,
} as const;

export const TYPE_SCALE: Readonly<Record<TypeVariant, TypeSpec>> = {
  display: {
    ...base,
    family: 'InstrumentSerif-Regular',
    fallback: 'serif',
    size: 40,
    lineHeight: 44,
    maxScale: 2,
  },
  title: {
    ...base,
    family: 'InstrumentSerif-Regular',
    fallback: 'serif',
    size: 28,
    lineHeight: 32,
    maxScale: 2,
  },
  letterHeading: {
    ...base,
    family: 'Newsreader72pt-Medium',
    fallback: 'serif',
    fallbackWeight: '500',
    size: 21,
    lineHeight: 26,
  },
  letter: { ...base, family: 'Newsreader16pt-Regular', fallback: 'serif', size: 18, lineHeight: 28 },
  body: { ...base, family: 'InstrumentSans-Regular', fallback: 'sans', size: 16, lineHeight: 24 },
  action: {
    ...base,
    family: 'InstrumentSans-SemiBold',
    fallback: 'sans',
    fallbackWeight: '600',
    size: 16,
    lineHeight: 20,
  },
  caption: {
    ...base,
    family: 'Newsreader16pt-Italic',
    fallback: 'serif',
    italic: true,
    size: 14,
    lineHeight: 20,
  },
  label: {
    ...base,
    family: 'InstrumentSans-Medium',
    fallback: 'sans',
    fallbackWeight: '500',
    size: 12,
    lineHeight: 16,
    // +6% tracking (art bible §5): 0.06 × 12 pt
    letterSpacing: 0.72,
    uppercase: true,
  },
  tabular: {
    ...base,
    family: 'InstrumentSans-Regular',
    fallback: 'sans',
    size: 14,
    lineHeight: 20,
    tabularNums: true,
  },
};

/** Generic fallbacks: the platform serif (Georgia on iOS) and the system sans (undefined = system). */
export const FALLBACK_FAMILY: Readonly<Record<TypeSpec['fallback'], string | undefined>> = {
  serif: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  sans: undefined,
};
