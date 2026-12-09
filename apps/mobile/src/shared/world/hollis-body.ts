/**
 * Hollis below the neck: the domed shell (scutes, horn seams, marigold rim, cream belly), four stumpy legs with
 * pale nails, a tail, and the writing props (a notebook on the floor and a pen in his raised foot).
 * Built once; merged where parts never move apart, so the body is 9 draw calls.
 */
import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  type Mesh,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { type Kit, type Piece, merge } from './scene-kit';
import { DOME, buildScutes } from './shell-dome';
import { HOLLIS, P } from './world-palette';

/** Height of the shell's lower edge above the ground. */
export const BODY_Y = 0.44;

/** Front left, front right, back left, back right, in body space (x right, z forward). */
const LEG_SPOTS = [
  [-0.66, 0.66],
  [0.66, 0.66],
  [-0.68, -0.64],
  [0.68, -0.64],
] as const;

export function buildShell(kit: Kit): Group {
  const shell = new Group();
  const hull = merge([
    {
      geometry: new SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      colour: HOLLIS.seam,
      place: { scale: [DOME.x * 1.02, DOME.y * 0.985, DOME.z * 1.02] },
    },
    {
      geometry: new TorusGeometry(1, 0.05, 8, 48),
      colour: HOLLIS.rim,
      place: { at: [0, 0.03, 0], rot: [Math.PI / 2, 0, 0], scale: [DOME.x * 1.035, DOME.z * 1.035, 1] },
    },
    {
      geometry: new SphereGeometry(1, 20, 6),
      colour: HOLLIS.belly,
      place: { at: [0, -0.03, 0], scale: [DOME.x * 0.97, 0.2, DOME.z * 0.97] },
    },
  ]);
  shell.add(kit.mesh(hull, kit.painted()), kit.mesh(buildScutes(), kit.painted()));
  return shell;
}

function legPieces(): Piece[] {
  const nails: Piece[] = [-1, 0, 1].map((i) => ({
    geometry: new SphereGeometry(0.05, 6, 4),
    colour: HOLLIS.nail,
    place: { at: [i * 0.1, -0.4, 0.27 - Math.abs(i) * 0.03], scale: [1, 0.8, 1] },
  }));
  return [
    { geometry: new CapsuleGeometry(0.19, 0.2, 4, 12), colour: HOLLIS.skin, place: { at: [0, -0.2, 0] } },
    {
      geometry: new SphereGeometry(0.22, 12, 8),
      colour: HOLLIS.feet,
      place: { at: [0, -0.37, 0.06], scale: [1, 0.5, 1.15] },
    },
    ...nails,
  ];
}

export interface Legs {
  readonly legs: readonly Group[];
  /** The front right leg (screen right when he faces you): waves and holds the pen. */
  readonly paw: Group;
  readonly pen: Mesh;
}

export function buildLegs(kit: Kit): Legs {
  const material = kit.painted();
  const legs = LEG_SPOTS.map(([x, z]) => {
    const leg = new Group();
    leg.position.set(x, 0.04, z);
    leg.add(kit.mesh(merge(legPieces()), material));
    return leg;
  });
  const pen = kit.mesh(
    merge([
      { geometry: new CylinderGeometry(0.03, 0.03, 0.42, 8), colour: P.fig },
      {
        geometry: new ConeGeometry(0.03, 0.07, 8),
        colour: P.ink,
        place: { at: [0, -0.245, 0], rot: [Math.PI, 0, 0] },
      },
      {
        geometry: new CylinderGeometry(0.034, 0.034, 0.08, 8),
        colour: P.marigold,
        place: { at: [0, 0.2, 0] },
      },
    ]),
    material,
    { at: [0.02, -0.3, 0.3], rot: [0.9, 0, -0.25] },
  );
  const paw = legs[1] ?? new Group();
  paw.add(pen);
  return { legs, paw, pen };
}

export function buildTail(kit: Kit): Mesh {
  return kit.mesh(new ConeGeometry(0.11, 0.4, 12), kit.paint(HOLLIS.skin), {
    at: [0, 0.04, -DOME.z - 0.1],
    rot: [-Math.PI / 2 - 0.35, 0, 0],
  });
}

/** An open notebook on the floor in front of him: cobalt cover, cream pages, a marigold ribbon. */
export function buildNotebook(kit: Kit): Mesh {
  const page = (x: number, tilt: number): Piece => ({
    geometry: new BoxGeometry(0.36, 0.03, 0.48),
    colour: P.chalk,
    place: { at: [x, 0.045, 0], rot: [0, 0, tilt] },
  });
  const line = (x: number, z: number): Piece => ({
    geometry: new BoxGeometry(0.26, 0.004, 0.018),
    colour: P.cobaltPale,
    place: { at: [x, 0.064, z] },
  });
  const notebook = kit.mesh(
    merge([
      { geometry: new BoxGeometry(0.8, 0.03, 0.54), colour: P.cobalt },
      page(-0.19, 0.03),
      page(0.19, -0.03),
      line(-0.19, -0.12),
      line(-0.19, -0.04),
      line(-0.19, 0.04),
      line(0.19, -0.12),
      {
        geometry: new BoxGeometry(0.035, 0.012, 0.5),
        colour: P.marigold,
        place: { at: [0.02, 0.064, 0.06] },
      },
    ]),
    kit.painted(),
    { at: [0.95, -BODY_Y + 0.02, 1.7], rot: [0, -0.5, 0] },
  );
  notebook.receiveShadow = true;
  return notebook;
}
