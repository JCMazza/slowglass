import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { ROUTE_IDS, type ModelKey, type ProviderId, type RouteName } from '@slowglass/contracts';
import { PROVIDER_CODES, type ProviderCode } from '../errors/index';
import type { ModelStreamError } from '../ports/index';
import {
  BREAKER_LIMITS,
  BreakerBook,
  escalate,
  nextAdmitted,
  NOT_ESCALATED,
  RETRY_LIMITS,
  retryDelayMs,
  servedRoute,
  SlidingBreaker,
  type EscalationCause,
} from './index';

/** Naive reference model: every failure timestamp since the last reset, scanned in full. */
class NaiveBreaker {
  fails: number[] = [];
  openedAt: number | null = null;
  probe = false;
  allow(now: number): boolean {
    if (this.openedAt === null) return true;
    if (this.probe || now - this.openedAt < BREAKER_LIMITS.coolMs) return false;
    this.probe = true;
    return true;
  }
  fail(now: number): void {
    if (this.openedAt !== null) {
      this.openedAt = now;
      this.probe = false;
      return;
    }
    this.fails.push(now);
    const n = BREAKER_LIMITS.failures;
    const recent = this.fails.slice(-n);
    if (recent.length === n && now - (recent[0] ?? now) <= BREAKER_LIMITS.windowMs) this.openedAt = now;
  }
  succeed(): void {
    this.openedAt = null;
    this.fails = [];
    this.probe = false;
  }
  abandon(): void {
    this.probe = false;
  }
  state(now: number): string {
    if (this.openedAt === null) return 'closed';
    return now - this.openedAt < BREAKER_LIMITS.coolMs ? 'open' : 'half-open';
  }
}

type Op = { readonly op: 'allow' | 'fail' | 'succeed' | 'abandon' | 'cancelled'; readonly dt: number };
const opArb: fc.Arbitrary<Op> = fc.record({
  op: fc.constantFrom('allow', 'fail', 'succeed', 'abandon', 'cancelled'),
  dt: fc.oneof(fc.integer({ min: 0, max: 2_000 }), fc.integer({ min: 0, max: 40_000 })),
});

function apply(pair: { real: SlidingBreaker; model: NaiveBreaker }, o: Op, now: number): void {
  const { real, model } = pair;
  switch (o.op) {
    case 'allow':
      expect(real.allow(now)).toBe(model.allow(now));
      return;
    case 'fail':
      real.recordFailure(now);
      model.fail(now);
      return;
    case 'succeed':
      real.recordSuccess();
      model.succeed();
      return;
    case 'abandon':
    case 'cancelled': // a cancelled call only frees a held probe slot (SPEC-004/P1)
      real.abandon();
      model.abandon();
      return;
  }
}

describe('SlidingBreaker (model-based)', () => {
  test.prop([fc.array(opArb, { maxLength: 200 })])(
    'SG-MODEL-034 SG-MODEL-035 SPEC-004/P1 the ring breaker matches the naive list model',
    (ops) => {
      const real = new SlidingBreaker();
      const model = new NaiveBreaker();
      let now = 1_000;
      for (const o of ops) {
        now += o.dt;
        apply({ real, model }, o, now);
        expect(real.state(now)).toBe(model.state(now));
      }
    },
  );

  test.prop([fc.integer({ min: 2, max: 20 })])(
    'SG-MODEL-036 a half-open breaker admits exactly one probe until it is resolved',
    (callers) => {
      const b = new SlidingBreaker();
      for (let i = 0; i < BREAKER_LIMITS.failures; i++) b.recordFailure(1_000 + i);
      expect(b.state(1_010)).toBe('open');
      expect(b.allow(1_010)).toBe(false);
      const later = 1_010 + BREAKER_LIMITS.coolMs;
      const admitted = Array.from({ length: callers }, () => b.allow(later)).filter(Boolean);
      expect(admitted).toHaveLength(1);
      b.abandon();
      expect(b.allow(later)).toBe(true);
      b.recordSuccess();
      expect(b.state(later)).toBe('closed');
    },
  );

  test('SG-MODEL-034 five failures spread over more than 30 s never open it', () => {
    const b = new SlidingBreaker();
    for (let i = 0; i < 10; i++) b.recordFailure(i * 8_000);
    expect(b.state(80_000)).toBe('closed');
  });

  test('SG-MODEL-034 the book keeps one breaker per model key, bounded', () => {
    const book = new BreakerBook(BREAKER_LIMITS, 2);
    expect(book.get('a')).toBe(book.get('a'));
    book.get('b');
    book.get('c');
    expect(book.get('c')).toBe(book.get('c'));
  });

  test.prop([fc.integer({ min: 1, max: 5 }), fc.array(fc.boolean(), { minLength: 5, maxLength: 5 })])(
    'SG-MODEL-037 SPEC-004/P4 breakers never leave a step with no entry to try',
    (n, allowed) => {
      const first = nextAdmitted(n, { from: 0, triedAny: false }, (i) => allowed[i] ?? false);
      expect(first).not.toBeNull();
      const expected = allowed.slice(0, n).indexOf(true);
      expect(first).toBe(expected === -1 ? 0 : expected);
    },
  );
});

const providerError = (
  code: ProviderCode,
  over: { retryAfterMs?: number | undefined; after?: boolean } = {},
) =>
  ({
    kind: 'provider',
    code,
    providerId: 'anthropic' as ProviderId,
    modelKey: 'claude-haiku' as ModelKey,
    afterFirstToken: over.after ?? false,
    ...(over.retryAfterMs === undefined ? {} : { retryAfterMs: over.retryAfterMs }),
  }) satisfies ModelStreamError;
const errorArb: fc.Arbitrary<ModelStreamError> = fc.oneof(
  fc
    .record({
      code: fc.constantFrom(...PROVIDER_CODES),
      after: fc.boolean(),
      retryAfterMs: fc.option(fc.integer({ min: 0, max: 5_000 }), { nil: undefined }),
    })
    .map((r) => providerError(r.code, r)),
  fc.constant<ModelStreamError>({ kind: 'cancelled', reason: 'user' }),
  // The soft landing (SPEC-005 SG-RELAY-044): a domain error in the stream union, never retried.
  fc.constant<ModelStreamError>({ kind: 'domain', code: 'AllowanceDeferred' }),
);
const retryArb = fc.record({
  attempt: fc.integer({ min: 0, max: 3 }),
  spentMs: fc.integer({ min: 0, max: 4_000 }),
  emitted: fc.boolean(),
  random: fc.double({ min: 0, max: 1, noNaN: true }).map((v) => () => v),
});

describe('retryDelayMs', () => {
  test.prop([errorArb, retryArb])(
    'SG-MODEL-030 SG-MODEL-033 SPEC-004/P2 delays stay inside the jitter cap and the 3 s step budget',
    (e, x) => {
      const d = retryDelayMs(e, x);
      if (d === null) return;
      expect(d).toBeGreaterThanOrEqual(0);
      expect(x.spentMs + d).toBeLessThanOrEqual(RETRY_LIMITS.budgetMs);
      expect(d).toBeLessThanOrEqual(RETRY_LIMITS.retryAfterMaxMs + RETRY_LIMITS.baseMs);
      expect(x.attempt).toBeLessThan(RETRY_LIMITS.maxRetries);
    },
  );

  test.prop([errorArb, retryArb])(
    'SG-MODEL-031 SPEC-004/P2 nothing retries after the first token, after a cancel or for a non-retryable code',
    (e, x) => {
      const d = retryDelayMs(e, x);
      const retryable =
        e.kind === 'provider' &&
        !e.afterFirstToken &&
        ['RateLimited', 'Overloaded', 'Unavailable', 'Timeout', 'OutputInvalid'].includes(e.code);
      if (x.emitted || !retryable) expect(d).toBeNull();
    },
  );

  test('SG-MODEL-032 a 429 retries only on a retry-after of at most 1 s', () => {
    const x = { attempt: 0, spentMs: 0, emitted: false, random: () => 0.5 };
    expect(retryDelayMs(providerError('RateLimited'), x)).toBeNull();
    expect(retryDelayMs(providerError('RateLimited', { retryAfterMs: 1_500 }), x)).toBeNull();
    expect(retryDelayMs(providerError('RateLimited', { retryAfterMs: 400 }), x)).toBe(400 + 125);
    expect(retryDelayMs(providerError('Overloaded'), x)).toBe(250);
    expect(retryDelayMs(providerError('InvalidRequest'), x)).toBeNull();
  });
});

const causeArb = fc.option(
  fc.constantFrom<EscalationCause>('l0', 'l2', 'refusal', 'output', 'signed', 'session', 'install'),
  { nil: null },
);

describe('escalation', () => {
  test.prop([fc.constantFrom(...ROUTE_IDS), fc.array(causeArb, { maxLength: 12 })])(
    'SG-MODEL-038 SG-MODEL-039 SPEC-004/P6 escalation is monotone: once sensitive, a chat route never drops back',
    (route: RouteName, causes) => {
      let e = NOT_ESCALATED;
      let seen = false;
      for (const c of causes) {
        e = escalate(e, c);
        seen ||= c !== null;
        expect(e.sensitive).toBe(seen);
        const served = servedRoute(route, e);
        if (seen && route.startsWith('chat.')) expect(served).toBe('chat.sensitive');
        if (!seen) expect(served).not.toBe('chat.sensitive');
      }
    },
  );

  test('SG-MODEL-040 a device naming chat.sensitive without relay evidence is served chat.everyday', () => {
    expect(servedRoute('chat.sensitive', NOT_ESCALATED)).toBe('chat.everyday');
    expect(servedRoute('extract.notes', escalate(NOT_ESCALATED, 'l0'))).toBe('extract.notes');
  });
});
