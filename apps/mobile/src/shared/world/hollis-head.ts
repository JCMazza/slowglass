/**
 * Hollis's head: a round skull and soft muzzle on a short neck, big eyes with two highlights each, upper and
 * lower lids that close, droop and smile, blush cheeks and a small mouth. Faces +z. 12 meshes.
 * `apply` writes one frame of spring values onto the nodes: O(1), no allocation.
 */
import {
  CapsuleGeometry,
  CircleGeometry,
  Group,
  type Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { CH } from './pose-targets';
import { type Kit, merge } from './scene-kit';
import { HOLLIS } from './world-palette';

export interface Head {
  /** Rotates at the base of the neck (order YXZ: yaw, then pitch, then roll). */
  readonly pivot: Group;
  readonly apply: (v: Float32Array, blink: number) => void;
}

const MOUNT_Y = 0.06;
const MOUNT_Z = 0.1;
const UPPER_OPEN = -0.95;
const UPPER_SHUT = 1.52;
const LOWER_OPEN = 0.98;
const LOWER_SMILE = -0.2;
const at = (v: Float32Array, ch: number) => v[ch] ?? 0;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

function buildSkull(kit: Kit): Mesh {
  const geometry = merge([
    {
      geometry: new CapsuleGeometry(0.2, 0.42, 4, 12),
      colour: HOLLIS.skin,
      place: { at: [0, 0.2, 0.2], rot: [0.85, 0, 0] },
    },
    {
      geometry: new SphereGeometry(0.42, 24, 16),
      colour: HOLLIS.skin,
      place: { at: [0, 0.5, 0.5], scale: [1.06, 0.95, 1] },
    },
    {
      geometry: new SphereGeometry(0.27, 16, 10),
      colour: HOLLIS.skin,
      place: { at: [0, 0.38, 0.74], scale: [1.18, 0.78, 0.92] },
    },
    { geometry: new SphereGeometry(0.022, 8, 6), colour: HOLLIS.iris, place: { at: [-0.07, 0.43, 0.98] } },
    { geometry: new SphereGeometry(0.022, 8, 6), colour: HOLLIS.iris, place: { at: [0.07, 0.43, 0.98] } },
  ]);
  return kit.mesh(geometry, kit.painted());
}

interface Eye {
  readonly group: Group;
  readonly look: Group;
  readonly upper: Mesh;
  readonly lower: Mesh;
}

function buildEye(kit: Kit, side: number, lidMaterial: ReturnType<Kit['paint']>): Eye {
  const group = new Group();
  group.position.set(side * 0.19, 0.6, 0.83);
  group.rotation.set(0, side * 0.34, 0);
  group.scale.set(1, 1.08, 0.78);
  const white = kit.mesh(new SphereGeometry(0.135, 16, 12), kit.paint(HOLLIS.eyeWhite));
  const lookMaterial = kit.keep(new MeshBasicMaterial({ vertexColors: true }));
  const look = new Group();
  const iris = kit.mesh(
    merge([
      {
        geometry: new SphereGeometry(0.085, 14, 10),
        colour: HOLLIS.iris,
        place: { at: [0, 0, 0.104], scale: [1, 1.08, 0.45] },
      },
      {
        geometry: new SphereGeometry(0.028, 10, 8),
        colour: HOLLIS.shine,
        place: { at: [-0.028, 0.034, 0.142], scale: [1, 1, 0.3] },
      },
      {
        geometry: new SphereGeometry(0.013, 8, 6),
        colour: HOLLIS.shine,
        place: { at: [0.026, -0.024, 0.143], scale: [1, 1, 0.3] },
      },
    ]),
    lookMaterial,
  );
  iris.castShadow = false;
  look.add(iris);
  const upper = kit.mesh(new SphereGeometry(0.158, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), lidMaterial);
  const lower = kit.mesh(
    new SphereGeometry(0.155, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    lidMaterial,
  );
  // The head's own shadow covers the eyes; they need not draw again into the shadow map.
  white.castShadow = false;
  upper.castShadow = false;
  lower.castShadow = false;
  group.add(white, look, upper, lower);
  return { group, look, upper, lower };
}

function buildFace(kit: Kit): { readonly cheeks: readonly Mesh[]; readonly mouth: Mesh } {
  const blush = kit.keep(new MeshBasicMaterial({ color: HOLLIS.cheek, transparent: true, opacity: 0.9 }));
  const cheeks = [-1, 1].map((side) => {
    const cheek = kit.mesh(new CircleGeometry(0.075, 16), blush, {
      at: [side * 0.33, 0.45, 0.76],
      rot: [0, side * 0.62, 0],
      scale: [1.2, 0.8, 1],
    });
    cheek.castShadow = false;
    return cheek;
  });
  const mouth = kit.mesh(new TorusGeometry(0.075, 0.016, 6, 18, Math.PI), kit.flat(HOLLIS.mouth), {
    at: [0, 0.3, 0.97],
    rot: [-0.35, 0, Math.PI],
  });
  mouth.castShadow = false;
  return { cheeks, mouth };
}

export function buildHead(kit: Kit): Head {
  const pivot = new Group();
  pivot.rotation.order = 'YXZ';
  const mount = new Group();
  mount.scale.setScalar(1.14);
  const lid = kit.paint(HOLLIS.skinShade);
  const eyes = [buildEye(kit, -1, lid), buildEye(kit, 1, lid)];
  const { cheeks, mouth } = buildFace(kit);
  mount.add(buildSkull(kit), ...eyes.map((e) => e.group), ...cheeks, mouth);
  pivot.add(mount);

  const apply = (v: Float32Array, blink: number) => {
    const reach = at(v, CH.reach);
    mount.position.set(0, MOUNT_Y + reach * 0.05, MOUNT_Z + reach * 0.17);
    pivot.rotation.set(at(v, CH.headPitch), at(v, CH.headYaw), at(v, CH.headRoll));
    const upper = mix(UPPER_OPEN, UPPER_SHUT, clamp01(Math.max(at(v, CH.lidUpper), blink)));
    const lower = mix(LOWER_OPEN, LOWER_SMILE, clamp01(at(v, CH.lidLower)));
    const lx = Math.max(-1, Math.min(1, at(v, CH.lookX))) * 0.045;
    const ly = Math.max(-1, Math.min(1, at(v, CH.lookY))) * 0.04;
    eyes.forEach((e) => {
      e.upper.rotation.set(upper, 0, 0);
      e.lower.rotation.set(lower, 0, 0);
      e.look.position.set(lx, ly, 0);
    });
    const cheek = 0.65 + 0.45 * clamp01(at(v, CH.cheek) / 1.6);
    cheeks.forEach((c) => {
      c.scale.set(1.2 * cheek, 0.8 * cheek, 1);
    });
    const smile = clamp01(at(v, CH.smile));
    mouth.scale.set(0.75 + 0.45 * smile, 0.25 + 0.95 * smile, 1);
  };
  return { pivot, apply };
}
