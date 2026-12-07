/**
 * Anthropic SDK errors → taxonomy, mapped once from typed SDK classes (STANDARDS §4.3), never by message.
 * The monthly spend cap (429 with error_code `enforced_spend_limit_reached`) → QuotaExhausted, which the
 * relay turns into the L3 breaker level (06 §5.4). Mid-stream SSE `error` events arrive as APIError.
 */
import Anthropic from '@anthropic-ai/sdk';
import * as z from 'zod';
import type { ProviderCode } from '@slowglass/core';

export interface MappedError {
  readonly code: ProviderCode | 'cancelled';
  readonly retryAfterMs?: number;
}

const retryAfter = (e: InstanceType<typeof Anthropic.APIError>): number | undefined => {
  const v = e.headers?.get('retry-after');
  if (v === null || v === undefined) return undefined;
  const s = Number(v);
  return Number.isFinite(s) ? Math.max(0, Math.round(s * 1000)) : undefined;
};

function withRetry(code: ProviderCode, e: InstanceType<typeof Anthropic.APIError>): MappedError {
  const ms = retryAfter(e);
  return ms === undefined ? { code } : { code, retryAfterMs: ms };
}

/** Mid-stream `error.type` values from the SSE stream (recorded-bytes path). */
export function mapStreamErrorType(type: string): ProviderCode {
  switch (type) {
    case 'overloaded_error':
      return 'Overloaded';
    case 'rate_limit_error':
      return 'RateLimited';
    case 'timeout_error':
      return 'Timeout';
    case 'billing_error':
      return 'QuotaExhausted';
    case 'invalid_request_error':
      return 'InvalidRequest';
    default:
      return 'Unavailable';
  }
}

/** Statuses the SDK has typed classes for. @complexity time O(1) */
function apiError(e: unknown): MappedError | null {
  if (e instanceof Anthropic.RateLimitError)
    return e.errorCode === 'enforced_spend_limit_reached'
      ? { code: 'QuotaExhausted' }
      : withRetry('RateLimited', e);
  if (e instanceof Anthropic.OverloadedError) return withRetry('Overloaded', e);
  if (e instanceof Anthropic.GatewayTimeoutError) return { code: 'Timeout' };
  if (e instanceof Anthropic.InternalServerError) return withRetry('Unavailable', e);
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return { code: 'Auth' };
  return null;
}

const OtherApiError = z.object({ status: z.number().optional(), type: z.string().nullish() });

/**
 * Other statuses and stream `error` events. A stream error arrives after the HTTP 200, so its status is 200
 * or unset and its `type` names the upstream error (overloaded_error, rate_limit_error, ...). 402
 * (billing_error: the account is out of credit) behaves like the spend cap; 400/404/413/422 → InvalidRequest.
 */
function otherApiError(status: unknown, type: unknown): MappedError {
  const r = OtherApiError.safeParse({ status, type });
  if (!r.success) return { code: 'AdapterBug' };
  const s = r.data.status;
  if (s === undefined || s < 400) return { code: mapStreamErrorType(r.data.type ?? '') };
  return s === 402 ? { code: 'QuotaExhausted' } : { code: 'InvalidRequest' };
}

/** @complexity time O(1) */
export function mapAnthropicError(e: unknown): MappedError {
  if (e instanceof Anthropic.APIUserAbortError) return { code: 'cancelled' };
  if (e instanceof Anthropic.APIConnectionTimeoutError) return { code: 'Timeout' };
  if (e instanceof Anthropic.APIConnectionError) return { code: 'Unavailable' };
  if (!(e instanceof Anthropic.APIError)) return { code: 'AdapterBug' };
  return apiError(e) ?? otherApiError(e.status, e.type);
}
