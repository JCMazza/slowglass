// Engraved-line icon DSL. Every primitive returns an SVG element string drawn in the shared stroke spec
// (set once on the root <svg>: 24-unit grid, stroke-width 1.25, round caps and joins, currentColor, no fills).
// Angles are degrees, 0 = east, increasing clockwise (SVG y points down).

export const GRID = 24;
export const STROKE = 1.25;
/** Live area: nothing may be drawn outside [LIVE_MIN, LIVE_MAX] on either axis (stroke included). */
export const LIVE_MIN = 1;
export const LIVE_MAX = 23;

const n = (v) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};
const pt = ([x, y]) => `${n(x)} ${n(y)}`;
const rad = (deg) => (deg * Math.PI) / 180;
const polar = (cx, cy, r, deg) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];

export const line = (x1, y1, x2, y2) => `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}"/>`;
export const polyline = (pts) => `<path d="M${pts.map(pt).join('L')}"/>`;
export const polygon = (pts) => `<path d="M${pts.map(pt).join('L')}Z"/>`;
export const circle = (cx, cy, r) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"/>`;
export const ellipse = (cx, cy, rx, ry) =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"/>`;
export const rect = (x, y, w, h, r = 0) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${n(r)}"` : ''}/>`;
export const path = (d) => `<path d="${d}"/>`;

/** Circular arc from a0 to a1 (degrees, clockwise when a1 > a0). */
export function arc(cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  const sweep = a1 > a0 ? 1 : 0;
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `<path d="M${n(x0)} ${n(y0)}A${n(r)} ${n(r)} 0 ${large} ${sweep} ${n(x1)} ${n(y1)}"/>`;
}

/** Arrowhead (open chevron) at tip (x, y) pointing toward `deg`. */
export function head(x, y, deg, size = 2.6) {
  const a = polar(x, y, size, deg + 180 - 40);
  const b = polar(x, y, size, deg + 180 + 40);
  return polyline([a, [x, y], b]);
}

/** Regular polygon approximation of an ellipse, for hatch clipping. */
export function ellipsePoly(cx, cy, rx, ry, steps = 48) {
  return Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * 2 * Math.PI;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });
}

/**
 * Engraver's hatching: parallel lines at `angle` and `spacing`, clipped to a polygon (even-odd),
 * each segment pulled back by `inset` at both ends so the hatch never touches the outline.
 * O(lines × edges). Returns one <path> with M/L pairs.
 */
export function hatch(poly, angle = 45, spacing = 2.6, inset = 0.9) {
  const c = Math.cos(rad(-angle));
  const s = Math.sin(rad(-angle));
  const rot = ([x, y]) => [x * c - y * s, x * s + y * c];
  const unrot = ([x, y]) => [x * c + y * s, -x * s + y * c];
  const p = poly.map(rot);
  const ys = p.map((q) => q[1]);
  const [ymin, ymax] = [Math.min(...ys), Math.max(...ys)];
  const segs = [];
  for (let y = ymin + spacing / 2; y < ymax; y += spacing) {
    const xs = [];
    for (let i = 0; i < p.length; i++) {
      const [x1, y1] = p[i];
      const [x2, y2] = p[(i + 1) % p.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = xs[i] + inset;
      const b = xs[i + 1] - inset;
      if (b - a >= 0.8) segs.push([unrot([a, y]), unrot([b, y])]);
    }
  }
  return segs.length ? `<path d="${segs.map(([a, b]) => `M${pt(a)}L${pt(b)}`).join('')}"/>` : '';
}

const xml = (s) =>
  String(s).replace(/[&<>"]/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Wrap drawn elements in the shared root. */
export function svg(name, title, body) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}" width="${GRID}" height="${GRID}" ` +
    `fill="none" stroke="currentColor" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round" ` +
    `data-icon="${xml(name)}"><title>${xml(title)}</title>${body.filter(Boolean).join('')}</svg>\n`
  );
}
