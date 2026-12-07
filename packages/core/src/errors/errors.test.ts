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
import { CATALOGUE_IDS, ERROR_COPY_KEYS } from './catalogue-ids';
import type { CopyContext } from './catalogue';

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

const COPY: ReadonlySet<string> = new Set([...CATALOGUE_IDS, 'SILENT']);

const ctxArb: fc.Arbitrary<CopyContext> = fc.record(
  {
    reach: fc.constantFrom(
      'offline' as const,
      'portal' as const,
      'portal-suspect' as const,
      'online' as const,
      'relay-unreachable' as const,
      'unknown' as const,
    ),
    afterFirstFrame: fc.boolean(),
    edgeReached: fc.boolean(),
    chainExhausted: fc.boolean(),
    boundary: fc.constantFrom(...BOUNDARIES),
    capability: fc.constantFrom(
      'notifications' as const,
      'calendar' as const,
      'camera' as const,
      'photos' as const,
      'other' as const,
    ),
    breaker: fc.constantFrom('L2' as const, 'L3' as const),
    surface: fc.constantFrom('pane' as const, 'bench' as const, 'sheet' as const, 'boot' as const),
    errand: fc.boolean(),
    probation: fc.boolean(),
  },
  { requiredKeys: ['reach', 'afterFirstFrame', 'edgeReached', 'chainExhausted', 'surface'] },
);

const TRANSIENT = new Set(['RateLimited', 'Overloaded', 'Timeout', 'Unavailable', 'Auth', 'StreamDropped']);

describe('error taxonomy and policy', () => {
  test.prop([appErrorArb, ctxArb])(
    'SG-CORE-007 SPEC-001/P3 every error maps to a catalogue entry or to silence, never to a raw message',
    (e, ctx) => {
      expect(COPY.has(userMessageKey(e, ctx))).toBe(true);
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

  test.prop([providerArb, ctxArb])(
    'SG-CORE-008 after the first token a transient provider error is silent while a fallback remains, then "continuing" (never restarting)',
    (e, ctx) => {
      if (!e.afterFirstToken || !TRANSIENT.has(e.code)) return;
      const allowed = ctx.chainExhausted ? ['CHAT-02', 'CHAT-03'] : ['SILENT', 'CHAT-02'];
      expect(allowed).toContain(userMessageKey(e, ctx));
    },
  );

  test.prop([fc.constantFrom(...CANCEL_REASONS), ctxArb])(
    'SG-CORE-006 cancellation never retries, falls back, trips a breaker or shows copy',
    (reason, ctx) => {
      const e: AppError = { kind: 'cancelled', reason };
      expect([isRetryable(e), isFallbackable(e), tripsBreaker(e)]).toEqual([false, false, false]);
      expect(userMessageKey(e, ctx)).toBe('SILENT');
    },
  );

  test('StreamDropped keeps the partial and falls back with a signed continuation', () => {
    expect(PROVIDER_POLICY.StreamDropped).toEqual({ retrySameModel: 'never', fallback: true, breaker: true });
  });

  test('InvalidRequest is our bug: never retried, never falls back', () => {
    expect(PROVIDER_POLICY.InvalidRequest).toMatchObject({ retrySameModel: 'never', fallback: false });
  });

  test('SG-RELAY-035 relay restart signals are never retried as is, never fall back and never trip a breaker', () => {
    for (const code of ['DuplicateTurn', 'LeaseExpired'] as const) {
      expect(PROVIDER_POLICY[code]).toEqual({ retrySameModel: 'never', fallback: false, breaker: false });
      const e: AppError = {
        kind: 'provider',
        code,
        providerId: ProviderId.parse('relay'),
        modelKey: ModelKey.parse('relay'),
        afterFirstToken: false,
      };
      expect([isRetryable(e), isFallbackable(e), tripsBreaker(e)]).toEqual([false, false, false]);
    }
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
    for (const k of ERROR_COPY_KEYS)
      expect(k).toMatch(/^errors\.[A-Z]+-\d{2}b?\.(title|body|fallback|flavour)$/);
  });

  test('SG-CORE-009 Defect is thrown by invariant and assertNever, never returned', () => {
    expect(() => {
      invariant(false, 'broken');
    }).toThrow(Defect);
    expect(() => assertNever('x' as never)).toThrow(/Unhandled variant/);
  });
});
