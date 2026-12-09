/**
 * The glasshouse's things: a potting bench with plants that sway, a big floor plant, a hanging basket, a
 * standing lamp, a side table with tea, and a letterbox where letters arrive. Each plant is one merged mesh
 * on its own pivot, so swaying costs a rotation, not a re-upload.
 */
import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  MeshBasicMaterial,
  PointLight,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { type Kit, type Piece, type Place, type Vec3, merge } from './scene-kit';
import { P } from './world-palette';

export interface Sway {
  readonly pivot: Group;
  /** Radians of sway and the rate (rad/s) of its slow sine. */
  readonly amp: number;
  readonly rate: number;
  readonly phase: number;
}

const box = (size: Vec3, at: Vec3, colour: string): Piece => ({
  geometry: new BoxGeometry(size[0], size[1], size[2]),
  colour,
  place: { at },
});
const ball = (r: number, at: Vec3, colour: string): Piece => ({
  geometry: new SphereGeometry(r, 10, 7),
  colour,
  place: { at },
});
/** A ball squashed or stretched by `place.scale`. */
const oval = (r: number, place: Place, colour: string): Piece => ({
  geometry: new SphereGeometry(r, 10, 7),
  colour,
  place,
});
const pot = (r: number, h: number, colour: string): Piece[] => [
  { geometry: new CylinderGeometry(r, r * 0.75, h, 16), colour, place: { at: [0, h / 2, 0] } },
  {
    geometry: new TorusGeometry(r * 0.98, r * 0.12, 6, 18),
    colour,
    place: { at: [0, h, 0], rot: [Math.PI / 2, 0, 0] },
  },
  {
    geometry: new CylinderGeometry(r * 0.9, r * 0.9, 0.02, 14),
    colour: P.woodDeep,
    place: { at: [0, h - 0.03, 0] },
  },
];
/** Moves a piece by `by` (pieces made at the origin, placed later). */
const shift = (p: Piece, by: Vec3): Piece => {
  const at = p.place?.at ?? [0, 0, 0];
  return { ...p, place: { ...p.place, at: [at[0] + by[0], at[1] + by[1], at[2] + by[2]] } };
};
interface LeafSpec {
  /** Direction around the pot (radians), how far it leans out, its size and where it sits. */
  readonly turn: number;
  readonly lean: number;
  readonly size: number;
  readonly at: Vec3;
}
/** A leaf: a flattened ball pointing out from the pot's centre. */
const leaf = ({ turn, lean, size, at }: LeafSpec, colour: string): Piece => ({
  geometry: new SphereGeometry(size, 8, 5),
  colour,
  place: { at, rot: [lean * Math.cos(turn), turn, lean * Math.sin(turn)], scale: [0.45, 0.12, 1.25] },
});

type PlantKind = 'fern' | 'shrub' | 'flowers' | 'cactus' | 'big';

const PLANTS: Readonly<Record<PlantKind, () => Piece[]>> = {
  fern: () => [
    ...pot(0.22, 0.3, P.tomato),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
      const a = (i / 7) * Math.PI * 2;
      const at: Vec3 = [Math.sin(a) * 0.22, 0.52, Math.cos(a) * 0.22];
      return leaf({ turn: a, lean: 0.7, size: 0.3, at }, i % 2 === 0 ? P.leaf : P.mint);
    }),
  ],
  shrub: () => [
    ...pot(0.24, 0.28, P.cobalt),
    ball(0.26, [0, 0.55, 0], P.mint),
    ball(0.2, [-0.18, 0.48, 0.08], P.leaf),
    ball(0.19, [0.17, 0.5, -0.06], P.mint),
  ],
  flowers: () => [
    ...pot(0.2, 0.26, P.marigold),
    oval(0.2, { at: [0, 0.45, 0], scale: [1.2, 0.8, 1.2] }, P.leaf),
    ball(0.08, [-0.1, 0.62, 0.08], P.fig),
    ball(0.08, [0.1, 0.6, -0.04], P.tomato),
    ball(0.07, [0.02, 0.66, 0.12], P.blush),
    ball(0.07, [0.14, 0.58, 0.12], P.marigoldPale),
  ],
  cactus: () => [
    ...pot(0.16, 0.22, P.butter),
    { geometry: new CapsuleGeometry(0.1, 0.32, 6, 10), colour: P.mint, place: { at: [0, 0.48, 0] } },
    {
      geometry: new CapsuleGeometry(0.06, 0.12, 6, 8),
      colour: P.mint,
      place: { at: [0.13, 0.48, 0], rot: [0, 0, -0.9] },
    },
    ball(0.06, [0, 0.74, 0], P.tomato),
  ],
  big: () => [
    ...pot(0.42, 0.62, P.tomato),
    ...[0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const h = 1.1 + (i % 3) * 0.3;
      const at: Vec3 = [Math.sin(a) * 0.4, h, Math.cos(a) * 0.4];
      return leaf({ turn: a, lean: 0.55, size: 0.55, at }, i % 2 === 0 ? P.leaf : P.mint);
    }),
    ...[0, 1, 2].map((i): Piece => ({
      geometry: new CylinderGeometry(0.03, 0.03, 0.9, 6),
      colour: P.leafDeep,
      place: { at: [0, 0.95, 0], rot: [0.25 * Math.cos(i * 2), 0, 0.25 * Math.sin(i * 2)] },
    })),
  ],
};

interface PlantSpot {
  readonly at: Vec3;
  readonly amp: number;
  readonly rate: number;
  readonly phase: number;
  /** Small plants skip the shadow pass; their shadow is lost in the bench's anyway. */
  readonly shadow?: boolean;
}

function plant(kit: Kit, kind: PlantKind, spot: PlantSpot): Sway {
  const pivot = new Group();
  pivot.position.set(spot.at[0], spot.at[1], spot.at[2]);
  const mesh = kit.mesh(merge(PLANTS[kind]()), kit.painted());
  mesh.castShadow = spot.shadow !== false;
  pivot.add(mesh);
  return { pivot, amp: spot.amp, rate: spot.rate, phase: spot.phase };
}

export function buildBench(kit: Kit): { readonly group: Group; readonly sways: readonly Sway[] } {
  const group = new Group();
  const legs = [-1.9, 1.9].flatMap((x) =>
    [-0.32, 0.32].map((z) => box([0.1, 1.0, 0.1], [x, 0.5, z], P.woodDeep)),
  );
  const bench = kit.mesh(
    merge([
      box([4.2, 0.12, 0.85], [0, 1.04, 0], P.wood),
      box([4.0, 0.06, 0.7], [0, 0.35, 0], P.wood),
      ...legs,
      ...pot(0.17, 0.2, P.tomato).map((p) => shift(p, [-1.2, 0.41, 0])),
      ...pot(0.15, 0.18, P.apricot).map((p) => shift(p, [-0.85, 0.41, 0.05])),
    ]),
    kit.painted(),
  );
  bench.receiveShadow = true;
  group.position.set(0.6, 0, -2.25);
  const sways = [
    plant(kit, 'fern', { at: [-1.45, 1.1, 0], amp: 0.05, rate: 1.1, phase: 0, shadow: false }),
    plant(kit, 'flowers', { at: [-0.55, 1.1, 0.05], amp: 0.04, rate: 1.3, phase: 1.2, shadow: false }),
    plant(kit, 'shrub', { at: [0.4, 1.1, -0.05], amp: 0.03, rate: 0.9, phase: 2.1, shadow: false }),
    plant(kit, 'cactus', { at: [1.25, 1.1, 0.05], amp: 0.02, rate: 1.5, phase: 0.6, shadow: false }),
  ];
  group.add(bench, ...sways.map((s) => s.pivot));
  return { group, sways };
}

export function buildFloorPlants(kit: Kit): readonly Sway[] {
  const big = plant(kit, 'big', { at: [-2.75, 0, -1.85], amp: 0.035, rate: 0.7, phase: 0.4 });
  const corner = plant(kit, 'shrub', { at: [2.85, 0, -1.2], amp: 0.03, rate: 0.8, phase: 1.7 });
  corner.pivot.scale.setScalar(1.3);
  // A hanging basket from the front eave: it swings like a pendulum from its hook.
  const basket = new Group();
  basket.position.set(-2.4, 3, 1.9);
  const hanging = kit.mesh(
    merge([
      { geometry: new CylinderGeometry(0.008, 0.008, 0.7, 4), colour: P.ink, place: { at: [0, -0.35, 0] } },
      oval(0.26, { at: [0, -0.8, 0], scale: [1, 0.6, 1] }, P.wood),
      ...[0, 1, 2, 3, 4].map((i) =>
        ball(
          0.13,
          [Math.sin(i * 1.3) * 0.2, -0.95 - (i % 3) * 0.12, Math.cos(i * 1.3) * 0.2],
          i % 2 ? P.mint : P.leaf,
        ),
      ),
      ball(0.06, [0.1, -0.68, 0.15], P.blush),
    ]),
    kit.painted(),
  );
  basket.add(hanging);
  return [big, corner, { pivot: basket, amp: 0.06, rate: 0.9, phase: 0.9 }];
}

export interface Lamp {
  readonly group: Group;
  readonly light: PointLight;
  readonly bulb: MeshBasicMaterial;
}

export function buildLamp(kit: Kit): Lamp {
  const group = new Group();
  group.position.set(-2.35, 0, 0.75);
  const stand = kit.mesh(
    merge([
      { geometry: new CylinderGeometry(0.32, 0.36, 0.06, 20), colour: P.ink, place: { at: [0, 0.03, 0] } },
      { geometry: new CylinderGeometry(0.035, 0.035, 2.1, 8), colour: P.ink, place: { at: [0, 1.08, 0] } },
      {
        geometry: new CylinderGeometry(0.3, 0.55, 0.5, 20, 1, true),
        colour: P.marigold,
        place: { at: [0, 2.15, 0] },
      },
      {
        geometry: new TorusGeometry(0.55, 0.025, 6, 24),
        colour: P.tomato,
        place: { at: [0, 1.9, 0], rot: [Math.PI / 2, 0, 0] },
      },
    ]),
    kit.painted(),
  );
  const bulb = kit.keep(new MeshBasicMaterial({ color: '#FFF6DE' }));
  const glow = kit.mesh(new SphereGeometry(0.15, 14, 10), bulb, { at: [0, 1.97, 0] });
  glow.castShadow = false;
  const light = new PointLight('#FFC46B', 0, 9, 1.4);
  light.position.set(0, 1.85, 0);
  group.add(stand, glow, light);
  return { group, light, bulb };
}

export function buildTeaTable(kit: Kit): Group {
  const group = new Group();
  group.position.set(2.2, 0, 1.0);
  const table = kit.mesh(
    merge([
      { geometry: new CylinderGeometry(0.5, 0.5, 0.08, 24), colour: P.wood, place: { at: [0, 0.78, 0] } },
      {
        geometry: new CylinderGeometry(0.06, 0.08, 0.76, 8),
        colour: P.woodDeep,
        place: { at: [0, 0.38, 0] },
      },
      {
        geometry: new CylinderGeometry(0.28, 0.32, 0.04, 16),
        colour: P.woodDeep,
        place: { at: [0, 0.02, 0] },
      },
      {
        geometry: new CylinderGeometry(0.17, 0.15, 0.025, 18),
        colour: P.chalk,
        place: { at: [-0.12, 0.835, 0.12] },
      },
      {
        geometry: new CylinderGeometry(0.1, 0.075, 0.15, 16),
        colour: P.chalk,
        place: { at: [-0.12, 0.92, 0.12] },
      },
      {
        geometry: new TorusGeometry(0.1, 0.014, 6, 18),
        colour: P.cobalt,
        place: { at: [-0.12, 0.965, 0.12], rot: [Math.PI / 2, 0, 0] },
      },
      {
        geometry: new TorusGeometry(0.045, 0.014, 6, 12),
        colour: P.chalk,
        place: { at: [-0.02, 0.92, 0.12] },
      },
      {
        geometry: new CylinderGeometry(0.085, 0.085, 0.01, 14),
        colour: '#B9773A',
        place: { at: [-0.12, 0.985, 0.12] },
      },
      oval(0.2, { at: [0.17, 0.98, -0.1], scale: [1, 0.85, 1] }, P.fig),
      ball(0.06, [0.17, 1.17, -0.1], P.marigold),
      {
        geometry: new CylinderGeometry(0.025, 0.05, 0.22, 8),
        colour: P.fig,
        place: { at: [0.02, 1.02, -0.04], rot: [0, 0, 0.9] },
      },
    ]),
    kit.painted(),
  );
  group.add(table);
  return group;
}
