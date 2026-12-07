/**
 * Semantic colour tokens (SPEC-029 SG-UI-001..003). The values are generated from design/palette.json; this
 * file only gives them types. Code reads `theme.color.<group>.<name>`, never a pigment name or a hex literal.
 */
import { THEME_COLORS } from './palette.generated';

export const THEME_NAMES = ['daylight', 'lamplight'] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

type Shape = (typeof THEME_COLORS)['daylight'];
/** The same groups and keys in every theme, with plain hex strings as values. */
export type ColorTokens = { readonly [G in keyof Shape]: { readonly [K in keyof Shape[G]]: string } };
export type ColorGroup = keyof ColorTokens;
/** A semantic key such as 'surface.card' (the palette's own notation). */
export type ColorKey = { [G in ColorGroup]: `${G}.${keyof ColorTokens[G] & string}` }[ColorGroup];

/** SG-UI-003: compile-time proof that both themes carry the same keys. */
export const COLORS: Readonly<Record<ThemeName, ColorTokens>> = THEME_COLORS;

const KEY = /^([a-zA-Z]+)\.([a-zA-Z]+)$/u;

/** Resolve a dotted key ('text.primary') to its hex in a theme; undefined for an unknown key. O(1). */
export function colorAt(theme: ThemeName, key: string): string | undefined {
  const m = KEY.exec(key);
  if (m === null) return undefined;
  const group: Readonly<Record<string, Readonly<Record<string, string>>>> = COLORS[theme];
  const g = group[m[1] ?? ''];
  return g?.[m[2] ?? ''];
}
