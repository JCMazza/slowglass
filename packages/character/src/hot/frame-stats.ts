/**
 * Frame-pacing and evaluation-cost counters for the rig spike and, later, the Rig Lab (SPEC-021 A1 and
 * BENCH-RIG-FRAME). Worklets over one preallocated array: O(1) per frame, no allocation; the p95 comes from a
 * fixed histogram (O(buckets)), so nothing is sorted on the UI thread.
 */
import { IN } from './evaluate-frame';

/** Slots; the cost histogram follows `hist`. */
export const STAT = {
  frames: 0,
  elapsed: 1,
  jank: 2,
  worst: 3,
  updates: 4,
  evalSum: 5,
  evalMax: 6,
  hist: 7,
} as const;
export const COST_BUCKET_MS = 0.02;
export const COST_BUCKETS = 100;
export const STATS_LENGTH = STAT.hist + COST_BUCKETS;
/** A frame longer than ~1.5 vsyncs at 60 Hz counts as janky. */
export const JANK_MS = 1000 / 60 + 8;

export interface FrameSample {
  dt: number;
  cost: number;
  updated: boolean;
}

export function createStats(): number[] {
  'worklet';
  return new Array<number>(STATS_LENGTH).fill(0);
}

/** Adds one frame to the counters. O(1). */
export function recordFrame(stats: number[], sample: FrameSample): void {
  'worklet';
  stats[STAT.frames]! += 1;
  stats[STAT.elapsed]! += sample.dt;
  if (sample.dt > JANK_MS) stats[STAT.jank]! += 1;
  stats[STAT.worst] = Math.max(stats[STAT.worst]!, sample.dt);
  if (!sample.updated) return;
  stats[STAT.updates]! += 1;
  stats[STAT.evalSum]! += sample.cost;
  stats[STAT.evalMax] = Math.max(stats[STAT.evalMax]!, sample.cost);
  stats[STAT.hist + Math.min(COST_BUCKETS - 1, Math.floor(Math.max(0, sample.cost) / COST_BUCKET_MS))]! += 1;
}

/** Upper bound of the bucket holding the 95th-percentile evaluation cost (ms). O(buckets). */
export function costP95(stats: readonly number[]): number {
  'worklet';
  const target = 0.95 * stats[STAT.updates]!;
  let seen = 0;
  for (let i = 0; i < COST_BUCKETS; i++) {
    seen += stats[STAT.hist + i]!;
    if (seen >= target) return (i + 1) * COST_BUCKET_MS;
  }
  return COST_BUCKETS * COST_BUCKET_MS;
}

/** One line per window; built once per report, not per frame. */
export function summariseStats(stats: readonly number[], label: string): string {
  'worklet';
  const elapsed = Math.max(1, stats[STAT.elapsed]!);
  const updates = Math.max(1, stats[STAT.updates]!);
  const fps = (stats[STAT.frames]! * 1000) / elapsed;
  const ups = (stats[STAT.updates]! * 1000) / elapsed;
  return (
    `${label}: ${fps.toFixed(1)} fps · ${ups.toFixed(1)} poses/s · janky ${String(stats[STAT.jank])}` +
    ` · worst ${stats[STAT.worst]!.toFixed(1)} ms · eval mean ${(stats[STAT.evalSum]! / updates).toFixed(3)} ms` +
    ` · p95 ≤ ${costP95(stats).toFixed(2)} ms · max ${stats[STAT.evalMax]!.toFixed(2)} ms`
  );
}

/** Sweeps every input (SPEC-021 A1 "all inputs are swept") into `out` without allocating. */
export function sweepInputs(out: number[], tMs: number, reduceMotion: number): void {
  'worklet';
  const t = tMs / 1000;
  out[IN.gazeX] = Math.sin(t * 1.3);
  out[IN.gazeY] = Math.sin(t * 0.9) * 0.6;
  out[IN.neck] = 0.5 + 0.5 * Math.sin(t * 0.5);
  out[IN.blink] = Math.sin(t * 2.1) > 0.98 ? 1 : 0;
  out[IN.reduceMotion] = reduceMotion;
}
