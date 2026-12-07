/** Shared test context: deterministic clock, in-memory log, relay model entries (test-only). */
import { MODEL_KEYS, RouteId, type ModelKey } from '@slowglass/contracts';
import type { AbortSignalLike, CallContext, ModelEvent, ModelRequest, ProviderModel } from '@slowglass/core';
import {
  createFakeAbort,
  createFakeClock,
  createMemorySink,
  createTestLogger,
} from '@slowglass/core/testing';
import { RELAY_MODELS } from '../../config/models';
import type { AdapterDeps } from '../adapters/llm/_shared/deps';

const clock = createFakeClock();
const sink = createMemorySink();
export const log = createTestLogger(sink, clock);

export const makeCtx = (signal: AbortSignalLike): CallContext => ({
  signal,
  deadlineMs: 30_000,
  clock,
  log,
  consent: [],
});

export const liveCtx = (): CallContext => makeCtx(createFakeAbort().signal);

/** A relay allowlist entry, force-enabled for adapter tests (production config keeps Claude disabled). */
function modelEntry(key: ModelKey): ProviderModel {
  const m = RELAY_MODELS.find((x) => x.modelKey === key);
  if (m === undefined) throw new Error(`no model ${key}`);
  return { ...m, enabled: true };
}

export const HAIKU = modelEntry(MODEL_KEYS.claudeHaiku);
export const SONNET = modelEntry(MODEL_KEYS.claudeSonnet);
export const OLLAMA = modelEntry(MODEL_KEYS.ollamaLocal);

export function deps(models: readonly ProviderModel[], fetchImpl: AdapterDeps['fetch']): AdapterDeps {
  return { fetch: fetchImpl, models, nowMs: () => clock.now() };
}

export const textRequest = (text = 'hello', over: Partial<ModelRequest> = {}): ModelRequest => ({
  system: [],
  messages: [{ role: 'user', parts: [{ type: 'text', text }] }],
  maxOutputTokens: 512,
  meta: { route: RouteId.parse('chat.everyday'), sensitivity: 'none', turnId: 't1', background: false },
  ...over,
});

export async function collect(it: AsyncIterable<ModelEvent>): Promise<ModelEvent[]> {
  const out: ModelEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}

export const bytes = (s: string): Uint8Array => new TextEncoder().encode(s);
