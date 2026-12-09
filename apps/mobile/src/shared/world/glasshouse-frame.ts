/**
 * The glasshouse's fixed structure as a toy diorama: a round lawn plinth, a tiled floor, a rug, a cobalt iron
 * frame with a pitched roof, and the glass. The front is cut away like a doll's house so Hollis is always in
 * view. Every colour group is merged: the whole structure is 5 draw calls.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { type Kit, type Piece, type Vec3, merge } from './scene-kit';
import { P } from './world-palette';

/** Footprint and heights, in metres of toy (Hollis's shell is about 2 wide). */
const HOUSE = { x0: -3.4, x1: 3.4, z0: -2.8, z1: 2.2, knee: 0.55, eave: 3, ridge: 4.35 } as const;
const RIDGE_Z = (HOUSE.z0 + HOUSE.z1) / 2;
const BAR = 0.1;
const BAY = 0.85;

const box = (size: Vec3, at: Vec3, colour: string): Piece => ({
  geometry: new BoxGeometry(size[0], size[1], size[2]),
  colour,
  place: { at },
});
/** A cobalt bar along the roof slope, tilted about x. */
const rafter = (length: number, at: Vec3, tilt: number): Piece => ({
  geometry: new BoxGeometry(BAR, BAR, length),
  colour: P.cobalt,
  place: { at, rot: [tilt, 0, 0] },
});

function steps(from: number, to: number, bay: number): number[] {
  const n = Math.max(1, Math.round((to - from) / bay));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

export function buildPlinth(kit: Kit): Mesh {
  const tiles: Piece[] = [];
  const xs = steps(HOUSE.x0, HOUSE.x1, 0.68);
  const zs = steps(HOUSE.z0, HOUSE.z1, 0.68);
  xs.slice(0, -1).forEach((x, i) => {
    zs.slice(0, -1).forEach((z, j) => {
      const w = (xs[i + 1] ?? x) - x;
      const d = (zs[j + 1] ?? z) - z;
      tiles.push(box([w, 0.02, d], [x + w / 2, 0.01, z + d / 2], (i + j) % 2 === 0 ? P.tile : P.tileDark));
    });
  });
  const disc = (r: number, y: number, colour: string): Piece => ({
    geometry: new CircleGeometry(r, 40),
    colour,
    place: { at: [0.2, y, 0.45], rot: [-Math.PI / 2, 0, 0], scale: [1, 0.78, 1] },
  });
  const mesh = kit.mesh(
    merge([
      {
        geometry: new CylinderGeometry(5.6, 5.3, 0.8, 56),
        colour: P.leafDeep,
        place: { at: [0, -0.41, -0.3] },
      },
      {
        geometry: new CircleGeometry(5.6, 56),
        colour: P.mintSoft,
        place: { at: [0, -0.005, -0.3], rot: [-Math.PI / 2, 0, 0] },
      },
      box(
        [HOUSE.x1 - HOUSE.x0 + 0.3, 0.04, HOUSE.z1 - HOUSE.z0 + 0.3],
        [0, -0.012, (HOUSE.z0 + HOUSE.z1) / 2],
        P.horn,
      ),
      ...tiles,
      disc(2.05, 0.04, P.apricot),
      disc(1.88, 0.055, P.butter),
      disc(1.5, 0.07, P.fig),
      disc(1.42, 0.085, P.butter),
    ]),
    kit.painted(),
  );
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

function wallBars(): Piece[] {
  const { x0, x1, z0, z1, knee, eave } = HOUSE;
  const h = eave - knee;
  const pieces: Piece[] = [];
  steps(x0, x1, BAY).forEach((x) => pieces.push(box([BAR, h, BAR], [x, knee + h / 2, z0], P.cobalt)));
  [x0, x1].forEach((x) => {
    steps(z0, z1, BAY).forEach((z) => pieces.push(box([BAR, h, BAR], [x, knee + h / 2, z], P.cobalt)));
    pieces.push(box([BAR * 1.4, eave, BAR * 1.4], [x, eave / 2, z1], P.cobaltDeep));
    [knee, 1.8, eave].forEach((y) => pieces.push(box([BAR, BAR, z1 - z0], [x, y, (z0 + z1) / 2], P.cobalt)));
  });
  [knee, 1.8, eave].forEach((y) => pieces.push(box([x1 - x0, BAR, BAR], [0, y, z0], P.cobalt)));
  pieces.push(box([x1 - x0 + 0.2, BAR * 1.6, BAR * 1.6], [0, eave, z1], P.cobaltDeep));
  return pieces;
}

function roofBars(): Piece[] {
  const { x0, x1, z0, z1, eave, ridge } = HOUSE;
  const run = z1 - RIDGE_Z;
  const rise = ridge - eave;
  const len = Math.hypot(run, rise);
  const tilt = Math.atan2(rise, run);
  const pieces: Piece[] = [];
  steps(x0, x1, BAY).forEach((x) => {
    pieces.push(rafter(len, [x, eave + rise / 2, RIDGE_Z + run / 2], tilt));
    pieces.push(rafter(len, [x, eave + rise / 2, RIDGE_Z - run / 2], -tilt));
    pieces.push({
      geometry: new SphereGeometry(0.09, 10, 8),
      colour: P.marigold,
      place: { at: [x, ridge + 0.12, RIDGE_Z] },
    });
  });
  pieces.push(box([x1 - x0 + 0.3, BAR * 1.6, BAR * 1.6], [0, ridge, RIDGE_Z], P.cobaltDeep));
  [x0, x1].forEach((x) => {
    steps(z0, z1, BAY).forEach((z) => {
      const top = ridge - (Math.abs(z - RIDGE_Z) / run) * rise;
      if (top - eave > 0.15) pieces.push(box([BAR, top - eave, BAR], [x, (top + eave) / 2, z], P.cobalt));
    });
  });
  return pieces;
}

/** Low brick knee walls under the glass on the back and sides. */
function kneeWalls(): Piece[] {
  const { x0, x1, z0, z1, knee } = HOUSE;
  return [
    box([x1 - x0, knee, 0.22], [0, knee / 2, z0], P.tomato),
    box([0.22, knee, z1 - z0], [x0, knee / 2, (z0 + z1) / 2], P.tomato),
    box([0.22, knee, z1 - z0], [x1, knee / 2, (z0 + z1) / 2], P.tomato),
    box([x1 - x0 + 0.1, 0.06, 0.3], [0, knee, z0], P.butter),
    box([0.3, 0.06, z1 - z0], [x0, knee, (z0 + z1) / 2], P.butter),
    box([0.3, 0.06, z1 - z0], [x1, knee, (z0 + z1) / 2], P.butter),
  ];
}

export function buildFrame(kit: Kit): Mesh {
  const frame = kit.mesh(merge([...wallBars(), ...roofBars(), ...kneeWalls()]), kit.painted());
  // Thin bars would stripe the floor with shadow; the toy reads cleaner without them.
  frame.castShadow = false;
  return frame;
}

function gable(x: number): BufferGeometry {
  const { z0, z1, eave, ridge } = HOUSE;
  const g = new BufferGeometry();
  const v = [x, eave, z0, x, eave, z1, x, ridge, RIDGE_Z];
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([1, 0, 0, 1, 0, 0, 1, 0, 0]), 3));
  return g;
}

/** All glass panes as one unlit, see-through mesh; its colour follows the time of day. */
export function buildGlass(kit: Kit): { readonly mesh: Mesh; readonly material: MeshBasicMaterial } {
  const { x0, x1, z0, z1, knee, eave, ridge } = HOUSE;
  const h = eave - knee;
  const run = z1 - RIDGE_Z;
  const slope = Math.hypot(run, ridge - eave);
  const tilt = Math.atan2(ridge - eave, run);
  const plane = (w: number, d: number): BufferGeometry => new PlaneGeometry(w, d);
  const geometry = merge([
    { geometry: plane(x1 - x0, h), colour: '#FFFFFF', place: { at: [0, knee + h / 2, z0] } },
    {
      geometry: plane(z1 - z0, h),
      colour: '#FFFFFF',
      place: { at: [x0, knee + h / 2, (z0 + z1) / 2], rot: [0, Math.PI / 2, 0] },
    },
    {
      geometry: plane(z1 - z0, h),
      colour: '#FFFFFF',
      place: { at: [x1, knee + h / 2, (z0 + z1) / 2], rot: [0, Math.PI / 2, 0] },
    },
    {
      geometry: plane(x1 - x0, slope),
      colour: '#FFFFFF',
      place: { at: [0, (eave + ridge) / 2, RIDGE_Z + run / 2], rot: [-Math.PI / 2 + tilt, 0, 0] },
    },
    {
      geometry: plane(x1 - x0, slope),
      colour: '#FFFFFF',
      place: { at: [0, (eave + ridge) / 2, RIDGE_Z - run / 2], rot: [-Math.PI / 2 - tilt, 0, 0] },
    },
    { geometry: gable(x0), colour: '#FFFFFF' },
    { geometry: gable(x1), colour: '#FFFFFF' },
  ]);
  const material = kit.keep(
    new MeshBasicMaterial({
      color: '#DDF1FA',
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  const mesh = new Mesh(kit.keep(geometry), material);
  mesh.renderOrder = 2;
  return { mesh, material };
}

/** Round bushes, a few flowers and stepping stones to the letterbox, on the lawn outside. */
export function buildLawnDecor(kit: Kit): Group {
  const bush = (at: Vec3, r: number, colour: string): Piece => ({
    geometry: new SphereGeometry(r, 12, 8),
    colour,
    place: { at, scale: [1, 0.8, 1] },
  });
  const stone = (x: number, z: number): Piece => ({
    geometry: new CylinderGeometry(0.28, 0.3, 0.05, 14),
    colour: P.butter,
    place: { at: [x, 0.02, z], scale: [1, 1, 0.8] },
  });
  const flower = (x: number, z: number, colour: string): Piece => ({
    geometry: new SphereGeometry(0.11, 8, 6),
    colour,
    place: { at: [x, 0.32, z] },
  });
  const group = new Group();
  group.add(
    kit.mesh(
      merge([
        bush([-4.3, 0.35, -1.6], 0.6, P.mint),
        bush([-4.0, 0.3, -2.6], 0.45, P.leaf),
        bush([4.4, 0.3, -2.0], 0.5, P.leaf),
        bush([4.6, 0.28, -0.9], 0.38, P.mint),
        bush([-4.5, 0.24, 1.2], 0.36, P.mint),
        flower(-4.1, 1.0, P.tomato),
        flower(-4.6, 0.6, P.marigold),
        flower(4.2, -0.5, P.fig),
        flower(4.5, -1.5, P.marigold),
        stone(2.6, 3.0),
        stone(3.35, 3.35),
      ]),
      kit.painted(),
    ),
  );
  return group;
}
