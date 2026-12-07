import { expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { B, EYE } from '../rig/spike-rig';
import { AFF, allFinite } from './compose-pose';
import {
  createRigState,
  evaluateFrame,
  IN,
  MIN_STEP_MS,
  NECK_DEFAULT,
  type RigState,
} from './evaluate-frame';
import { BLINK, blinkCurve } from './procedural';

const FRAME = 1000 / 60;
const idle = (reduce = 0) => [0, 0, NECK_DEFAULT, 0, reduce];

function run(st: RigState, inputs: readonly number[], seconds: number, frameMs = FRAME): void {
  for (let t = 0; t < seconds * 1000; t += frameMs) evaluateFrame(st, inputs, frameMs);
}

const anyNumber = fc.oneof(
  fc.double(),
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 1e300, -1e300),
);
const inputsArb = fc.array(fc.tuple(anyNumber, anyNumber, anyNumber, anyNumber, anyNumber), {
  minLength: 1,
  maxLength: 120,
});

test.prop([inputsArb, fc.integer()], { seed: 11 })(
  'SPEC-021/P2 any inputs, including NaN and ±∞, give finite transforms with the pupil inside the eye',
  (frames, seed) => {
    const st = createRigState(seed);
    for (const f of frames) {
      evaluateFrame(st, f, FRAME);
      expect(allFinite(st.world, st.count * AFF)).toBe(true);
      const dx = st.trs[B.eye * 5]! - st.rest[B.eye * 5]!;
      const dy = st.trs[B.eye * 5 + 1]! - st.rest[B.eye * 5 + 1]!;
      expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(4.5 + 1e-9);
    }
    expect(st.nonFinite).toBe(false);
  },
);

test.prop([fc.tuple(anyNumber, anyNumber), fc.integer()], { seed: 13 })(
  'SPEC-021/P2 a held gaze in any direction, diagonals included, keeps the whole pupil inside the eye',
  ([gx, gy], seed) => {
    const st = createRigState(seed);
    // Two seconds is several gaze settle times, so the springs reach the target.
    run(st, [gx, gy, NECK_DEFAULT, 0, 1], 2);
    const dx = st.trs[B.eye * 5]! - st.rest[B.eye * 5]!;
    const dy = st.trs[B.eye * 5 + 1]! - st.rest[B.eye * 5 + 1]!;
    expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(EYE.radius - EYE.pupil + 1e-9);
  },
);

test('SPEC-021/P2 looking to a corner (gaze 1, 1) stops the pupil at the edge of the eye white', () => {
  const st = createRigState(5);
  run(st, [1, 1, NECK_DEFAULT, 0, 1], 2);
  const dx = st.trs[B.eye * 5]! - st.rest[B.eye * 5]!;
  const dy = st.trs[B.eye * 5 + 1]! - st.rest[B.eye * 5 + 1]!;
  expect(Math.hypot(dx, dy)).toBeCloseTo(EYE.radius - EYE.pupil, 3);
  expect(dx).toBeGreaterThan(0);
  expect(dy).toBeGreaterThan(0);
});

test.prop(
  [
    inputsArb,
    fc.integer(),
    fc.array(fc.double({ min: 0, max: 40, noNaN: true }), { minLength: 1, maxLength: 60 }),
  ],
  {
    seed: 12,
  },
)('SPEC-021/P3 same seed, inputs and frame times give identical world transforms', (frames, seed, dts) => {
  const a = createRigState(seed);
  const b = createRigState(seed);
  frames.forEach((f, i) => {
    const dt = dts[i % dts.length]!;
    evaluateFrame(a, f, dt);
    evaluateFrame(b, f, dt);
  });
  expect(a.world).toEqual(b.world);
  expect(a.seed).toBe(b.seed);
});

test('SPEC-021/A1 the pose updates at most 60 times a second on a 120 Hz screen', () => {
  const st = createRigState(1);
  run(st, idle(), 10, 1000 / 120);
  expect(st.updates).toBeLessThanOrEqual(601);
  expect(st.updates).toBeGreaterThanOrEqual(590);
  const skipped = createRigState(1);
  expect(evaluateFrame(skipped, idle(), MIN_STEP_MS - 1)).toBe(false);
});

test('blinks arrive as a Poisson process with a mean gap near 4 s and about 15% doubles', () => {
  const st = createRigState(42);
  let episodes = 0;
  let doubles = 0;
  let prevShut = false;
  let lastStart = -1;
  for (let t = 0; t < 3600 * 1000; t += FRAME) {
    evaluateFrame(st, idle(), FRAME);
    const shut = st.blinkT >= 0;
    if (shut && !prevShut) {
      if (lastStart >= 0 && t - lastStart < 500) doubles += 1;
      else episodes += 1;
      lastStart = t;
    }
    prevShut = shut;
  }
  const meanGap = 3600 / episodes;
  expect(meanGap).toBeGreaterThan(3.6);
  expect(meanGap).toBeLessThan(5);
  expect(doubles / episodes).toBeGreaterThan(0.1);
  expect(doubles / episodes).toBeLessThan(0.2);
});

test('the blink curve closes fast, holds and opens slower', () => {
  expect(blinkCurve(-1)).toBe(0);
  expect(blinkCurve(BLINK.closeS / 2)).toBeCloseTo(0.5);
  expect(blinkCurve(BLINK.closeS + BLINK.holdS / 2)).toBe(1);
  expect(blinkCurve(BLINK.closeS + BLINK.holdS + BLINK.openS)).toBe(0);
  expect(BLINK.openS).toBeGreaterThan(BLINK.closeS);
});

test('SPEC-021/A4 with Reduce Motion on and Hollis idle for 60 s, only the lids move', () => {
  const st = createRigState(7);
  run(st, idle(1), 1);
  const frozen = st.world.map((v, i) => (Math.floor(i / AFF) === B.lidUpper ? 0 : v));
  let lidMoved = false;
  for (let t = 0; t < 60_000; t += FRAME) {
    evaluateFrame(st, idle(1), FRAME);
    const now = st.world.map((v, i) => (Math.floor(i / AFF) === B.lidUpper ? 0 : v));
    expect(now).toEqual(frozen);
    if (st.lid > 0) lidMoved = true;
  }
  expect(lidMoved).toBe(true);
  expect(st.breath).toBe(0);
});

test('without Reduce Motion Hollis breathes and glances while idle', () => {
  const st = createRigState(7);
  const bodyY: number[] = [];
  let glanced = false;
  for (let t = 0; t < 20_000; t += FRAME) {
    evaluateFrame(st, idle(0), FRAME);
    bodyY.push(st.world[B.body * AFF + 5]!);
    if (st.glanceLeft > 0) glanced = true;
  }
  expect(Math.max(...bodyY) - Math.min(...bodyY)).toBeGreaterThan(2);
  expect(glanced).toBe(true);
});

test('neck extension and gaze follow their inputs and settle', () => {
  const st = createRigState(3);
  const inputs = [1, 0, 1, 0, 1];
  run(st, inputs, 2);
  expect(st.springs[4]).toBeCloseTo(1, 3);
  expect(st.springs[0]).toBeCloseTo(1, 3);
  expect(st.trs[B.neck0 * 5]!).toBeGreaterThan(st.rest[B.neck0 * 5]!);
  expect(st.inputs[IN.reduceMotion]).toBe(1);
});

test('a manual blink input closes the lid fully', () => {
  const st = createRigState(3);
  evaluateFrame(st, [0, 0, NECK_DEFAULT, 1, 1], FRAME);
  expect(st.trs[B.lidUpper * 5 + 4]).toBeCloseTo(1, 9);
});

test('SPEC-021/P2 a frame that goes non-finite draws the rest pose and is flagged once', () => {
  const st = createRigState(9);
  st.springs[0] = Number.NaN;
  evaluateFrame(st, idle(), FRAME);
  expect(st.world).toEqual(st.restWorld);
  expect(st.nonFinite).toBe(true);
});
