import { EASING, MOTION, MOTION_TOKENS, motionFor, REDUCED_FADE_MS, springConfig } from './motion';

/** Integrate a damped spring from rest at 0 toward 1 with small steps; return the largest position reached. */
function peak(cfg: ReturnType<typeof springConfig>, ms: number): number {
  let x = 0;
  let v = 0;
  let max = 0;
  const dt = 0.0005;
  for (let t = 0; t < ms / 1000; t += dt) {
    const a = (-cfg.stiffness * (x - 1) - cfg.damping * v) / cfg.mass;
    v += a * dt;
    x += v * dt;
    max = Math.max(max, x);
  }
  return max;
}

test('SG-UI-007 SPEC-029/P3 every motion token is critically damped or eased without overshoot', () => {
  for (const token of MOTION_TOKENS) {
    const spec = motionFor(token, false);
    switch (spec.kind) {
      case 'spring': {
        const cfg = springConfig(spec);
        expect(spec.dampingRatio).toBeGreaterThanOrEqual(1);
        expect(cfg.damping ** 2).toBeGreaterThanOrEqual(4 * cfg.stiffness * cfg.mass - 1e-6);
        expect(cfg.overshootClamping).toBe(true);
        expect(peak(cfg, spec.durationMs * 3)).toBeLessThanOrEqual(1 + 1e-3);
        break;
      }
      case 'timing':
        for (const y of [EASING[spec.easing][1], EASING[spec.easing][3]]) {
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(1);
        }
        break;
      case 'fade':
        break;
    }
  }
});

test('SG-UI-007 the settle spring reaches 99% within its stated time', () => {
  const spec = MOTION.settle;
  if (spec.kind !== 'spring') throw new Error('settle must be a spring');
  const cfg = springConfig(spec);
  const omega = Math.sqrt(cfg.stiffness);
  const t = spec.durationMs / 1000;
  expect(1 - (1 + omega * t) * Math.exp(-omega * t)).toBeGreaterThanOrEqual(0.99 - 1e-3);
});

test('SG-UI-008 SPEC-029/P3 under Reduce Motion every token is a fade of at most 200 ms', () => {
  for (const token of MOTION_TOKENS) {
    const spec = motionFor(token, true);
    expect(spec.kind).toBe('fade');
    expect(spec.durationMs).toBeLessThanOrEqual(REDUCED_FADE_MS);
  }
});

test('art bible §9 durations are kept', () => {
  expect(MOTION.press.durationMs).toBe(120);
  expect(MOTION.settle.durationMs).toBe(320);
  expect(MOTION.page.durationMs).toBe(480);
  expect(MOTION.mood.durationMs).toBeGreaterThanOrEqual(300);
  expect(MOTION.mood.durationMs).toBeLessThanOrEqual(600);
  expect(MOTION.ritual.durationMs).toBeGreaterThanOrEqual(900);
  expect(MOTION.ritual.durationMs).toBeLessThanOrEqual(1400);
});
