/**
 * Per-(provider, model) circuit breaker (SPEC-004 SG-MODEL-034..037; ALGORITHMS H9). Kept per isolate on
 * the relay: a fixed ring of the last `failures` failure timestamps, so the window check is
 * `now − oldest ≤ windowMs` in O(1). Open → after `coolMs` it is half-open and admits EXACTLY one probe;
 * the probe's success closes it, its failure reopens it, and a cancelled probe frees the slot without a
 * state change (a cancellation is never a provider failure, SPEC-004/P1).
 * @complexity record O(1), allow O(1); space O(N) per breaker, N = `failures` (5)
 */

export interface BreakerLimits {
  /** Breaker-relevant failures inside `windowMs` that open the breaker. */
  readonly failures: number;
  readonly windowMs: number;
  /** Time an open breaker skips its entry before it admits one probe. */
  readonly coolMs: number;
}

/** Documented limits (06 §4.5, ALGORITHMS H9): 5 failures in 30 s open it; one probe after 20 s. */
export const BREAKER_LIMITS: BreakerLimits = { failures: 5, windowMs: 30_000, coolMs: 20_000 };

export type BreakerState = 'closed' | 'open' | 'half-open';

export class SlidingBreaker {
  readonly #ts: Float64Array;
  readonly #limits: BreakerLimits;
  #i = 0;
  #filled = 0;
  #openedAt = -1;
  #probeInFlight = false;

  constructor(limits: BreakerLimits = BREAKER_LIMITS) {
    this.#limits = limits;
    this.#ts = new Float64Array(Math.max(1, limits.failures));
  }

  state(now: number): BreakerState {
    if (this.#openedAt < 0) return 'closed';
    return now - this.#openedAt < this.#limits.coolMs ? 'open' : 'half-open';
  }

  /** Whether a call may start now. In half-open this claims the single probe slot. */
  allow(now: number): boolean {
    if (this.#openedAt < 0) return true;
    if (this.#probeInFlight || now - this.#openedAt < this.#limits.coolMs) return false;
    this.#probeInFlight = true;
    return true;
  }

  /** A breaker-relevant failure (policy `breaker: true`). A failed probe reopens the breaker. */
  recordFailure(now: number): void {
    if (this.#openedAt >= 0) {
      this.#openedAt = now;
      this.#probeInFlight = false;
      return;
    }
    this.#ts[this.#i] = now;
    this.#i = (this.#i + 1) % this.#ts.length;
    if (this.#filled < this.#ts.length) this.#filled += 1;
    const oldest = this.#ts[this.#i] ?? now; // after the write, #i points at the oldest stamp
    if (this.#filled === this.#ts.length && now - oldest <= this.#limits.windowMs) this.#openedAt = now;
  }

  recordSuccess(): void {
    this.#openedAt = -1;
    this.#filled = 0;
    this.#probeInFlight = false;
  }

  /** A call ended without a verdict on the upstream (cancelled, client gone): frees a held probe slot. */
  abandon(): void {
    this.#probeInFlight = false;
  }
}

/**
 * The isolate's breakers, keyed by model key (one model key names one provider model). Lazily created;
 * bounded by the allowlist size (≤ 16 entries), checked by `maxKeys`.
 * @complexity get O(1) amortized; space O(K · N)
 */
export class BreakerBook {
  readonly #byKey = new Map<string, SlidingBreaker>();
  readonly #limits: BreakerLimits;
  readonly #maxKeys: number;

  constructor(limits: BreakerLimits = BREAKER_LIMITS, maxKeys = 64) {
    this.#limits = limits;
    this.#maxKeys = maxKeys;
  }

  get(key: string): SlidingBreaker {
    const hit = this.#byKey.get(key);
    if (hit !== undefined) return hit;
    const b = new SlidingBreaker(this.#limits);
    if (this.#byKey.size >= this.#maxKeys) {
      const first = this.#byKey.keys().next();
      if (first.done !== true) this.#byKey.delete(first.value);
    }
    this.#byKey.set(key, b);
    return b;
  }
}

/**
 * The next chain index at or after `from` whose breaker admits a call. When nothing in the step has been
 * tried yet and every remaining breaker refuses, it returns `from`: breakers reorder availability, they
 * never leave a turn with no model at all (SPEC-004/P4). `allow` is called in order and stops at the
 * first admitted entry, so at most one half-open probe is claimed and it is used at once.
 * @complexity time O(k) for k ≤ 5 entries
 */
export function nextAdmitted(
  n: number,
  at: { readonly from: number; readonly triedAny: boolean },
  allow: (i: number) => boolean,
): number | null {
  for (let i = at.from; i < n; i++) if (allow(i)) return i;
  return !at.triedAny && at.from < n ? at.from : null;
}
