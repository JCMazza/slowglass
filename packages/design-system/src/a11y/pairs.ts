/**
 * Colour pairs the primitives draw that the palette's own list does not already cover (SPEC-029 SG-UI-004).
 * The contrast test checks these and `PALETTE_CONTRAST_PAIRS` in both themes. A primitive that starts using
 * a new pair adds it here first.
 */
import type { ColorKey } from '../tokens/colors';

export interface ContrastPair {
  readonly fg: ColorKey;
  readonly bg: ColorKey;
  /** 4.5 for text, 3 for UI component edges and states (WCAG 1.4.3, 1.4.11). */
  readonly min: number;
  readonly use: string;
}

export const PRIMITIVE_PAIRS: readonly ContrastPair[] = [
  // The TextField and Toggle-off edges use line.control against the ground and cards (palette pairs). Against
  // the sunken fill it is only 2.93:1 in daylight, so nothing that must be seen is drawn in it on that fill.
  { fg: 'text.secondary', bg: 'surface.sunken', min: 3, use: 'Toggle thumb (off) on its track' },
  { fg: 'text.onAccent', bg: 'accent.primary', min: 3, use: 'Toggle thumb (on) on its track' },
  { fg: 'accent.primary', bg: 'surface.ground', min: 3, use: 'Toggle track (on) against the ground' },
  { fg: 'text.primary', bg: 'surface.card', min: 4.5, use: 'secondary Button label; ListRow title' },
  { fg: 'text.secondary', bg: 'surface.card', min: 4.5, use: 'ListRow detail; Sheet body' },
  { fg: 'feedback.problem', bg: 'surface.card', min: 4.5, use: 'TextField error on a card' },
  { fg: 'feedback.problem', bg: 'surface.ground', min: 4.5, use: 'TextField error on the ground' },
  { fg: 'line.focus', bg: 'surface.card', min: 3, use: 'TextField focus edge' },
  { fg: 'text.link', bg: 'surface.ground', min: 4.5, use: 'quiet Button label' },
];
