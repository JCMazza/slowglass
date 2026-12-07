/**
 * Procedural toon tortoise for the 3D spike (dev only). Built once from three.js primitives: no asset files,
 * no textures apart from a 4-texel toon ramp. The tortoise faces +z; `parts` exposes the nodes the idle
 * animation moves. About 20 meshes and 6,000 triangles; the 13 scutes are one draw call (see shell.ts).
 */
import {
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
  readonly root: Group;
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

function buildStage(kit: Kit): { readonly ground: Mesh; readonly shadow: Mesh } {
  const ground = kit.part(new CircleGeometry(3.4, 48), kit.flat(C.GROUND), [0, 0, 0]);
  ground.rotation.x = -Math.PI / 2;
  const shadow = kit.part(new CircleGeometry(1, 32), kit.flat(C.SHADOW, 0.16), [0, 0.01, 0]);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 1.7, 1);
  return { ground, shadow };
}

/** Soft key, sky/ground fill and a warm rim light. No shadow maps: the ground shadow is a blob. */
export function buildLights(): Group {
  const lights = new Group();
  const fill = new HemisphereLight('#FFF6E0', '#B8D8FF', 1.5);
  const key = new DirectionalLight('#FFFFFF', 2.4);
  key.position.set(2.5, 5, 4);
  const rim = new DirectionalLight('#FFB4C8', 0.9);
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
  root.add(stage.ground, stage.shadow, body);
  return { root, body, ...head, legs, tail, shadow: stage.shadow, dispose: kit.dispose };
}
