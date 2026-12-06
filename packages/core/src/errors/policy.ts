/**
 * Retry, fallback, breaker and user copy are each decided in exactly one place (STANDARDS §4.3).
 * `satisfies Record<…>` makes a missing code a compile error.
 */
import type { AppError, ProviderCode } from './taxonomy';
import { assertNever } from './taxonomy';
import type { ErrorCopyKey } from './copy-keys';

export type ProviderPolicy = Readonly<{
  retrySameModel: 'never' | 'once-before-first-byte';
  fallback: boolean;
  breaker: boolean;
}>;

export const PROVIDER_POLICY = {
  RateLimited: { retrySameModel: 'once-before-first-byte', fallback: true, breaker: true },
  Overloaded: { retrySameModel: 'once-before-first-byte', fallback: true, breaker: true },
  Unavailable: { retrySameModel: 'once-before-first-byte', fallback: true, breaker: true },
  Timeout: { retrySameModel: 'once-before-first-byte', fallback: true, breaker: true },
  QuotaExhausted: { retrySameModel: 'never', fallback: true, breaker: false }, // e.g. Apple PCC daily quota
  ContextOverflow: { retrySameModel: 'never', fallback: true, breaker: false },
  CapabilityMissing: { retrySameModel: 'never', fallback: true, breaker: false },
  DeviceModelUnavailable: { retrySameModel: 'never', fallback: true, breaker: false },
  NotForeground: { retrySameModel: 'never', fallback: true, breaker: false }, // Gemini Nano in background
  ContentFiltered: { retrySameModel: 'never', fallback: true, breaker: false }, // on-device guardrails → cloud twin
  OutputInvalid: { retrySameModel: 'once-before-first-byte', fallback: true, breaker: false },
  StreamDropped: { retrySameModel: 'never', fallback: true, breaker: true }, // partial kept; signed continuation follows
  InvalidRequest: { retrySameModel: 'never', fallback: false, breaker: false }, // our bug: alert, never loop
  Auth: { retrySameModel: 'never', fallback: true, breaker: true },
  AdapterBug: { retrySameModel: 'never', fallback: false, breaker: true },
} as const satisfies Record<ProviderCode, ProviderPolicy>;

/**
 * Whether the same operation may be retried. Provider errors retry only before the first byte; cancellation
 * never retries and never counts as a failure.
 * @complexity time O(1) space O(1)
 */
export function isRetryable(e: AppError): boolean {
  switch (e.kind) {
    case 'provider':
      return PROVIDER_POLICY[e.code].retrySameModel !== 'never' && !e.afterFirstToken;
    case 'network':
      return (
        e.code === 'Offline' ||
        e.code === 'Timeout' ||
        (e.code === 'HttpStatus' && (e.status === 429 || (e.status ?? 0) >= 500))
      );
    case 'storage':
      return e.code === 'Busy';
    case 'validation':
    case 'platform':
    case 'consent':
    case 'safety':
    case 'domain':
    case 'cancelled':
      return false;
    default:
      return assertNever(e);
  }
}

/** Whether a fallback to the next chain entry is allowed (cancellation never falls back). */
export function isFallbackable(e: AppError): boolean {
  return e.kind === 'provider' && PROVIDER_POLICY[e.code].fallback;
}

/** Whether the failure counts against the (provider, model) circuit breaker. */
export function tripsBreaker(e: AppError): boolean {
  return e.kind === 'provider' && PROVIDER_POLICY[e.code].breaker;
}

/**
 * i18n key in Hollis's voice. Raw messages never reach the UI. After the first token the shown text is
 * kept and Hollis "finishes his thought" (never "restarting").
 * @complexity time O(1) space O(1)
 */
export function userMessageKey(e: AppError): ErrorCopyKey {
  switch (e.kind) {
    case 'provider':
      return e.afterFirstToken ? 'errors.provider.continuing' : 'errors.provider.letterLater';
    case 'network':
      return e.code === 'Offline' ? 'errors.network.offline' : 'errors.network.flaky';
    case 'storage':
      return `errors.storage.${e.code}`;
    case 'consent':
      return 'errors.consent.needed';
    case 'domain':
      return `errors.domain.${e.code}`;
    case 'validation':
    case 'platform':
    case 'safety':
      return `errors.${e.kind}.generic`;
    case 'cancelled':
      return 'errors.none';
    default:
      return assertNever(e);
  }
}
