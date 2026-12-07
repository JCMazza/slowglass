/**
 * Chat-turn state → error copy (SPEC-025 §6.7.8 COPY_BY_STATE). One entry per TurnState; a safety letter
 * overrides everything with CHAT-07 (SG-ERR-032).
 */
import type { TurnState, TurnStateName } from '@slowglass/contracts';
import type { CatalogueId } from './catalogue-ids';
import { assertNever } from './taxonomy';

/** Context for state copy: whether the turn holds a safety letter and why the lane is paused or held. */
export interface StateCopyContext {
  readonly safetyLetter: boolean;
  /** The chat lane is paused by Cloudflare's daily limit (SRV-01b until 00:00 UTC). */
  readonly pausedByDailyLimit: boolean;
  /** letters-mode is caused by missing consent (CNS-01) rather than the L3 breaker (SRV-04). */
  readonly lettersModeFromConsent: boolean;
  readonly probation: boolean;
}

type StateCopy = {
  readonly [S in TurnStateName]: (
    t: Extract<TurnState, { s: S }>,
    c: StateCopyContext,
  ) => CatalogueId | 'NONE';
};

/** Status labels (§6.7.6) cover queued/sending/streaming/complete, so those states show no error copy. */
export const COPY_BY_STATE: StateCopy = {
  queued: () => 'NONE',
  sending: () => 'NONE',
  streaming: () => 'NONE',
  complete: () => 'NONE',
  cancelled: () => 'NONE',
  'waiting-for-network': (t, c) => {
    switch (t.why) {
      case 'offline':
        return 'NET-01';
      case 'portal':
        return 'NET-02';
      case 'relay-unreachable':
        return c.pausedByDailyLimit ? 'SRV-01b' : 'SRV-01';
      case 'service-busy':
        return 'SRV-02';
      default:
        return assertNever(t.why);
    }
  },
  held: (t, c) => {
    switch (t.why) {
      case 'dozing':
        return 'SRV-03';
      case 'letters-mode':
        return c.lettersModeFromConsent ? 'CNS-01' : 'SRV-04';
      case 'update-required':
        return 'SRV-05';
      case 'consent-needed':
        return 'CNS-02';
      case 'quota':
        return c.probation ? 'LIM-03' : 'LIM-01';
      default:
        return assertNever(t.why);
    }
  },
  continuing: () => 'CHAT-02',
  partial: (t) => (t.why === 'offline' ? 'CHAT-02' : 'CHAT-03'),
  failed: () => 'CHAT-05',
};

/**
 * Copy for a turn state. A waiting or held turn that holds a `priority: 'safety'` letter always shows
 * CHAT-07 (the crisis line with it), overriding everything else (SG-ERR-032).
 * @complexity time O(1) space O(1)
 */
export function copyForTurnState(t: TurnState, c: StateCopyContext): CatalogueId | 'NONE' {
  if (c.safetyLetter && (t.s === 'waiting-for-network' || t.s === 'held')) return 'CHAT-07';
  switch (t.s) {
    case 'queued':
      return COPY_BY_STATE.queued(t, c);
    case 'sending':
      return COPY_BY_STATE.sending(t, c);
    case 'streaming':
      return COPY_BY_STATE.streaming(t, c);
    case 'complete':
      return COPY_BY_STATE.complete(t, c);
    case 'cancelled':
      return COPY_BY_STATE.cancelled(t, c);
    case 'waiting-for-network':
      return COPY_BY_STATE['waiting-for-network'](t, c);
    case 'held':
      return COPY_BY_STATE.held(t, c);
    case 'continuing':
      return COPY_BY_STATE.continuing(t, c);
    case 'partial':
      return COPY_BY_STATE.partial(t, c);
    case 'failed':
      return COPY_BY_STATE.failed(t, c);
    default:
      return assertNever(t);
  }
}
