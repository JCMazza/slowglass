/**
 * `anthropic` model adapter (relay; owner W3, built in M0). Claude via the official @anthropic-ai/sdk with
 * `maxRetries: 0` (one RetryPolicy in the relay, STANDARDS §19 D3). Built and contract-tested only with
 * recorded fixtures and an injected fetch; no paid call is made until the founder says "ready" (the
 * Claude entries in relay/config/models.ts stay `enabled: false`).
 * Boundary file: the one try/catch around the SDK stream lives here.
 * W3-S1: per-call timeout from the step deadline; disconnects before/after the first token map to
 * Unavailable/StreamDropped; cumulative message_delta usage; stream errors carrying status 200.
 * Deferred (W3-S2): server-side `fallbacks: 'default'` for Sonnet 5.5 (beta endpoint), `metadata.user_id`
 * = HMAC(k, iid‖utcDate) once admission passes the install id, the known context-overflow list, and
 * `stop_reason: max_tokens` → one continuation turn (router, 06 §5.5).
 */
import Anthropic from '@anthropic-ai/sdk';
import * as z from 'zod';
import { ProviderId, ProviderKind, type ModelKey } from '@slowglass/contracts';
import {
  ok,
  parseAt,
  type CallContext,
  type ModelEvent,
  type ModelProvider,
  type ModelProviderFactory,
  type ModelRequest,
} from '@slowglass/core';
import {
  cancelledEvent,
  isInvalidModelRequest,
  providerError,
  toAbortSignal,
  type ErrorScope,
} from '../_shared/index';
import type { AdapterDeps } from '../_shared/deps';
import { encodeAnthropic } from './encode';
import { AnthropicDecoder } from './decode';
import { mapAnthropicError } from './errors';

export { encodeAnthropic } from './encode';
export { AnthropicDecoder, type ByteOutcome } from './decode';
export { mapAnthropicError, mapStreamErrorType } from './errors';

const KIND = ProviderKind.parse('anthropic');
const PROVIDER_ID = ProviderId.parse('anthropic');

const AnthropicConfig = z.strictObject({
  /** The founder sets it with `wrangler secret put ANTHROPIC_API_KEY`; never logged, never committed. */
  apiKey: z.string().min(1),
  baseURL: z.url().optional(),
});
type AnthropicConfig = z.infer<typeof AnthropicConfig>;

interface Call {
  readonly client: Anthropic;
  readonly deps: AdapterDeps;
  readonly scope: ErrorScope;
}

function failure(
  c: Call,
  e: unknown,
  at: { readonly afterFirstToken: boolean; readonly aborted: boolean },
): ModelEvent {
  const m = mapAnthropicError(e);
  if (m.code === 'cancelled' || at.aborted) return cancelledEvent(at.afterFirstToken);
  // After the first token every upstream failure is a dropped stream: the relay continues it (06 §5.5).
  const code = at.afterFirstToken && m.code !== 'QuotaExhausted' ? 'StreamDropped' : m.code;
  return providerError(c.scope, code, {
    afterFirstToken: at.afterFirstToken,
    ...(m.retryAfterMs === undefined ? {} : { retryAfterMs: m.retryAfterMs }),
  });
}

/** SDK raw events → ModelEvents until the stream ends or the caller aborts. */
async function* drain(
  stream: AsyncIterable<Anthropic.Messages.RawMessageStreamEvent>,
  dec: AnthropicDecoder,
  signal: CallContext['signal'],
): AsyncGenerator<ModelEvent> {
  for await (const raw of stream) {
    if (signal.aborted) return;
    yield* dec.event(raw);
  }
}

async function* streamAnthropic(c: Call, req: ModelRequest, ctx: CallContext): AsyncGenerator<ModelEvent> {
  const entry = c.deps.models.find((m) => m.modelKey === c.scope.modelKey);
  if (entry === undefined || isInvalidModelRequest(req)) {
    yield providerError(c.scope, 'InvalidRequest', { afterFirstToken: false });
    return;
  }
  const dec = new AnthropicDecoder(entry);
  try {
    const stream = await c.client.messages.create(encodeAnthropic(req, [], entry), {
      signal: toAbortSignal(ctx.signal),
      // The step deadline bounds the whole call; the SDK raises APIConnectionTimeoutError → Timeout.
      timeout: ctx.deadlineMs,
    });
    yield* drain(stream, dec, ctx.signal);
  } catch (e) {
    yield failure(c, e, { afterFirstToken: dec.sawText, aborted: ctx.signal.aborted });
    return;
  }
  const afterFirstToken = dec.sawText;
  if (ctx.signal.aborted) yield cancelledEvent(afterFirstToken);
  else if (!dec.done)
    yield providerError(c.scope, afterFirstToken ? 'StreamDropped' : 'Unavailable', { afterFirstToken });
}

export function createAnthropicProvider(cfg: AnthropicConfig, deps: AdapterDeps): ModelProvider {
  const client = new Anthropic({
    apiKey: cfg.apiKey,
    maxRetries: 0,
    fetch: deps.fetch,
    ...(cfg.baseURL === undefined ? {} : { baseURL: cfg.baseURL }),
  });
  return {
    kind: KIND,
    capabilities: (model) => deps.models.find((m) => m.modelKey === model)?.caps,
    stream: (model: ModelKey, req, ctx) =>
      streamAnthropic({ client, deps, scope: { providerId: PROVIDER_ID, modelKey: model } }, req, ctx),
  };
}

export const create: ModelProviderFactory<AdapterDeps> = (cfg, deps) => {
  const r = parseAt(AnthropicConfig, cfg, 'env');
  return r.ok ? ok(createAnthropicProvider(r.value, deps)) : r;
};
