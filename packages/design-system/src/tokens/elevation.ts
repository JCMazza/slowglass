/**
 * Elevation as paper layers (SPEC-029 SG-UI-006). Nothing casts a drop shadow: a raised thing is a lighter
 * sheet of paper (or a lighter pane of bottle glass at night) with a hairline edge, and the highest layers
 * show a thin underlay, like a second sheet peeking out beneath a letter.
 */
import type { ColorKey } from './colors';

export const ELEVATIONS = ['ground', 'card', 'raised', 'sheet'] as const;
export type Elevation = (typeof ELEVATIONS)[number];

export interface PaperLayer {
  readonly surface: ColorKey;
  /** Edge colour, or null for no edge. */
  readonly edge: ColorKey | null;
  /** Points of a second sheet visible under the bottom edge (0 = none). */
  readonly underlay: number;
}

export const PAPER_LAYERS: Readonly<Record<Elevation, PaperLayer>> = {
  ground: { surface: 'surface.ground', edge: null, underlay: 0 },
  card: { surface: 'surface.card', edge: 'line.hairline', underlay: 0 },
  raised: { surface: 'surface.card', edge: 'line.hairline', underlay: 2 },
  sheet: { surface: 'surface.card', edge: 'line.hairline', underlay: 0 },
};
