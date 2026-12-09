/**
 * The sit as plain derived state (SPEC-033 §6.2). Nothing counts ticks: every phase and the ring come from
 * the start timestamp, the paused time and `now`, so a phone that slept for twenty minutes shows the right
 * thing on its first render back (SG-RITUAL-203, SG-RITUAL-208).
 * @complexity every function here is O(1) time and space.
 */

export const SIT_LENGTHS = [10, 25, 45] as const;
export type SitMinutes = (typeof SIT_LENGTHS)[number];

const MINUTE_MS = 60_000;
/** The check-in shows once half the chosen time has been sat (SG-RITUAL-205). */
const CHECK_IN_AT = 0.5;

export interface Sitting {
  readonly minutes: SitMinutes;
  /** Epoch ms when the sit began. */
  readonly startedAt: number;
  /** Epoch ms when the current break began; null while sitting. */
  readonly pausedAt: number | null;
  /** Total ms spent on finished breaks. */
  readonly pausedMs: number;
  /** True once the halfway check-in has been answered (any answer, a break included). */
  readonly checkedIn: boolean;
  /** True when the answer was "still going" (Hollis's reply line depends on it). */
  readonly stillGoing: boolean;
  /** Set when the person says they are done before the time is up. */
  readonly endedEarly: boolean;
}

export type SitPhase = 'sitting' | 'check-in' | 'resting' | 'done';

export function startSit(minutes: SitMinutes, now: number): Sitting {
  return {
    minutes,
    startedAt: now,
    pausedAt: null,
    pausedMs: 0,
    checkedIn: false,
    stillGoing: false,
    endedEarly: false,
  };
}

export function totalMs(s: Sitting): number {
  return s.minutes * MINUTE_MS;
}

/** Ms sat so far, clamped to [0, total]. Time on a break never counts (SPEC-033/P2). */
export function elapsedMs(s: Sitting, now: number): number {
  const until = s.pausedAt ?? now;
  const sat = until - s.startedAt - s.pausedMs;
  return Math.min(totalMs(s), Math.max(0, sat));
}

/** Share of the sit done, in [0, 1] (SPEC-033/P1). */
export function progress(s: Sitting, now: number): number {
  return elapsedMs(s, now) / totalMs(s);
}

export function phaseAt(s: Sitting, now: number): SitPhase {
  if (s.endedEarly) return 'done';
  if (s.pausedAt !== null) return 'resting';
  const p = progress(s, now);
  if (p >= 1) return 'done';
  if (p >= CHECK_IN_AT && !s.checkedIn) return 'check-in';
  return 'sitting';
}

export function keepGoing(s: Sitting): Sitting {
  return { ...s, checkedIn: true, stillGoing: true };
}

export function takeBreak(s: Sitting, now: number): Sitting {
  if (s.pausedAt !== null) return s;
  return { ...s, pausedAt: now, checkedIn: s.checkedIn || progress(s, now) >= CHECK_IN_AT };
}

export function backToIt(s: Sitting, now: number): Sitting {
  if (s.pausedAt === null) return s;
  return { ...s, pausedMs: s.pausedMs + Math.max(0, now - s.pausedAt), pausedAt: null };
}

export function endEarly(s: Sitting, now: number): Sitting {
  // A break in progress is closed so the record stays consistent.
  return { ...backToIt(s, now), endedEarly: true };
}

/** How the ring is named for screen readers: words, never minutes left (SG-RITUAL-204). */
export type RingStage = 'begun' | 'early' | 'half' | 'late' | 'nearly';

export function ringStage(p: number): RingStage {
  if (p < 0.1) return 'begun';
  if (p < 0.4) return 'early';
  if (p < 0.6) return 'half';
  if (p < 0.9) return 'late';
  return 'nearly';
}
