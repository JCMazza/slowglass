/**
 * Spacing, radii and target sizes (SPEC-029 SG-UI-005, SG-UI-015). A 4 pt base; layout steps sit on the 8 pt
 * grid the art bible sets for letters (§5). Radii stay small: paper has softened corners, not pills, except
 * for the toggle track.
 */
export const SPACE = {
  none: 0,
  /** 2 pt: hairline gaps (icon to label inside a chip). */
  hair: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;
export type SpaceToken = keyof typeof SPACE;

export const RADIUS = {
  none: 0,
  /** Paper corners: letters, cards, sheets. */
  paper: 4,
  /** Controls: buttons and fields. */
  control: 8,
  /** Fully round: the toggle track and thumb. */
  round: 999,
} as const;
export type RadiusToken = keyof typeof RADIUS;

/** WCAG 2.5.5 / Apple HIG minimum touch target, in points. Every interactive primitive meets it. */
export const MIN_TARGET = 44;

/** Hairline rule width in points (art bible §8 holds icon strokes at 1.25; rules are thinner). */
export const HAIRLINE = 1;
