import { expect, test } from 'vitest';
import { IN } from './evaluate-frame';
import { costP95, createStats, JANK_MS, recordFrame, STAT, summariseStats, sweepInputs } from './frame-stats';

test('SPEC-021/A1 counters record frames, jank, worst interval and evaluation cost', () => {
  const s = createStats();
  recordFrame(s, { dt: 16, cost: 0.1, updated: true });
  recordFrame(s, { dt: JANK_MS + 1, cost: 0, updated: false });
  expect(s[STAT.frames]).toBe(2);
  expect(s[STAT.jank]).toBe(1);
  expect(s[STAT.worst]).toBe(JANK_MS + 1);
  expect(s[STAT.updates]).toBe(1);
  expect(s[STAT.evalMax]).toBe(0.1);
});

test('SPEC-021/A1 the p95 cost is the upper edge of the bucket holding the 95th sample', () => {
  const s = createStats();
  for (let i = 0; i < 95; i++) recordFrame(s, { dt: 16, cost: 0.05, updated: true });
  for (let i = 0; i < 5; i++) recordFrame(s, { dt: 16, cost: 1.5, updated: true });
  expect(costP95(s)).toBeCloseTo(0.06, 9);
  expect(summariseStats(s, 'idle')).toMatch(/^idle: .* fps .* p95 ≤ 0.06 ms · max 1.50 ms$/);
  const big = createStats();
  recordFrame(big, { dt: 16, cost: 99, updated: true });
  expect(costP95(big)).toBe(2);
});

test('the sweep keeps every input inside its range', () => {
  const out = [0, 0, 0, 0, 0];
  for (let t = 0; t < 60_000; t += 16) {
    sweepInputs(out, t, 1);
    expect(Math.abs(out[IN.gazeX]!)).toBeLessThanOrEqual(1);
    expect(out[IN.neck]!).toBeGreaterThanOrEqual(0);
    expect(out[IN.neck]!).toBeLessThanOrEqual(1);
    expect(out[IN.reduceMotion]).toBe(1);
  }
});
