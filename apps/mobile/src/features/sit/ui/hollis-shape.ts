/**
 * Hollis drawn as path data (SPEC-033): a friendly rounded tortoise seen from the front and a little above,
 * so all 13 scutes show: 5 vertebral down the middle and 4 costal on each side. Pure geometry, no React, so
 * the shapes can be tested and swapped for the 3D `hollis-3d` figure later without touching the screen.
 * Each scute is a grid cell clamped radially onto the shell ellipse; neighbours share their sample points,
 * so the clamped cells still meet edge to edge. @complexity O(cells × samples) once at module load.
 */

/** Drawing box: every coordinate below is in a 200 × 180 box. */
export const HOLLIS_BOX = { width: 200, height: 180 } as const;

const SHELL = { cx: 100, cy: 82, rx: 72, ry: 56 } as const;
const COLS = [28, 74, 126, 172] as const;
const TOP = SHELL.cy - SHELL.ry;
const BOTTOM = SHELL.cy + SHELL.ry;
const SAMPLES = 8;

type Pt = readonly [number, number];

function clampToShell([x, y]: Pt): Pt {
  const dx = (x - SHELL.cx) / SHELL.rx;
  const dy = (y - SHELL.cy) / SHELL.ry;
  const k = dx * dx + dy * dy;
  if (k <= 1) return [x, y];
  const s = 1 / Math.sqrt(k);
  return [SHELL.cx + (x - SHELL.cx) * s, SHELL.cy + (y - SHELL.cy) * s];
}

function edge(a: Pt, b: Pt): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const t = i / SAMPLES;
    out.push(clampToShell([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]));
  }
  return out;
}

const fmt = (n: number): string => n.toFixed(1);

function cell([x0, x1]: Pt, [y0, y1]: Pt): string {
  const pts = [
    ...edge([x0, y0], [x1, y0]),
    ...edge([x1, y0], [x1, y1]),
    ...edge([x1, y1], [x0, y1]),
    ...edge([x0, y1], [x0, y0]),
  ];
  return `${pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${fmt(x)} ${fmt(y)}`).join(' ')} Z`;
}

function rows(count: number): number[] {
  return Array.from({ length: count + 1 }, (_, i) => TOP + ((BOTTOM - TOP) * i) / count);
}

export type ScuteRow = 'vertebral' | 'left' | 'right';

export interface Scute {
  readonly row: ScuteRow;
  readonly index: number;
  readonly d: string;
}

function column(row: ScuteRow, xs: Pt, count: number): Scute[] {
  const ys = rows(count);
  return Array.from({ length: count }, (_, i) => ({
    row,
    index: i,
    d: cell(xs, [ys[i] ?? TOP, ys[i + 1] ?? BOTTOM]),
  }));
}

/** The 13 scutes: 5 vertebral, 4 left costal, 4 right costal. */
export const SCUTES: readonly Scute[] = [
  ...column('left', [COLS[0], COLS[1]], 4),
  ...column('right', [COLS[2], COLS[3]], 4),
  ...column('vertebral', [COLS[1], COLS[2]], 5),
];

function ellipse([cx, cy]: Pt, [rx, ry]: Pt): string {
  return `M${fmt(cx - rx)} ${fmt(cy)} A${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx + rx)} ${fmt(cy)} A${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx - rx)} ${fmt(cy)} Z`;
}

/** The marginal rim: a little wider than the scutes, drawn behind them. */
export const SHELL_RIM = ellipse([SHELL.cx, SHELL.cy], [SHELL.rx + 5, SHELL.ry + 5]);

export type HollisPose = 'idle' | 'happy' | 'wave';

export interface PoseShapes {
  readonly feet: readonly string[];
  readonly head: string;
  readonly eyes: readonly string[];
  /** True when the eyes are strokes (closed, content) rather than filled dots. */
  readonly eyesClosed: boolean;
  readonly smile: string;
  readonly cheeks: readonly string[];
}

const BACK_FEET = [ellipse([40, 56], [13, 11]), ellipse([160, 56], [13, 11])];
const FRONT_LEFT = ellipse([50, 130], [15, 12]);
const FRONT_RIGHT = ellipse([150, 130], [15, 12]);
const WAVING_RIGHT = ellipse([174, 98], [11, 15]);
const HEAD = ellipse([100, 142], [27, 23]);
const CHEEKS = [ellipse([84, 149], [5, 3.5]), ellipse([116, 149], [5, 3.5])];

export function poseShapes(pose: HollisPose): PoseShapes {
  switch (pose) {
    case 'idle':
      return {
        feet: [...BACK_FEET, FRONT_LEFT, FRONT_RIGHT],
        head: HEAD,
        eyes: [ellipse([90, 138], [3.6, 4]), ellipse([110, 138], [3.6, 4])],
        eyesClosed: false,
        smile: 'M93 151 Q100 155 107 151',
        cheeks: CHEEKS,
      };
    case 'happy':
      return {
        feet: [...BACK_FEET, FRONT_LEFT, FRONT_RIGHT],
        head: HEAD,
        eyes: ['M85 139 Q90 133 95 139', 'M105 139 Q110 133 115 139'],
        eyesClosed: true,
        smile: 'M90 149 Q100 158 110 149',
        cheeks: CHEEKS,
      };
    case 'wave':
      return {
        feet: [...BACK_FEET, FRONT_LEFT, WAVING_RIGHT],
        head: HEAD,
        eyes: [ellipse([90, 138], [3.6, 4]), ellipse([110, 138], [3.6, 4])],
        eyesClosed: false,
        smile: 'M92 150 Q100 156 108 150',
        cheeks: CHEEKS,
      };
  }
}
