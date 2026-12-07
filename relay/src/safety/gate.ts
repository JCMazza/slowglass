/**
 * Merges the parallel L2 verdict into the turn's SSE stream (SPEC-008 SG-SAFE-015/016). The verdict is
 * polled before every frame after `meta` (so a fast answer reaches the device mid-reply) and awaited before
 * the terminal frame (bounded by the classifier's own timeout), so a positive verdict is never lost because
 * the reply was short. At most one L2 `safety` frame per step.
 */
import type { SseFrame } from '@slowglass/contracts';
import type { L2Outcome } from './l2';

export interface SafetyGate {
  /** Frames to send now (non-blocking). */
  poll(): readonly SseFrame[];
  /** Waits for the verdict (≤ the classifier timeout), then returns any frames still due. */
  settle(): Promise<readonly SseFrame[]>;
}

/** The `safety` frame for a verdict; `none` and skipped verdicts send nothing. @complexity O(1) */
export function l2Frame(o: L2Outcome): readonly SseFrame[] {
  if (o.kind !== 'label' || o.level === 'none') return [];
  return [{ type: 'safety', level: o.level, source: 'relay-l2', showCrisisCard: o.level === 'crisis' }];
}

/** `pending` is null when L2 does not run for this step (L0 already flagged it, or a later step). */
export function createSafetyGate(pending: Promise<L2Outcome> | null): SafetyGate {
  const state: { outcome: L2Outcome | null; sent: boolean } = { outcome: null, sent: false };
  const ready = pending?.then((o) => {
    state.outcome = o;
  });
  const due = (): readonly SseFrame[] => {
    if (state.sent || state.outcome === null) return [];
    state.sent = true;
    return l2Frame(state.outcome);
  };
  return {
    poll: due,
    async settle() {
      await ready;
      return due();
    },
  };
}
