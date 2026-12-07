import { expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { AFF, allFinite, composePose, TRS, trsToAffine } from './compose-pose';

type Mat = readonly [number, number, number, number, number, number];

const mul = (p: Mat, l: Mat): Mat => [
  p[0] * l[0] + p[2] * l[1],
  p[1] * l[0] + p[3] * l[1],
  p[0] * l[2] + p[2] * l[3],
  p[1] * l[2] + p[3] * l[3],
  p[0] * l[4] + p[2] * l[5] + p[4],
  p[1] * l[4] + p[3] * l[5] + p[5],
];

/** Slow oracle: recursive product up the parent chain. */
function naiveWorld(parent: readonly number[], local: readonly number[], i: number): Mat {
  const own = local.slice(i * AFF, i * AFF + AFF) as unknown as Mat;
  const p = parent[i]!;
  return p < 0 ? own : mul(naiveWorld(parent, local, p), own);
}

const finite = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true });

const rigArb = fc.integer({ min: 1, max: 48 }).chain((n) =>
  fc.record({
    parent: fc.tuple(
      ...Array.from({ length: n }, (_, i) =>
        i === 0 ? fc.constant(-1) : fc.integer({ min: -1, max: i - 1 }),
      ),
    ),
    trs: fc.array(
      fc.tuple(
        finite(-200, 200),
        finite(-200, 200),
        finite(-Math.PI, Math.PI),
        finite(0.2, 2),
        finite(0.2, 2),
      ),
      { minLength: n, maxLength: n },
    ),
  }),
);

test.prop([rigArb], { seed: 21 })(
  'SPEC-021/P1 composePose equals the naive recursive matrix product for random rigs of up to 48 bones',
  ({ parent, trs }) => {
    const n = parent.length;
    const flat = trs.flat();
    const local = new Array<number>(n * AFF).fill(0);
    const world = new Array<number>(n * AFF).fill(0);
    trsToAffine(flat, local, n);
    composePose(parent, local, world, n);
    for (let i = 0; i < n; i++) {
      const want = naiveWorld(parent, local, i);
      for (let k = 0; k < AFF; k++) {
        const got = world[i * AFF + k]!;
        expect(Math.abs(got - want[k]!)).toBeLessThanOrEqual(1e-5 * Math.max(1, Math.abs(want[k]!)));
      }
    }
  },
);

test('trsToAffine encodes translation, clockwise rotation and scale', () => {
  const out = new Float64Array(AFF);
  trsToAffine([5, 7, Math.PI / 2, 2, 3], out, 1);
  expect([...out].map((v) => Math.round(v * 1e9) / 1e9)).toEqual([0, 2, -3, 0, 5, 7]);
  expect(TRS).toBe(5);
});

test('composePose works on typed arrays as well as number arrays', () => {
  const parent = new Int16Array([-1, 0]);
  const local = new Float32Array([1, 0, 0, 1, 10, 0, 1, 0, 0, 1, 5, 5]);
  const world = new Float32Array(12);
  composePose(parent, local, world, 2);
  expect([...world.slice(6)]).toEqual([1, 0, 0, 1, 15, 5]);
});

test('allFinite spots NaN and infinity', () => {
  expect(allFinite([1, 2, 3], 3)).toBe(true);
  expect(allFinite([1, Number.NaN], 2)).toBe(false);
  expect(allFinite([Number.POSITIVE_INFINITY], 1)).toBe(false);
  expect(allFinite([1, Number.NaN], 1)).toBe(true);
});
