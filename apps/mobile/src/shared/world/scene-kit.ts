/**
 * Builders shared by Hollis and the glasshouse: toon materials on one 4-band ramp, meshes that remember what
 * must be freed, and a merge for many small coloured pieces into one vertex-coloured mesh (one draw call).
 * Built once per scene; nothing here runs per frame.
 * @complexity merge: time O(V) and space O(V) over the merged vertices.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  Euler,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Quaternion,
  RedFormat,
  Vector3,
} from 'three';

export type Vec3 = readonly [number, number, number];

interface Disposable {
  readonly dispose: () => void;
}

export interface Place {
  readonly at?: Vec3;
  readonly rot?: Vec3;
  readonly scale?: Vec3;
}

export interface Kit {
  readonly paint: (colour: string) => MeshToonMaterial;
  /** Toon material that takes its colour from the geometry (for merged pieces). */
  readonly painted: () => MeshToonMaterial;
  /** Unlit colour: highlights, glass, the sky. */
  readonly flat: (colour: string, opacity?: number) => MeshBasicMaterial;
  readonly mesh: (geometry: BufferGeometry, material: Material, place?: Place) => Mesh;
  readonly keep: <T extends Disposable>(item: T) => T;
  readonly dispose: () => void;
}

/** Four light bands: the banding is what makes the shading read as toy-like rather than plastic. */
function toonRamp(): DataTexture {
  const ramp = new DataTexture(new Uint8Array([120, 178, 228, 255]), 4, 1, RedFormat);
  ramp.minFilter = NearestFilter;
  ramp.magFilter = NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

function placeMatrix(place: Place = {}): Matrix4 {
  const [x, y, z] = place.at ?? [0, 0, 0];
  const [rx, ry, rz] = place.rot ?? [0, 0, 0];
  const [sx, sy, sz] = place.scale ?? [1, 1, 1];
  const q = new Quaternion().setFromEuler(new Euler(rx, ry, rz));
  return new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(sx, sy, sz));
}

export function createKit(): Kit {
  const ramp = toonRamp();
  const owned: Disposable[] = [ramp];
  const keep = <T extends Disposable>(item: T): T => {
    owned.push(item);
    return item;
  };
  return {
    keep,
    paint: (colour) => keep(new MeshToonMaterial({ color: colour, gradientMap: ramp })),
    painted: () => keep(new MeshToonMaterial({ vertexColors: true, gradientMap: ramp })),
    flat: (colour, opacity = 1) =>
      keep(
        new MeshBasicMaterial({
          color: colour,
          transparent: opacity < 1,
          opacity,
          depthWrite: opacity >= 1,
        }),
      ),
    mesh: (geometry, material, place) => {
      const m = new Mesh(keep(geometry), material);
      m.applyMatrix4(placeMatrix(place));
      m.castShadow = true;
      return m;
    },
    dispose: () => {
      owned.forEach((item) => {
        item.dispose();
      });
    },
  };
}

/** One coloured piece for `merge`: the geometry is baked into place and painted. */
export interface Piece {
  readonly geometry: BufferGeometry;
  readonly colour: string;
  readonly place?: Place;
}

/**
 * Merges pieces into one non-indexed geometry with position, normal and colour. The inputs are disposed.
 * Use with `kit.painted()`.
 */
export function merge(pieces: readonly Piece[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  const c = new Color();
  pieces.forEach((piece) => {
    const g = piece.geometry.index === null ? piece.geometry.clone() : piece.geometry.toNonIndexed();
    g.applyMatrix4(placeMatrix(piece.place));
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    c.set(piece.colour);
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colours.push(c.r, c.g, c.b);
    }
    g.dispose();
    piece.geometry.dispose();
  });
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  out.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  out.computeBoundingSphere();
  return out;
}
