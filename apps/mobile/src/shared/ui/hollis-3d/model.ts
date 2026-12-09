/**
 * Procedural toon Hollis for the live home (and the dev 3D route). Built once from three.js primitives: no
 * asset files, no textures apart from a 4-texel toon ramp. The tortoise faces +z; `parts` exposes the nodes
 * the idle animation moves. About 30 meshes and 7,000 triangles; the 13 scutes are one draw call (see
 * shell.ts) and the glasshouse glazing behind him is unlit, so the scene stays light on a mid-range GPU.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  DataTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  type Object3D,
  RedFormat,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import * as C from './palette';
import { DOME, buildScuteGeometry } from './shell';

export interface TortoiseParts {
  /** The whole scene: glasshouse, lawn and the figure. Never transformed. */
  readonly root: Group;
  /** Hollis and his shadow: the animator sets its yaw so he stands three-quarters on. */
  readonly figure: Group;
  /** Shell, belly, head, legs and tail: scaled by breathing. */
  readonly body: Group;
  /** Rotates at the base of the neck: yaw on y, pitch on x. */
  readonly headPivot: Group;
  readonly eyes: readonly Object3D[];
  readonly pupils: readonly Object3D[];
  readonly legs: readonly Object3D[];
  readonly tail: Object3D;
  readonly shadow: Object3D;
  /** Frees GPU buffers and programs. r3f does not dispose objects mounted with <primitive>. */
  readonly dispose: () => void;
}

/** Height of the shell's lower edge above the ground. */
export const BODY_Y = 0.52;
const LEG_SPOTS = [
  [-0.7, 0.78],
  [0.7, 0.78],
  [-0.72, -0.72],
  [0.72, -0.72],
] as const;

type Vec3 = readonly [number, number, number];

interface Disposable {
  readonly dispose: () => void;
}

/** Makes materials and meshes and remembers what must be freed with the scene. */
interface Kit {
  readonly ramp: DataTexture;
  readonly paint: (colour: string) => MeshToonMaterial;
  readonly flat: (colour: string, opacity?: number) => MeshBasicMaterial;
  readonly part: (geometry: BufferGeometry, material: Material, at: Vec3) => Mesh;
  readonly keep: <T extends Disposable>(item: T) => T;
  readonly dispose: () => void;
}

/** Four light bands: the banding is what makes the shading read as "toon". */
function toonRamp(): DataTexture {
  const ramp = new DataTexture(new Uint8Array([110, 170, 225, 255]), 4, 1, RedFormat);
  ramp.minFilter = NearestFilter;
  ramp.magFilter = NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

function createKit(): Kit {
  const ramp = toonRamp();
  const owned: Disposable[] = [ramp];
  const keep = <T extends Disposable>(item: T): T => {
    owned.push(item);
    return item;
  };
  return {
    ramp,
    keep,
    paint: (colour) => keep(new MeshToonMaterial({ color: colour, gradientMap: ramp })),
    flat: (colour, opacity = 1) =>
      keep(
        new MeshBasicMaterial({ color: colour, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }),
      ),
    part: (geometry, material, at) => {
      const mesh = new Mesh(keep(geometry), material);
      mesh.position.set(at[0], at[1], at[2]);
      return mesh;
    },
    dispose: () => {
      owned.forEach((item) => {
        item.dispose();
      });
    },
  };
}

function buildShell(kit: Kit): Group {
  const shell = new Group();
  const dome = new SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const base = kit.part(dome, kit.paint(C.SHELL_BASE), [0, 0, 0]);
  base.scale.set(DOME.x * 1.03, DOME.y * 0.985, DOME.z * 1.03);
  const scuteMaterial = kit.keep(new MeshToonMaterial({ vertexColors: true, gradientMap: kit.ramp }));
  const scutes = kit.part(buildScuteGeometry(), scuteMaterial, [0, 0, 0]);
  const rim = kit.part(new TorusGeometry(1, 0.09, 10, 48), kit.paint(C.SHELL_RIM), [0, 0.02, 0]);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(DOME.x * 1.03, DOME.z * 1.03, 1.25);
  const belly = kit.part(new SphereGeometry(1, 24, 12), kit.paint(C.PLASTRON), [0, -0.02, 0]);
  belly.scale.set(DOME.x * 0.97, 0.2, DOME.z * 0.97);
  shell.add(base, scutes, rim, belly);
  return shell;
}

function buildEye(kit: Kit, side: number): { readonly eye: Group; readonly pupil: Mesh } {
  const eye = new Group();
  eye.position.set(side * 0.16, 0.13, 0.29);
  eye.rotation.y = side * 0.45;
  const white = kit.part(new SphereGeometry(0.105, 16, 12), kit.paint(C.EYE_WHITE), [0, 0, 0]);
  white.scale.z = 0.7;
  const pupil = kit.part(new SphereGeometry(0.055, 12, 10), kit.flat(C.PUPIL), [0, 0, 0.055]);
  pupil.scale.z = 0.6;
  eye.add(white, pupil);
  return { eye, pupil };
}

function buildHead(kit: Kit): Pick<TortoiseParts, 'headPivot' | 'eyes' | 'pupils'> {
  const headPivot = new Group();
  headPivot.position.set(0, 0.1, DOME.z - 0.2);
  const neck = kit.part(new CapsuleGeometry(0.19, 0.42, 6, 14), kit.paint(C.SKIN), [0, 0.2, 0.3]);
  neck.rotation.x = 0.95;
  const head = new Group();
  head.position.set(0, 0.42, 0.56);
  const skull = kit.part(new SphereGeometry(0.36, 24, 18), kit.paint(C.SKIN), [0, 0, 0]);
  skull.scale.set(1, 0.92, 1.06);
  const smile = kit.part(new TorusGeometry(0.11, 0.02, 6, 16, Math.PI), kit.flat(C.PUPIL), [0, -0.06, 0.355]);
  smile.rotation.set(0.25, 0, Math.PI);
  const cheeks = [-1, 1].map((side) => {
    const cheek = kit.part(new SphereGeometry(0.07, 12, 8), kit.paint(C.CHEEK), [side * 0.25, -0.03, 0.25]);
    cheek.scale.z = 0.4;
    cheek.rotation.y = side * 0.75;
    return cheek;
  });
  const left = buildEye(kit, -1);
  const right = buildEye(kit, 1);
  head.add(skull, smile, ...cheeks, left.eye, right.eye);
  headPivot.add(neck, head);
  return { headPivot, eyes: [left.eye, right.eye], pupils: [left.pupil, right.pupil] };
}

function buildLegs(kit: Kit): Group[] {
  return LEG_SPOTS.map(([x, z]) => {
    const leg = new Group();
    leg.position.set(x, 0.02, z);
    const limb = kit.part(new CapsuleGeometry(0.2, 0.26, 6, 14), kit.paint(C.SKIN), [0, -0.22, 0]);
    const foot = kit.part(new SphereGeometry(0.22, 14, 10), kit.paint(C.SKIN_DARK), [0, -0.44, 0.05]);
    foot.scale.set(1, 0.45, 1.15);
    leg.add(limb, foot);
    return leg;
  });
}

/** The lawn runs toward the camera; its far edge tucks under the glasshouse sill. */
const LAWN_Z = 3.6;

function buildStage(kit: Kit): { readonly ground: Group; readonly shadow: Mesh } {
  const ground = new Group();
  const edge = kit.part(new CircleGeometry(7.15, 64), kit.flat(C.GROUND_EDGE), [0, -0.005, LAWN_Z]);
  edge.rotation.x = -Math.PI / 2;
  const lawn = kit.part(new CircleGeometry(7, 64), kit.flat(C.GROUND), [0, 0, LAWN_Z]);
  lawn.rotation.x = -Math.PI / 2;
  ground.add(edge, lawn);
  const shadow = kit.part(new CircleGeometry(1, 32), kit.flat(C.SHADOW, 0.14), [0, 0.01, 0]);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 1.7, 1);
  return { ground, shadow };
}

const GLASS_Z = -3.4;
const GLASS_SPAN = 6.5;
const BAY = 1.3;
const BAR = 0.07;

/**
 * The glasshouse behind him: a round-headed window of thin glazing bars, unlit and flat, so it costs one cheap
 * material and reads as glass without any transparency.
 */
function buildGlasshouse(kit: Kit): Group {
  const glass = new Group();
  const bar = kit.flat(C.GLAZING);
  const sill = kit.flat(C.GLAZING_SHADE);
  const arch = 2.6;
  const springing = 2.3;
  for (let x = -GLASS_SPAN; x <= GLASS_SPAN + 1e-6; x += BAY) {
    const inArch = Math.abs(x) < arch;
    const top = inArch ? springing + Math.sqrt(arch * arch - x * x) : springing;
    const height = top + 0.4;
    glass.add(kit.part(new BoxGeometry(BAR, height, BAR), bar, [x, height / 2 - 0.4, GLASS_Z]));
  }
  [0.85, springing].forEach((y) => {
    glass.add(kit.part(new BoxGeometry(GLASS_SPAN * 2, BAR, BAR), bar, [0, y, GLASS_Z]));
  });
  const head = kit.part(new TorusGeometry(arch, BAR * 0.9, 6, 40, Math.PI), bar, [0, springing, GLASS_Z]);
  const inner = kit.part(new TorusGeometry(arch * 0.62, BAR * 0.7, 6, 32, Math.PI), bar, [
    0,
    springing,
    GLASS_Z,
  ]);
  glass.add(head, inner);
  glass.add(kit.part(new BoxGeometry(GLASS_SPAN * 2 + 1, 0.4, 0.3), sill, [0, -0.2, GLASS_Z - 0.1]));
  return glass;
}

/** Soft key, sky/ground fill and a warm rim light. No shadow maps: the ground shadow is a blob. */
export function buildLights(): Group {
  const lights = new Group();
  const fill = new HemisphereLight('#FFF3CF', '#BDEBD0', 1.25);
  const key = new DirectionalLight('#FFFDF5', 1.9);
  key.position.set(2.5, 5, 4);
  const rim = new DirectionalLight('#FFBE2E', 0.7);
  rim.position.set(-3, 2.5, -4);
  lights.add(fill, key, rim);
  return lights;
}

export function buildTortoise(): TortoiseParts {
  const kit = createKit();
  const root = new Group();
  const body = new Group();
  body.position.y = BODY_Y;
  const head = buildHead(kit);
  const legs = buildLegs(kit);
  const tail = kit.part(new ConeGeometry(0.11, 0.42, 12), kit.paint(C.SKIN), [0, 0.02, -DOME.z - 0.12]);
  tail.rotation.x = -Math.PI / 2 - 0.35;
  body.add(buildShell(kit), head.headPivot, ...legs, tail);
  const stage = buildStage(kit);
  const figure = new Group();
  figure.add(stage.shadow, body);
  root.add(buildGlasshouse(kit), stage.ground, figure);
  return { root, figure, body, ...head, legs, tail, shadow: stage.shadow, dispose: kit.dispose };
}
