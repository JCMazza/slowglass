import {
  JANK_MS,
  RUN_MS,
  WARM_UP_MS,
  breath,
  createPacingMeter,
  damp,
  easing,
  eyeOpenness,
  idleLook,
  lookAtTap,
  perk,
} from './motion';

test('breathing stays within one breath', () => {
  for (let t = 0; t < 20; t += 0.05) expect(Math.abs(breath(t))).toBeLessThanOrEqual(1);
  expect(breath(0.9)).toBeCloseTo(1);
});

test('the eyes are open most of the time and shut fully during a blink', () => {
  const samples = Array.from({ length: 15_650 }, (_, i) => eyeOpenness(i / 1000));
  expect(samples.every((v) => v >= 0 && v <= 1)).toBe(true);
  expect(samples.filter((v) => v === 1).length / samples.length).toBeGreaterThan(0.9);
  expect(Math.min(...samples)).toBeLessThan(0.05);
  // 2.8 s gap, 0.16 s blink at its end: mid-blink is at 2.72 s.
  expect(eyeOpenness(2.72)).toBeLessThan(0.05);
  expect(eyeOpenness(1)).toBe(1);
});

test('damp eases toward the target at any frame rate and never overshoots', () => {
  const at60 = Array.from({ length: 60 }).reduce<number>((v) => damp(v, 1, easing(7, 1 / 60)), 0);
  const at30 = Array.from({ length: 30 }).reduce<number>((v) => damp(v, 1, easing(7, 1 / 30)), 0);
  expect(at60).toBeCloseTo(at30, 6);
  expect(at60).toBeGreaterThan(0.99);
  expect(at60).toBeLessThanOrEqual(1);
});

test('a tap maps to head angles: right is positive yaw, up is negative pitch, clamped', () => {
  expect(lookAtTap(1, 0).yaw).toBeGreaterThan(0);
  expect(lookAtTap(-1, 0).yaw).toBeLessThan(0);
  expect(lookAtTap(0, 1).pitch).toBeLessThan(0);
  expect(lookAtTap(5, -5)).toEqual(lookAtTap(1, -1));
  expect(Math.abs(idleLook(3).yaw)).toBeLessThan(0.3);
});

test('the hop is over within 0.6 s', () => {
  expect(perk(-1)).toBe(0);
  expect(perk(0.2)).toBeGreaterThan(0.3);
  expect(perk(0.7)).toBe(0);
  expect(perk(Number.POSITIVE_INFINITY)).toBe(0);
});

test('the pacing meter skips the warm-up, measures 20 s and then freezes', () => {
  const meter = createPacingMeter();
  const dt = 1000 / 60;
  let since = 0;
  let windows = 0;
  for (let i = 0; i < 99; i += 1) {
    if (meter.tick(10, i * 10)) windows += 1;
  }
  expect(meter.read().frames).toBe(0);
  expect(windows).toBe(1);
  expect(meter.read().liveFps).toBeCloseTo(100, 3);
  since = WARM_UP_MS;
  meter.tick(JANK_MS + 1, since);
  while (!meter.read().complete) {
    since += dt;
    meter.tick(dt, since);
  }
  const done = meter.read();
  expect(done.janky).toBe(1);
  expect(done.worstMs).toBeCloseTo(JANK_MS + 1);
  expect(done.elapsedMs).toBeGreaterThanOrEqual(RUN_MS);
  expect(done.averageFps).toBeGreaterThan(59.5);
  expect(done.averageFps).toBeLessThanOrEqual(60);
  meter.tick(500, since + 500);
  expect(meter.read().frames).toBe(done.frames);
});
