/**
 * WCAG 2.x contrast (SPEC-029 SG-UI-004). Same maths as design/scripts/palette.mjs, so the app-side check and
 * the palette tool agree. Pure; O(1) per pair.
 */
const HEX = /^#[0-9A-Fa-f]{6}$/u;

function channel(hex: string, i: number): number {
  const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of a #RRGGBB colour; NaN for anything else. */
export function luminance(hex: string): number {
  if (!HEX.test(hex)) return Number.NaN;
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** Contrast ratio in [1, 21]; NaN if either colour is not #RRGGBB. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
