/**
 * Hollis's domed shell top: 13 raised scutes in one merged, vertex-coloured geometry (one draw call).
 * Ported from the 3D spike's shell (shared/ui/hollis-3d/shell.ts) with a taller dome and softer, puffier scutes.
 *
 * Layout: a honeycomb in plan, stretched sideways. 5 vertebral scutes down the spine, 4 costal per side offset
 * by half a row, as on a real carapace. Each plan point is projected onto an ellipsoid dome and lifted along
 * its normal, most at the scute's centre, so every scute is a soft pillow.
 * @complexity built once: V = 13 × (RINGS × SEGMENTS + 1) = 1,261 vertices, 2,184 triangles; O(V) time and space.
 */
import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { SCUTES } from './world-palette';

/** Dome half-extents: x = half width, y = height, z = half length. */
export const DOME = { x: 1.02, y: 0.98, z: 1.22 } as const;
const RINGS = 4;
const SEGMENTS = 24;
const HEX_R = 0.285;
const ROW = Math.sqrt(3) * HEX_R;
const STRETCH_X = 1.48;
const COLUMN_X = 1.5 * HEX_R * STRETCH_X;
const GAP = 0.93;
const LIFT = 0.09;
const MAX_R = 0.975;

interface PlanPoint {
  readonly x: number;
  readonly z: number;
}

function scuteCentres(): readonly PlanPoint[] {
  const vertebral = [0, 1, 2, 3, 4].map((i) => ({ x: 0, z: (2 - i) * ROW }));
  const costal = (side: number) => [0, 1, 2, 3].map((i) => ({ x: side * COLUMN_X, z: (1.5 - i) * ROW }));
  return [...vertebral, ...costal(-1), ...costal(1)];
}

function hexOutline(c: PlanPoint, turn: number): PlanPoint {
  const edge = Math.floor(turn * 6);
  const along = turn * 6 - edge;
  const a0 = (edge * Math.PI) / 3;
  const a1 = ((edge + 1) * Math.PI) / 3;
  // Rounded hexagon: blend the straight edge toward the circle so the scutes read soft.
  const hx = Math.cos(a0) + (Math.cos(a1) - Math.cos(a0)) * along;
  const hz = Math.sin(a0) + (Math.sin(a1) - Math.sin(a0)) * along;
  const a = turn * Math.PI * 2;
  const x = hx * 0.6 + Math.cos(a) * 0.4;
  const z = hz * 0.6 + Math.sin(a) * 0.4;
  return { x: c.x + x * HEX_R * STRETCH_X, z: c.z + z * HEX_R };
}

function clampToDome(p: PlanPoint): PlanPoint {
  const r = Math.hypot(p.x / DOME.x, p.z / DOME.z);
  if (r <= MAX_R) return p;
  const k = MAX_R / r;
  return { x: p.x * k, z: p.z * k };
}

const normal = new Vector3();

function domePoint(p: PlanPoint, lift: number, out: Vector3): Vector3 {
  const q = clampToDome(p);
  const u = q.x / DOME.x;
  const w = q.z / DOME.z;
  const y = DOME.y * Math.sqrt(Math.max(0, 1 - u * u - w * w));
  normal.set(q.x / (DOME.x * DOME.x), y / (DOME.y * DOME.y), q.z / (DOME.z * DOME.z)).normalize();
  return out.set(q.x, y, q.z).addScaledVector(normal, lift);
}

interface Buffers {
  readonly positions: number[];
  readonly colours: number[];
  readonly indices: number[];
}

function pushVertex(b: Buffers, p: Vector3, c: Color): void {
  b.positions.push(p.x, p.y, p.z);
  b.colours.push(c.r, c.g, c.b);
}

function appendScute(b: Buffers, centre: PlanPoint, colour: string): void {
  const base = b.positions.length / 3;
  const light = new Color(colour).lerp(new Color('#FFFFFF'), 0.12);
  const dark = new Color(colour).multiplyScalar(0.86);
  const p = new Vector3();
  pushVertex(b, domePoint(centre, LIFT, p), light);
  for (let ring = 1; ring <= RINGS; ring += 1) {
    const t = ring / RINGS;
    const tint = light.clone().lerp(dark, t * t);
    for (let s = 0; s < SEGMENTS; s += 1) {
      const o = hexOutline(centre, s / SEGMENTS);
      const plan = { x: centre.x + (o.x - centre.x) * t * GAP, z: centre.z + (o.z - centre.z) * t * GAP };
      pushVertex(b, domePoint(plan, LIFT * (1 - t * t * t * t), p), tint);
    }
  }
  const at = (ring: number, s: number) => base + 1 + (ring - 1) * SEGMENTS + (s % SEGMENTS);
  for (let s = 0; s < SEGMENTS; s += 1) {
    b.indices.push(base, at(1, s + 1), at(1, s));
    for (let ring = 1; ring < RINGS; ring += 1) {
      b.indices.push(at(ring, s), at(ring, s + 1), at(ring + 1, s));
      b.indices.push(at(ring, s + 1), at(ring + 1, s + 1), at(ring + 1, s));
    }
  }
}

export function buildScutes(): BufferGeometry {
  const b: Buffers = { positions: [], colours: [], indices: [] };
  scuteCentres().forEach((c, i) => {
    appendScute(b, c, SCUTES[i] ?? '#FFBE2E');
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(b.positions), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(b.colours), 3));
  g.setIndex(b.indices);
  g.computeVertexNormals();
  return g;
}
