/**
 * Forward kinematics for the cutout rig (SPEC-021 design §6, ALGORITHMS H20). Bones are stored in topological
 * order (every parent index is lower than its child's), so world transforms compose in one forward pass.
 * Affines are 2D, six floats per bone: [a, b, c, d, e, f] for x' = a·x + c·y + e, y' = b·x + d·y + f.
 *
 * Every function here is a worklet (runs on the Reanimated UI thread) and allocates nothing.
 */

/** A writable numeric buffer: a typed array or a plain number array (worklet runtimes support both). */
export type Buf = Float32Array | Float64Array | number[];
export type IndexBuf = Int16Array | Int32Array | number[];

/** Affine stride. */
export const AFF = 6;
/** TRS stride: [tx, ty, rotation (rad, clockwise in y-down space), sx, sy]. */
export const TRS = 5;

/**
 * local TRS → local affine for `count` bones.
 * @complexity time O(B) space O(1) extra
 * @bounds B ≤ 20 (hard 48)
 */
export function trsToAffine(trs: Buf, out: Buf, count: number): void {
  'worklet';
  for (let i = 0; i < count; i++) {
    const t = i * TRS;
    const o = i * AFF;
    const r = trs[t + 2]!;
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    const sx = trs[t + 3]!;
    const sy = trs[t + 4]!;
    out[o] = cos * sx;
    out[o + 1] = sin * sx;
    out[o + 2] = -sin * sy;
    out[o + 3] = cos * sy;
    out[o + 4] = trs[t]!;
    out[o + 5] = trs[t + 1]!;
  }
}

/**
 * world[i] = world[parent[i]] · local[i]; the root (parent −1) copies its local.
 * @complexity time O(B) space O(1) extra
 * @bounds B ≤ 20 (hard 48)
 */
export function composePose(parent: IndexBuf, local: Buf, world: Buf, count: number): void {
  'worklet';
  for (let i = 0; i < count; i++) {
    const o = i * AFF;
    const p = parent[i]!;
    const la = local[o]!;
    const lb = local[o + 1]!;
    const lc = local[o + 2]!;
    const ld = local[o + 3]!;
    const le = local[o + 4]!;
    const lf = local[o + 5]!;
    if (p < 0) {
      world[o] = la;
      world[o + 1] = lb;
      world[o + 2] = lc;
      world[o + 3] = ld;
      world[o + 4] = le;
      world[o + 5] = lf;
      continue;
    }
    const q = p * AFF;
    const pa = world[q]!;
    const pb = world[q + 1]!;
    const pc = world[q + 2]!;
    const pd = world[q + 3]!;
    world[o] = pa * la + pc * lb;
    world[o + 1] = pb * la + pd * lb;
    world[o + 2] = pa * lc + pc * ld;
    world[o + 3] = pb * lc + pd * ld;
    world[o + 4] = pa * le + pc * lf + world[q + 4]!;
    world[o + 5] = pb * le + pd * lf + world[q + 5]!;
  }
}

/**
 * True when the first `n` values are all finite.
 * @complexity time O(n) space O(1)
 */
export function allFinite(buf: Buf, n: number): boolean {
  'worklet';
  for (let i = 0; i < n; i++) if (!Number.isFinite(buf[i]!)) return false;
  return true;
}
