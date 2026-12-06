/**
 * `ollama` model adapter (relay; owner W3, built in M0). The default dev brain (founder override): a local
 * open model behind Ollama's OpenAI-compatible endpoint (http://localhost:11434/v1/chat/completions).
 * Plain fetch, no SDK. Never enabled in production (env.ts blanks OLLAMA_BASE_URL there).
 * Boundary file: the one try/catch around fetch and the body reader lives here.
 */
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
  type ProviderCode,
} from '@slowglass/core';
import {
  cancelledEvent,
  isInvalidModelRequest,
  providerError,
  retryAfterMs,
  toAbortSignal,
  type ErrorScope,
} from '../_shared/index';
import type { AdapterDeps } from '../_shared/deps';
import { encodeOllama } from './encode';
import { OllamaDecoder } from './decode';

export { encodeOllama } from './encode';
export { OllamaDecoder, type DecodeOutcome } from './decode';

const KIND = ProviderKind.parse('ollama');
const PROVIDER_ID = ProviderId.parse('ollama');

const OllamaConfig = z.strictObject({ baseUrl: z.url({ protocol: /^https?$/ }) });
type OllamaConfig = z.infer<typeof OllamaConfig>;

/** HTTP status → taxonomy (06 §5.5). 404 is "model not pulled": fallbackable, not our bug. */
function statusCode(status: number): ProviderCode {
  if (status === 429) return 'RateLimited';
  if (status === 503) return 'Overloaded';
  if (status === 404 || status >= 500) return 'Unavailable';
  if (status === 401 || status === 403) return 'Auth';
  return 'InvalidRequest';
}

interface Call {
  readonly cfg: OllamaConfig;
  readonly deps: AdapterDeps;
  readonly scope: ErrorScope;
}

async function open(c: Call, body: unknown, ctx: CallContext): Promise<Response | ModelEvent> {
  try {
    const res = await c.deps.fetch(`${c.cfg.baseUrl.replace(/\/$/, '')}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: toAbortSignal(ctx.signal),
    });
    if (res.ok && res.body !== null) return res;
    const retry = retryAfterMs(res.headers, c.deps.nowMs());
    await res.body?.cancel();
    return providerError(c.scope, statusCode(res.status), {
      afterFirstToken: false,
      ...(retry === undefined ? {} : { retryAfterMs: retry }),
    });
  } catch {
    // Connection refused (Ollama not running) or aborted before the first byte.
    return ctx.signal.aborted
      ? cancelledEvent(false)
      : providerError(c.scope, 'Unavailable', { afterFirstToken: false });
  }
}

type Ending = 'done' | 'aborted' | 'protocol' | 'dropped';

const bytesOf = (r: { readonly done: boolean; readonly value?: unknown }): Uint8Array =>
  !r.done && r.value instanceof Uint8Array ? r.value : new Uint8Array();

/** Body bytes → decoder events; returns how the read ended (a thrown read error propagates). */
async function* frames(
  body: ReadableStream,
  dec: OllamaDecoder,
  signal: CallContext['signal'],
): AsyncGenerator<ModelEvent, Ending> {
  const reader = body.getReader();
  try {
    for (;;) {
      const r = await reader.read();
      if (signal.aborted) return 'aborted';
      const out = dec.feed(bytesOf(r), r.done);
      yield* out.events;
      if (out.protocolError) return 'protocol';
      if (r.done || dec.done) return 'done';
    }
  } finally {
    reader.releaseLock();
  }
}

function closing(c: Call, dec: OllamaDecoder, ending: Ending): readonly ModelEvent[] {
  const afterFirstToken = dec.sawText;
  switch (ending) {
    case 'done':
      return dec.finish();
    case 'aborted':
      return [cancelledEvent(afterFirstToken)];
    case 'protocol':
      return [
        providerError(c.scope, afterFirstToken ? 'StreamDropped' : 'OutputInvalid', { afterFirstToken }),
      ];
    case 'dropped':
      return [providerError(c.scope, afterFirstToken ? 'StreamDropped' : 'Unavailable', { afterFirstToken })];
  }
}

async function* pump(c: Call, res: Response, ctx: CallContext): AsyncGenerator<ModelEvent> {
  const entry = c.deps.models.find((m) => m.modelKey === c.scope.modelKey);
  if (entry === undefined || res.body === null) return;
  const dec = new OllamaDecoder(entry);
  let ending: Ending;
  try {
    ending = yield* frames(res.body, dec, ctx.signal);
  } catch {
    ending = ctx.signal.aborted ? 'aborted' : 'dropped';
  }
  yield* closing(c, dec, ending);
}

async function* streamOllama(c: Call, req: ModelRequest, ctx: CallContext): AsyncGenerator<ModelEvent> {
  const entry = c.deps.models.find((m) => m.modelKey === c.scope.modelKey);
  if (entry === undefined || isInvalidModelRequest(req)) {
    yield providerError(c.scope, 'InvalidRequest', { afterFirstToken: false });
    return;
  }
  if (ctx.signal.aborted) {
    yield cancelledEvent(false);
    return;
  }
  const res = await open(c, encodeOllama(req, [], entry), ctx);
  if (!(res instanceof Response)) {
    yield res;
    return;
  }
  yield* pump(c, res, ctx);
}

export function createOllamaProvider(cfg: OllamaConfig, deps: AdapterDeps): ModelProvider {
  return {
    kind: KIND,
    capabilities: (model) => deps.models.find((m) => m.modelKey === model)?.caps,
    stream: (model: ModelKey, req, ctx) =>
      streamOllama({ cfg, deps, scope: { providerId: PROVIDER_ID, modelKey: model } }, req, ctx),
  };
}

export const create: ModelProviderFactory<AdapterDeps> = (cfg, deps) => {
  const r = parseAt(OllamaConfig, cfg, 'env');
  return r.ok ? ok(createOllamaProvider(r.value, deps)) : r;
};
