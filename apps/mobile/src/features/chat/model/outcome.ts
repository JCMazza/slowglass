/**
 * Where a turn goes when the model stream ends in an error (SPEC-025 §6.2.1 subset). Network-class trouble
 * keeps the letter waiting in the outbox ("In the post"); consent trouble holds it; anything else is a
 * non-retryable `failed` (CHAT-05, with a support reference). Pure. @complexity time O(1)
 */
import type { HoldWhy, WaitWhy } from '@slowglass/contracts';
import { assertNever, type ModelStreamError, type ProviderError } from '@slowglass/core';

export type TurnEnd =
  | { readonly to: 'waiting'; readonly why: WaitWhy }
  | { readonly to: 'held'; readonly why: HoldWhy }
  | { readonly to: 'failed' }
  | { readonly to: 'cancelled' };

function provider(e: ProviderError): TurnEnd {
  switch (e.code) {
    // DuplicateTurn and LeaseExpired are restart signals (SPEC-005 SG-RELAY-033): the relay adapter already
    // restarted once with a fresh turn id, so if one still surfaces, keep the letter in the post and retry later.
    case 'RateLimited':
    case 'Overloaded':
    case 'Timeout':
    case 'DuplicateTurn':
    case 'LeaseExpired':
      return { to: 'waiting', why: 'service-busy' };
    case 'Unavailable':
    case 'Auth':
    case 'StreamDropped':
      return { to: 'waiting', why: 'relay-unreachable' };
    case 'QuotaExhausted':
      return { to: 'held', why: 'quota' };
    case 'ContextOverflow':
    case 'CapabilityMissing':
    case 'DeviceModelUnavailable':
    case 'NotForeground':
    case 'ContentFiltered':
    case 'OutputInvalid':
    case 'InvalidRequest':
    case 'AdapterBug':
      return { to: 'failed' };
    default:
      return assertNever(e.code);
  }
}

export function endFor(e: ModelStreamError): TurnEnd {
  switch (e.kind) {
    case 'provider':
      return provider(e);
    case 'consent':
      return { to: 'held', why: 'consent-needed' };
    // The relay's soft landing (SPEC-006 SG-LIMIT-007): the allowance is spent, so the letter waits on the
    // phone, held like a quota hold, and goes when Hollis can write again. Never failed, never lost.
    case 'domain':
      return { to: 'held', why: 'quota' };
    case 'cancelled':
      return { to: 'cancelled' };
    default:
      return assertNever(e);
  }
}
