/**
 * The domed shell of the 3D spike tortoise (dev only): 13 raised scutes in one merged, vertex-coloured
 * BufferGeometry, so the whole shell top is a single draw call.
 *
 * Layout: a honeycomb in the top-down plane, stretched sideways. The centre column has 5 vertebral scutes,
 * each side column has 4 costal scutes, offset by half a row, as on a real carapace. Every plan point is
 * projected onto an ellipsoid dome and lifted along the dome normal, most at the scute centre.
 *
 * Cost: built once. V = 13 * (RINGS * SEGMENTS + 1) = 1,261 vertices, 2,184 triangles; O(V) time and space.
 */
import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { SCUTE_COLOURS } from './palette';

/** Dome half-extents: x = half width, y = height, z = half length. */
export const DOME = { x: 1, y: 0.82, z: 1.3 } as const;
export const SCUTE_COUNT = 13;
export const RINGS = 4;
export const SEGMENTS = 24;

const HEX_R = 0.262;
const ROW = Math.sqrt(3) * HEX_R;
const STRETCH_X = 1.38;
const COLUMN_X = 1.5 * HEX_R * STRETCH_X;
/** Scutes are shrunk toward their centre so the darker shell base shows between them. */
const GAP = 0.9;
const LIFT = 0.075;
/** Plan points are pulled inside this normalised radius so the outer scutes follow the dome's edge. */
const MAX_R = 0.93;

export interface PlanPoint {
  readonly x: number;
  readonly z: number;
}

/** Scute centres in the plan: 5 vertebral (front to back), 4 left costal, 4 right costal. */
export function scuteCentres(): readonly PlanPoint[] {
  const vertebral = [0, 1, 2, 3, 4].map((i) => ({ x: 0, z: (2 - i) * ROW }));
  const costal = (side: number) => [0, 1, 2, 3].map((i) => ({ x: side * COLUMN_X, z: (1.5 - i) * ROW }));
  return [...vertebral, ...costal(-1), ...costal(1)];
}

/** Point on the hexagon outline around `c` at `turn` in [0, 1), before the gap is applied. */
function hexOutline(c: PlanPoint, turn: number): PlanPoint {
  const edge = Math.floor(turn * 6);
  const along = turn * 6 - edge;
  const a0 = (edge * Math.PI) / 3;
  const a1 = ((edge + 1) * Math.PI) / 3;
  const x = Math.cos(a0) + (Math.cos(a1) - Math.cos(a0)) * along;
  const z = Math.sin(a0) + (Math.sin(a1) - Math.sin(a0)) * along;
  return { x: c.x + x * HEX_R * STRETCH_X, z: c.z + z * HEX_R };
}

/** Pulls a plan point inside the dome's footprint. */
function clampToDome(p: PlanPoint): PlanPoint {
  const r = Math.hypot(p.x / DOME.x, p.z / DOME.z);
  if (r <= MAX_R) return p;
  const k = MAX_R / r;
  return { x: p.x * k, z: p.z * k };
}

/** Writes the dome surface point above plan point `p`, lifted by `lift` along the normal, into `out`. */
function domePoint(p: PlanPoint, lift: number, out: Vector3): Vector3 {
  const q = clampToDome(p);
  const u = q.x / DOME.x;
  const w = q.z / DOME.z;
  const y = DOME.y * Math.sqrt(Math.max(0, 1 - u * u - w * w));
  const n = new Vector3(q.x / (DOME.x * DOME.x), y / (DOME.y * DOME.y), q.z / (DOME.z * DOME.z)).normalize();
  return out.set(q.x, y, q.z).addScaledVector(n, lift);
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

/** Appends one scute: a centre vertex and RINGS rings of SEGMENTS vertices. */
function appendScute(b: Buffers, centre: PlanPoint, colour: string): void {
  const base = b.positions.length / 3;
  const light = new Color(colour).lerp(new Color('#FFFFFF'), 0.25);
  const dark = new Color(colour).multiplyScalar(0.72);
  const p = new Vector3();
  pushVertex(b, domePoint(centre, LIFT, p), light);
  for (let ring = 1; ring <= RINGS; ring += 1) {
    const t = ring / RINGS;
    const tint = light.clone().lerp(dark, t * t);
    for (let s = 0; s < SEGMENTS; s += 1) {
      const o = hexOutline(centre, s / SEGMENTS);
      const plan = { x: centre.x + (o.x - centre.x) * t * GAP, z: centre.z + (o.z - centre.z) * t * GAP };
      pushVertex(b, domePoint(plan, LIFT * (1 - t * t * t), p), tint);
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

/** The 13 scutes as one indexed geometry with `position`, `color` and smooth `normal` attributes. */
export function buildScuteGeometry(): BufferGeometry {
  const b: Buffers = { positions: [], colours: [], indices: [] };
  scuteCentres().forEach((c, i) => {
    appendScute(b, c, SCUTE_COLOURS[i % SCUTE_COLOURS.length] ?? SCUTE_COLOURS[0]);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(b.positions), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(b.colours), 3));
  g.setIndex(b.indices);
  g.computeVertexNormals();
  return g;
}
