/**
 * ModelEvent helpers shared by relay adapters: typed error events, usage costing and the abort bridge.
 */
import { UsdMicros, type Capabilities, type ProviderId, type ModelKey } from '@slowglass/contracts';
import * as z from 'zod';
import {
  parseJsonAt,
  type AbortSignalLike,
  type ModelEvent,
  type ProviderCode,
  type ProviderError,
} from '@slowglass/core';

export interface ErrorScope {
  readonly providerId: ProviderId;
  readonly modelKey: ModelKey;
}

export function providerError(
  scope: ErrorScope,
  code: ProviderCode,
  opts: { readonly afterFirstToken: boolean; readonly retryAfterMs?: number },
): ModelEvent {
  const error: ProviderError =
    opts.retryAfterMs === undefined
      ? { kind: 'provider', code, ...scope, afterFirstToken: opts.afterFirstToken }
      : {
          kind: 'provider',
          code,
          ...scope,
          afterFirstToken: opts.afterFirstToken,
          retryAfterMs: opts.retryAfterMs,
        };
  return { type: 'error', error, afterFirstToken: opts.afterFirstToken };
}

export const cancelledEvent = (afterFirstToken: boolean): ModelEvent => ({
  type: 'error',
  afterFirstToken,
  error: { kind: 'cancelled', reason: 'user' },
});

export interface TokenUsage {
  readonly input: number;
  readonly output: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
}

/**
 * Cost in integer micro-dollars from the capability descriptor's price (per million tokens).
 * Self-hosted and fixture models have no price and cost 0.
 * @complexity time O(1)
 */
export function usageEvent(u: TokenUsage, caps: Capabilities): ModelEvent {
  const p = caps.price;
  const usd =
    p === undefined
      ? 0
      : (u.input * p.inPerMTok +
          u.output * p.outPerMTok +
          u.cacheRead * p.cacheReadPerMTok +
          u.cacheWrite * p.cacheWrite5mPerMTok) /
        1_000_000;
  return { type: 'usage', ...u, costMicros: UsdMicros.parse(Math.ceil(usd * 1_000_000)) };
}

/** Bridges the port's runtime-neutral signal to a real AbortSignal for fetch. */
export function toAbortSignal(signal: AbortSignalLike): AbortSignal {
  const ac = new AbortController();
  if (signal.aborted) ac.abort();
  else
    signal.addEventListener(
      'abort',
      () => {
        ac.abort();
      },
      { once: true },
    );
  return ac.signal;
}

/** Parses a Retry-After header (seconds or HTTP date) into ms; undefined when absent or unparseable. */
export function retryAfterMs(headers: Headers | undefined, nowMs: number): number | undefined {
  const v = headers?.get('retry-after');
  if (v === null || v === undefined) return undefined;
  const secs = Number(v);
  if (Number.isFinite(secs)) return Math.max(0, Math.round(secs * 1000));
  const at = Date.parse(v);
  return Number.isNaN(at) ? undefined : Math.max(0, at - nowMs);
}

/**
 * Tool-call arguments: fragments are joined and parsed once when the call ends (O(A), 06 §4.3).
 * Malformed model JSON becomes null; the ToolLoop then rejects it with zod.
 */
export function parseArgs(joined: string): unknown {
  if (joined.trim() === '') return {};
  const r = parseJsonAt(z.unknown(), joined, 'tool-args');
  return r.ok ? r.value : null;
}
