import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { ModelKey, ProviderId } from '@slowglass/contracts';
import {
  assertNever,
  BOUNDARIES,
  CANCEL_REASONS,
  CONSENT_CODES,
  Defect,
  DOMAIN_CODES,
  invariant,
  NETWORK_CODES,
  PLATFORM_CODES,
  PROVIDER_CODES,
  SAFETY_CODES,
  STORAGE_CODES,
  VALIDATION_CODES,
  type AppError,
  type ProviderError,
} from './taxonomy';
import { isFallbackable, isRetryable, PROVIDER_POLICY, tripsBreaker, userMessageKey } from './policy';
import { ERROR_COPY_KEYS } from './copy-keys';

const providerArb: fc.Arbitrary<ProviderError> = fc.record(
  {
    kind: fc.constant('provider' as const),
    code: fc.constantFrom(...PROVIDER_CODES),
    providerId: fc.constant(ProviderId.parse('anthropic')),
    modelKey: fc.constant(ModelKey.parse('claude-haiku')),
    afterFirstToken: fc.boolean(),
    retryAfterMs: fc.nat(),
  },
  { requiredKeys: ['kind', 'code', 'providerId', 'modelKey', 'afterFirstToken'] },
);

const appErrorArb: fc.Arbitrary<AppError> = fc.oneof(
  fc.record({
    kind: fc.constant('validation' as const),
    code: fc.constantFrom(...VALIDATION_CODES),
    boundary: fc.constantFrom(...BOUNDARIES),
    paths: fc.array(fc.string()),
  }),
  fc.record({ kind: fc.constant('storage' as const), code: fc.constantFrom(...STORAGE_CODES) }),
  fc.record(
    {
      kind: fc.constant('network' as const),
      code: fc.constantFrom(...NETWORK_CODES),
      status: fc.integer({ min: 100, max: 599 }),
    },
    { requiredKeys: ['kind', 'code'] },
  ),
  providerArb,
  fc.record({ kind: fc.constant('platform' as const), code: fc.constantFrom(...PLATFORM_CODES) }),
  fc.record({ kind: fc.constant('consent' as const), code: fc.constantFrom(...CONSENT_CODES) }),
  fc.record({ kind: fc.constant('safety' as const), code: fc.constantFrom(...SAFETY_CODES) }),
  fc.record({ kind: fc.constant('domain' as const), code: fc.constantFrom(...DOMAIN_CODES) }),
  fc.record({ kind: fc.constant('cancelled' as const), reason: fc.constantFrom(...CANCEL_REASONS) }),
);

const COPY: ReadonlySet<string> = new Set(ERROR_COPY_KEYS);

describe('error taxonomy and policy', () => {
  test.prop([appErrorArb])(
    'SG-CORE-007 SPEC-001/P3 every error maps to a key in the error-copy catalogue',
    (e) => {
      expect(COPY.has(userMessageKey(e))).toBe(true);
    },
  );

  test.prop([appErrorArb])(
    'SG-CORE-002 SG-CORE-003 SPEC-001/P4 errors are plain serializable values (kind/code survive JSON)',
    (e) => {
      const back: unknown = JSON.parse(JSON.stringify(e));
      expect(back).toMatchObject({ kind: e.kind });
    },
  );

  test.prop([providerArb])(
    'SG-CORE-004 SPEC-001/P2 provider errors after the first token never retry the same model',
    (e) => {
      if (e.afterFirstToken) expect(isRetryable(e)).toBe(false);
    },
  );

  test.prop([providerArb])(
    'SG-CORE-008 after the first token the copy says Hollis is continuing (never restarting)',
    (e) => {
      expect(userMessageKey(e)).toBe(
        e.afterFirstToken ? 'errors.provider.continuing' : 'errors.provider.letterLater',
      );
    },
  );

  test.prop([fc.constantFrom(...CANCEL_REASONS)])(
    'SG-CORE-006 cancellation never retries, falls back, trips a breaker or shows copy',
    (reason) => {
      const e: AppError = { kind: 'cancelled', reason };
      expect([isRetryable(e), isFallbackable(e), tripsBreaker(e)]).toEqual([false, false, false]);
      expect(userMessageKey(e)).toBe('errors.none');
    },
  );

  test('StreamDropped keeps the partial and falls back with a signed continuation', () => {
    expect(PROVIDER_POLICY.StreamDropped).toEqual({ retrySameModel: 'never', fallback: true, breaker: true });
  });

  test('InvalidRequest is our bug: never retried, never falls back', () => {
    expect(PROVIDER_POLICY.InvalidRequest).toMatchObject({ retrySameModel: 'never', fallback: false });
  });

  test('SG-CORE-005 PROVIDER_POLICY covers exactly the provider codes', () => {
    expect(Object.keys(PROVIDER_POLICY).sort()).toEqual([...PROVIDER_CODES].sort());
  });

  test('SG-CORE-010 network retry rules: offline, timeout, 429 and 5xx only', () => {
    expect(isRetryable({ kind: 'network', code: 'HttpStatus', status: 429 })).toBe(true);
    expect(isRetryable({ kind: 'network', code: 'HttpStatus', status: 503 })).toBe(true);
    expect(isRetryable({ kind: 'network', code: 'HttpStatus', status: 400 })).toBe(false);
    expect(isRetryable({ kind: 'network', code: 'Offline' })).toBe(true);
  });

  test('copy keys are unique and contain no raw codes in user-facing positions', () => {
    expect(new Set(ERROR_COPY_KEYS).size).toBe(ERROR_COPY_KEYS.length);
    for (const k of ERROR_COPY_KEYS) expect(k).toMatch(/^errors\.[a-z]+\.[A-Za-z]+$|^errors\.none$/);
  });

  test('SG-CORE-009 Defect is thrown by invariant and assertNever, never returned', () => {
    expect(() => {
      invariant(false, 'broken');
    }).toThrow(Defect);
    expect(() => assertNever('x' as never)).toThrow(/Unhandled variant/);
  });
});
