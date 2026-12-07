/**
 * Pool arithmetic for the per-install limiter (06 §5.3; SPEC-006; owner W5). Pure, integer micro-dollars
 * and integer milliseconds, so balances never drift.
 */
import type { Capabilities } from '@slowglass/contracts';
import { DAY_MS, type PoolLimits } from '../../../config/limits';

/** A pool's balance and the instant it was last refilled up to. The balance may be negative (debt). */
export interface Pool {
  readonly tokens: number;
  readonly ts: number;
}

/**
 * Continuous refill up to the cap. `ts` advances only by the time that bought whole micro-dollars, so a
 * pool that is read often refills exactly as fast as one that is read once.
 * @complexity time O(1) space O(1)
 */
export function refill(p: Pool, lim: PoolLimits, nowMs: number): Pool {
  const elapsed = nowMs - p.ts;
  if (elapsed <= 0 || lim.ratePerDayMicros <= 0) return p;
  const gained = Math.floor((elapsed * lim.ratePerDayMicros) / DAY_MS);
  if (gained <= 0) return p;
  const tokens = Math.min(lim.capMicros, p.tokens + gained);
  if (tokens >= lim.capMicros) return { tokens, ts: nowMs };
  return { tokens, ts: p.ts + Math.floor((gained * DAY_MS) / lim.ratePerDayMicros) };
}

/**
 * How long until a pool that is at or below zero is back above it: the retry time of a soft landing.
 * At least one second, so a device never spins on it.
 * @complexity time O(1) space O(1)
 */
export function retryAfterMs(tokens: number, lim: PoolLimits): number {
  if (lim.ratePerDayMicros <= 0) return DAY_MS;
  const needed = Math.max(1, 1 - tokens);
  return Math.max(1_000, Math.ceil((needed * DAY_MS) / lim.ratePerDayMicros));
}

export interface StepShape {
  /** Capabilities of the model that serves the step first (its price, if it has one). */
  readonly caps: Pick<Capabilities, 'price' | 'tokenizer'> | undefined;
  readonly inputChars: number;
  readonly maxOutputTokens: number;
}

const charsToTokens = (chars: number, caps: StepShape['caps']): number =>
  Math.ceil(chars / (caps?.tokenizer.charsPerToken ?? 4));

/**
 * The most a step should cost: its input at the input price plus a full `maxOut` reply. A price is
 * dollars per million tokens, which is micro-dollars per token. Unpriced models estimate 0; the pool's
 * floor (`minStepMicros`) then applies.
 * @complexity time O(1) space O(1)
 */
export function estimateStepMicros(x: StepShape): number {
  const price = x.caps?.price;
  if (price === undefined) return 0;
  const input = charsToTokens(x.inputChars, x.caps) * price.inPerMTok;
  return Math.ceil(input + x.maxOutputTokens * price.outPerMTok);
}

/**
 * The cost of a step that ended without a usage report (the client left, the upstream dropped): its input
 * and the text it had already produced, at list price. Used so that leaving early is never free.
 * @complexity time O(1) space O(1)
 */
export function estimateEmittedMicros(
  x: Pick<StepShape, 'caps' | 'inputChars'> & { readonly emittedChars: number },
): number {
  const price = x.caps?.price;
  if (price === undefined) return 0;
  const input = charsToTokens(x.inputChars, x.caps) * price.inPerMTok;
  return Math.ceil(input + charsToTokens(x.emittedChars, x.caps) * price.outPerMTok);
}
