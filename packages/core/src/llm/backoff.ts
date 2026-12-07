/**
 * Same-model retry policy (SPEC-004 SG-MODEL-030..033; 06 §5.5; ALGORITHMS H9). Pure: the caller injects
 * the random source and tracks the time already spent sleeping.
 * - Only before the first byte of THIS attempt, only for codes whose policy row says
 *   `once-before-first-byte`, at most `maxRetries` times per chain entry.
 * - 429 (`RateLimited`): retry only when the upstream named a `retry-after` ≤ 1 s; wait that plus jitter.
 * - Otherwise full jitter: `rand(0, min(capMs, baseMs · 2^(attempt+1)))`.
 * - The sleeps of one step never exceed `budgetMs` in total; past that, the next chain entry answers.
 * @complexity time O(1) space O(1)
 */
import { isRetryable } from '../errors/index';
import type { ModelStreamError } from '../ports/index';

export interface RetryLimits {
  readonly maxRetries: number;
  readonly budgetMs: number;
  readonly baseMs: number;
  readonly capMs: number;
  readonly retryAfterMaxMs: number;
}

/** Documented limits (06 §5.5): one retry per entry, 3 s of retry sleeps per step, 800 ms jitter cap. */
export const RETRY_LIMITS: RetryLimits = {
  maxRetries: 1,
  budgetMs: 3000,
  baseMs: 250,
  capMs: 800,
  retryAfterMaxMs: 1000,
};

export interface RetryInput {
  /** Retries already made on this chain entry (0 for the first failure). */
  readonly attempt: number;
  /** Retry sleep already spent in this step, ms. */
  readonly spentMs: number;
  /** Whether this attempt streamed any text (then it never retries: the continuation rule applies). */
  readonly emitted: boolean;
  /** Uniform in [0, 1). */
  readonly random: () => number;
}

/** Milliseconds to wait before retrying the same entry, or null: move to the next chain entry. */
export function retryDelayMs(
  e: ModelStreamError,
  x: RetryInput,
  limits: RetryLimits = RETRY_LIMITS,
): number | null {
  if (x.emitted || e.kind !== 'provider' || !isRetryable(e) || x.attempt >= limits.maxRetries) return null;
  const delay = jitterFor(e, x, limits);
  if (delay === null || x.spentMs + delay > limits.budgetMs) return null;
  return delay;
}

function jitterFor(
  e: Extract<ModelStreamError, { kind: 'provider' }>,
  x: RetryInput,
  limits: RetryLimits,
): number | null {
  const unit = Math.min(Math.max(x.random(), 0), 0.999_999);
  if (e.code === 'RateLimited') {
    const after = e.retryAfterMs;
    if (after === undefined || after > limits.retryAfterMaxMs) return null;
    return after + Math.floor(unit * limits.baseMs);
  }
  const ceiling = Math.min(limits.capMs, limits.baseMs * 2 ** (x.attempt + 1));
  return Math.floor(unit * ceiling);
}
