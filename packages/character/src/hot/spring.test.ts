import { expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { omegaFor, springStep } from './spring';

const dtArb = fc.array(fc.double({ min: 0.001, max: 0.05, noNaN: true }), { minLength: 1, maxLength: 200 });
const posArb = fc.double({ min: -100, max: 100, noNaN: true, noDefaultInfinity: true });

test.prop([posArb, posArb, dtArb], { seed: 5 })(
  'SPEC-021/P5 after a step change of target from rest, distance to the target never increases',
  (start, target, dts) => {
    const s = [start, 0];
    const omega = omegaFor(350);
    let prev = Math.abs(start - target);
    for (const dt of dts) {
      springStep(s, 0, target, omega, dt);
      const d = Math.abs(s[0]! - target);
      expect(d).toBeLessThanOrEqual(prev + 1e-9);
      prev = d;
    }
  },
);

test.prop([posArb, fc.double({ min: -500, max: 500, noNaN: true }), posArb, dtArb], { seed: 6 })(
  'SPEC-021/P5 from any velocity the spring never crosses its target (no overshoot)',
  (start, velocity, target, dts) => {
    const s = [start, velocity];
    const side = Math.sign(start - target);
    for (const dt of dts) {
      springStep(s, 0, target, omegaFor(350), dt);
      const now = Math.sign(s[0]! - target);
      if (side !== 0) expect(now === side || now === 0).toBe(true);
    }
  },
);

test('a spring settles within 1% in its stated time from rest', () => {
  const s = [0, 0];
  const omega = omegaFor(350);
  for (let t = 0; t < 0.35; t += 1 / 60) springStep(s, 0, 1, omega, 1 / 60);
  expect(s[0]).toBeGreaterThanOrEqual(0.985);
  expect(s[0]).toBeLessThanOrEqual(1);
});

test('the step is exact: one big dt equals many small ones', () => {
  const a = [0, 0];
  const b = [0, 0];
  const omega = omegaFor(900);
  springStep(a, 0, 1, omega, 0.2);
  for (let i = 0; i < 20; i++) springStep(b, 0, 1, omega, 0.01);
  expect(a[0]).toBeCloseTo(b[0]!, 9);
  expect(a[1]).toBeCloseTo(b[1]!, 9);
});
