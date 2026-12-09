/**
 * Paths for the stand-in Hollis (SPEC-031 §6.2), on a 200 × 160 grid, side view facing right. The domed shell
 * is cut into 13 scutes: a rim band of 5, a middle band of 5 and a crown of 3, each an elliptical band
 * sector. Pure string building, so it is computed once at module load.
 * @complexity time O(1) (13 fixed sectors) space O(1)
 */

export const GRID = { width: 200, height: 160 } as const;

const SHELL = { cx: 96, cy: 112, rx: 74, ry: 70 } as const;

/** [inner, outer] radius fractions and the number of scutes in each band, crown first. */
const BANDS = [
  { r0: 0, r1: 0.46, n: 3 },
  { r0: 0.46, r1: 0.8, n: 5 },
  { r0: 0.8, r1: 1, n: 5 },
] as const;

const f = (n: number): string => n.toFixed(1);

function point(r: number, a: number): string {
  return `${f(SHELL.cx + SHELL.rx * r * Math.cos(a))} ${f(SHELL.cy + SHELL.ry * r * Math.sin(a))}`;
}

/** One band sector between angles a0 < a1 over the upper half (π..2π), outer arc then inner arc back. */
function sector(r: { readonly r0: number; readonly r1: number }, a0: number, a1: number): string {
  const { r0, r1 } = r;
  const outer = `M ${point(r1, a0)} A ${f(SHELL.rx * r1)} ${f(SHELL.ry * r1)} 0 0 1 ${point(r1, a1)}`;
  if (r0 === 0) return `${outer} L ${f(SHELL.cx)} ${f(SHELL.cy)} Z`;
  return `${outer} L ${point(r0, a1)} A ${f(SHELL.rx * r0)} ${f(SHELL.ry * r0)} 0 0 0 ${point(r0, a0)} Z`;
}

/** The 13 scute paths, crown first, each band left to right. */
export const SCUTES: readonly string[] = BANDS.flatMap(({ r0, r1, n }) =>
  Array.from({ length: n }, (_, i) =>
    sector({ r0, r1 }, Math.PI + (Math.PI * i) / n, Math.PI + (Math.PI * (i + 1)) / n),
  ),
);

/** A small dome (on its own 100 × 56 grid) cut into `n` wedges, left to right: the reading's progress. */
export function fan(n: number): readonly string[] {
  const c = { cx: 50, cy: 52, rx: 46, ry: 46 };
  const at = (a: number): string => `${f(c.cx + c.rx * Math.cos(a))} ${f(c.cy + c.ry * Math.sin(a))}`;
  return Array.from({ length: n }, (_, i) => {
    const a0 = Math.PI + (Math.PI * i) / n;
    const a1 = Math.PI + (Math.PI * (i + 1)) / n;
    return `M ${f(c.cx)} ${f(c.cy)} L ${at(a0)} A ${f(c.rx)} ${f(c.ry)} 0 0 1 ${at(a1)} Z`;
  });
}

/** Closed ellipse as two arcs. */
function ellipse(c: { cx: number; cy: number; rx: number; ry: number }): string {
  const { cx, cy, rx, ry } = c;
  return `M ${f(cx - rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)} Z`;
}

/** A rounded limb: a capsule from `from` to `to`, `w` wide. */
interface Pt {
  readonly x: number;
  readonly y: number;
}

function limb(from: Pt, to: Pt, w: number): string {
  const { x: x0, y: y0 } = from;
  const { x: x1, y: y1 } = to;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const nx = ((y1 - y0) / len) * (w / 2);
  const ny = (-(x1 - x0) / len) * (w / 2);
  const r = f(w / 2);
  return [
    `M ${f(x0 + nx)} ${f(y0 + ny)}`,
    `L ${f(x1 + nx)} ${f(y1 + ny)}`,
    `A ${r} ${r} 0 0 1 ${f(x1 - nx)} ${f(y1 - ny)}`,
    `L ${f(x0 - nx)} ${f(y0 - ny)}`,
    `A ${r} ${r} 0 0 1 ${f(x0 + nx)} ${f(y0 + ny)} Z`,
  ].join(' ');
}

export const BODY = {
  plastron: `M 26 112 Q 96 132 168 112 L 168 116 Q 96 138 26 116 Z`,
  tail: `M 24 108 Q 10 114 14 120 Q 22 118 30 114 Z`,
  backLeg: limb({ x: 52, y: 112 }, { x: 50, y: 140 }, 20),
  frontLeg: limb({ x: 140, y: 112 }, { x: 142, y: 140 }, 20),
  /** The raised foreleg for the wave; it pivots at SHOULDER. */
  waveLeg: limb({ x: 146, y: 108 }, { x: 170, y: 70 }, 18),
  neck: limb({ x: 150, y: 104 }, { x: 172, y: 86 }, 26),
  head: ellipse({ cx: 178, cy: 80, rx: 22, ry: 19 }),
  eye: ellipse({ cx: 184, cy: 74, rx: 3.6, ry: 4.2 }),
  eyeShine: ellipse({ cx: 185.2, cy: 72.6, rx: 1.2, ry: 1.2 }),
  /** Closed, pleased eye: a small upward arc. */
  eyeHappy: 'M 179.5 75 Q 184 69.5 188.5 75',
  cheek: ellipse({ cx: 188, cy: 86, rx: 5, ry: 3.4 }),
  smile: 'M 186 90 Q 192 93 197 88',
  smileHappy: 'M 184 89 Q 191 96 198 87',
} as const;

/** Pivot of the waving foreleg, in grid units. */
export const SHOULDER = { x: 146, y: 108 } as const;
