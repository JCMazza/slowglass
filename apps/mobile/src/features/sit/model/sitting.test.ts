/** The sit as derived state (SPEC-033 §4). Time comes from timestamps only; nothing counts ticks. */
import {
  backToIt,
  elapsedMs,
  endEarly,
  keepGoing,
  phaseAt,
  progress,
  ringStage,
  SIT_LENGTHS,
  startSit,
  takeBreak,
  totalMs,
} from './sitting';

const T0 = 1_765_000_000_000;
const MIN = 60_000;

test('SG-RITUAL-203 SPEC-033/P1: progress is in [0, 1], non-decreasing in now, and comes from the start time', () => {
  for (const minutes of SIT_LENGTHS) {
    const s = startSit(minutes, T0);
    let last = 0;
    for (let at = T0 - MIN; at <= T0 + totalMs(s) + 5 * MIN; at += 17_321) {
      const p = progress(s, at);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
    expect(progress(s, T0 + totalMs(s) / 2)).toBeCloseTo(0.5);
  }
});

test('SG-RITUAL-206 SPEC-033/P2: time on a break never counts', () => {
  const s = startSit(25, T0);
  const before = elapsedMs(s, T0 + 7 * MIN);
  const resting = takeBreak(s, T0 + 7 * MIN);
  expect(phaseAt(resting, T0 + 30 * MIN)).toBe('resting');
  expect(elapsedMs(resting, T0 + 30 * MIN)).toBe(before);
  const back = backToIt(resting, T0 + 30 * MIN);
  expect(elapsedMs(back, T0 + 30 * MIN)).toBe(before);
  expect(elapsedMs(back, T0 + 31 * MIN)).toBe(before + MIN);
  // Repeated taps are harmless.
  expect(takeBreak(resting, T0 + 40 * MIN)).toBe(resting);
  expect(backToIt(back, T0 + 40 * MIN)).toBe(back);
});

test('SG-RITUAL-205 SPEC-033/P3: the check-in is due once half is sat, until it is answered', () => {
  const s = startSit(10, T0);
  expect(phaseAt(s, T0 + 4 * MIN)).toBe('sitting');
  expect(phaseAt(s, T0 + 5 * MIN)).toBe('check-in');
  expect(phaseAt(keepGoing(s), T0 + 5 * MIN)).toBe('sitting');
  // A break taken at the check-in answers it.
  const rested = backToIt(takeBreak(s, T0 + 6 * MIN), T0 + 8 * MIN);
  expect(phaseAt(rested, T0 + 8 * MIN)).toBe('sitting');
});

test('SG-RITUAL-207: the sit is done when the time is sat or when the person says so', () => {
  const s = startSit(45, T0);
  expect(phaseAt(s, T0 + 45 * MIN)).toBe('done');
  expect(phaseAt(endEarly(s, T0 + MIN), T0 + MIN)).toBe('done');
  const early = endEarly(takeBreak(s, T0 + MIN), T0 + 3 * MIN);
  expect(early.pausedAt).toBeNull();
  expect(early.endedEarly).toBe(true);
});

test('SG-RITUAL-204: the ring is named in words at every stage', () => {
  expect([0, 0.2, 0.5, 0.7, 0.95].map(ringStage)).toEqual(['begun', 'early', 'half', 'late', 'nearly']);
});
