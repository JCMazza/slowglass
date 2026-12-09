/**
 * OnDeviceModelProvider (device): Hollis's replies from a model running on the phone (llama.cpp through the
 * NativeLlm seam). No network, no cost, nothing leaves the device.
 * Never throws or rejects; exactly one terminal event, last (port invariants 1, 4, 5):
 * - flag off, unsupported phone, model not downloaded, or weights that fail to load → DeviceModelUnavailable
 *   before any token. PROVIDER_POLICY marks it `fallback: true`, so the router moves to the next provider and
 *   the outbox keeps the letter; nothing the person typed is lost;
 * - caller abort → `cancelled` (the native completion is stopped); the deadline → Timeout before the first
 *   token, StreamDropped after it; a native failure mid-reply → StreamDropped;
 * - requests the conformance kit says to refuse → InvalidRequest; tools, images, continuations →
 *   CapabilityMissing (the router only sends what `capabilities()` allows).
 * Boundary file: the one try/catch around the native completion lives here. Content-free logs only.
 */
import { ModelKey, ProviderId, ProviderKind, UsdMicros } from '@slowglass/contracts';
import type {
  CallContext,
  Capabilities,
  ModelEvent,
  ModelProvider,
  ModelRequest,
  ModelStreamError,
  ProviderCode,
  Result,
} from '@slowglass/core';
import { Mutex, TokenChannel } from './channel';
import type { OnDeviceConfig, OnDeviceDeps } from './config';
import { checkDevice } from './device';
import type { ChatTurn, NativeCompletion, NativeSession } from './engine';
import { buildPrompt } from './prompt';
import { SessionHolder } from './session';

export const ON_DEVICE_PROVIDER_ID = ProviderId.parse('on-device');
const KIND = ProviderKind.parse('on-device');

export interface OnDeviceProvider extends ModelProvider {
  /** Frees the weights (call when the app goes to the background or memory runs low). */
  release(): Promise<void>;
}

export function onDeviceCaps(cfg: OnDeviceConfig): Capabilities {
  return {
    locality: 'device',
    recipient: null,
    contextTokens: cfg.model.contextTokens,
    maxOutputTokens: cfg.model.maxOutputTokens,
    streaming: true,
    input: { image: false, pdf: false, audio: false },
    tools: false,
    structuredOutput: 'grammar',
    reasoning: { kind: 'none', levels: [], opaqueReplay: false },
    sampling: true,
    caching: { kind: 'implicit-prefix', minPrefixTokens: 0, ttls: [] },
    midConversationSystem: false,
    prefill: false,
    refusalSignal: 'none',
    serverSideFallback: false,
    // Android may kill a background process holding ~3 GB; local replies are a foreground-only thing.
    foregroundOnly: true,
    backgroundEligible: false,
    tokenizer: { exact: false, charsPerToken: 4 },
  };
}

interface Call {
  readonly cfg: OnDeviceConfig;
  readonly deps: OnDeviceDeps;
  readonly modelKey: ModelKey;
  readonly holder: SessionHolder;
  readonly mutex: Mutex;
}

const err = (call: Call, code: ProviderCode, after: boolean): ModelEvent => {
  const error: ModelStreamError = {
    kind: 'provider',
    code,
    providerId: ON_DEVICE_PROVIDER_ID,
    modelKey: call.modelKey,
    afterFirstToken: after,
  };
  return { type: 'error', error, afterFirstToken: after };
};

const cancelled = (after: boolean): ModelEvent => ({
  type: 'error',
  error: { kind: 'cancelled', reason: 'user' },
  afterFirstToken: after,
});

/** The loaded session when this phone can serve the turn now, else the code to end with. */
async function ready(call: Call): Promise<Result<NativeSession, ProviderCode>> {
  const facts = await call.deps.device().catch(() => null);
  if (facts === null || !checkDevice(call.cfg, facts).ok)
    return { ok: false, error: 'DeviceModelUnavailable' };
  const path = await call.deps.modelPath().catch(() => null);
  if (path === null) return { ok: false, error: 'DeviceModelUnavailable' };
  const session = await call.holder.get(path);
  return session === null ? { ok: false, error: 'DeviceModelUnavailable' } : { ok: true, value: session };
}

type StopReason = 'abort' | 'deadline';

interface Running {
  readonly done: Promise<NativeCompletion | null>;
  readonly channel: TokenChannel;
  readonly stop: { reason: StopReason | null };
  /** Ends the native completion soon; the first reason wins. */
  readonly halt: (reason: StopReason) => void;
}

interface StartInput {
  readonly req: ModelRequest;
  readonly ctx: CallContext;
  readonly messages: readonly ChatTurn[];
  /** Milliseconds left of the turn's deadline (time queued and loading already spent). */
  readonly budgetMs: number;
}

function startCompletion(call: Call, session: NativeSession, input: StartInput): Running {
  const { req, ctx } = input;
  const channel = new TokenChannel();
  const stop: Running['stop'] = { reason: null };
  const halt = (reason: StopReason): void => {
    if (stop.reason !== null) return;
    stop.reason = reason;
    session.stop().catch(() => undefined);
  };
  const onAbort = (): void => {
    halt('abort');
  };
  ctx.signal.addEventListener('abort', onAbort);
  if (ctx.signal.aborted) onAbort(); // aborted while the generator was suspended at `start`
  const timer = setTimeout(() => {
    halt('deadline');
  }, input.budgetMs);
  const done = (async (): Promise<NativeCompletion | null> => {
    try {
      return await session.complete(
        {
          messages: input.messages,
          maxTokens: Math.min(req.maxOutputTokens, call.cfg.model.maxOutputTokens),
          temperature: req.sampling?.temperature ?? call.cfg.model.temperature,
          ...(req.output?.type === 'json' ? { jsonSchema: req.output.schema } : {}),
        },
        (t) => {
          channel.push(t);
        },
      );
    } catch {
      return null; // native failure (out of memory, context overflow, bad schema): classified by the caller
    } finally {
      clearTimeout(timer);
      ctx.signal.removeEventListener('abort', onAbort);
      channel.close();
    }
  })();
  return { done, channel, stop, halt };
}

/** The terminal events once the native completion has ended. */
function ending(
  call: Call,
  run: Running,
  r: { result: NativeCompletion | null; after: boolean },
): readonly ModelEvent[] {
  const { result, after } = r;
  if (run.stop.reason === 'abort') return [cancelled(after)];
  if (run.stop.reason === 'deadline') return [err(call, after ? 'StreamDropped' : 'Timeout', after)];
  if (result === null) return [err(call, after ? 'StreamDropped' : 'DeviceModelUnavailable', after)];
  return [
    {
      type: 'usage',
      input: result.promptTokens,
      output: result.outputTokens,
      cacheRead: 0,
      cacheWrite: 0,
      costMicros: UsdMicros.parse(0),
    },
    {
      type: 'finish',
      reason: result.stoppedBy === 'length' ? 'length' : 'stop',
      servedBy: { modelKey: call.modelKey, serverFallback: false },
    },
  ];
}

/** Text deltas until the channel closes; an abort seen between pulls stops the run (no events after it). */
async function* drain(run: Running, ctx: CallContext): AsyncGenerator<ModelEvent, boolean> {
  let after = false;
  for (let t = await run.channel.next(); t !== null; t = await run.channel.next()) {
    if (ctx.signal.aborted) run.halt('abort');
    if (run.stop.reason !== null) continue; // drain, but no events after abort or deadline
    after = true;
    yield { type: 'text_delta', text: t };
  }
  if (ctx.signal.aborted) run.halt('abort'); // aborted after the last token, before the terminal event
  return after;
}

interface Budget {
  /** Milliseconds left before the turn's deadline. */
  readonly left: () => number;
}

async function* generate(call: Call, turn: Turn, budget: Budget): AsyncGenerator<ModelEvent> {
  const { req, ctx } = turn;
  const turns = buildPrompt(req, call.deps.persona());
  if (!turns.ok) {
    yield err(call, turns.code, false);
    return;
  }
  const session = await ready(call);
  if (!session.ok) {
    yield err(call, session.error, false);
    return;
  }
  if (ctx.signal.aborted) {
    yield cancelled(false);
    return;
  }
  if (budget.left() <= 0) {
    yield err(call, 'Timeout', false);
    return;
  }
  yield { type: 'start', modelKey: call.modelKey, providerModelId: call.cfg.model.providerModelId };
  const run = startCompletion(call, session.value, {
    req,
    ctx,
    messages: turns.turns,
    budgetMs: budget.left(),
  });
  let finished = false;
  try {
    const after = yield* drain(run, ctx);
    yield* ending(call, run, { result: await run.done, after });
    finished = true;
  } finally {
    // The consumer stopped iterating early: stop the native completion before the lock is released.
    if (!finished) {
      run.halt('abort');
      await run.done;
    }
  }
}

interface Turn {
  readonly model: ModelKey;
  readonly req: ModelRequest;
  readonly ctx: CallContext;
}

async function* streamTurn(call: Call, turn: Turn): AsyncGenerator<ModelEvent> {
  const { model, ctx } = turn;
  const t0 = ctx.clock.monotonicMs();
  const budget: Budget = { left: () => ctx.deadlineMs - (ctx.clock.monotonicMs() - t0) };
  await Promise.resolve();
  if (model !== call.modelKey) {
    yield err(call, 'InvalidRequest', false);
    return;
  }
  if (ctx.signal.aborted) {
    yield cancelled(false);
    return;
  }
  const unlock = await call.mutex.lock();
  try {
    yield* generate(call, turn, budget);
  } finally {
    unlock();
  }
}

/** @complexity time O(prompt + output tokens) per call (native); space O(output) for the token queue */
export function createOnDeviceProvider(cfg: OnDeviceConfig, deps: OnDeviceDeps): OnDeviceProvider {
  const call: Call = {
    cfg,
    deps,
    modelKey: ModelKey.parse(cfg.model.modelKey),
    holder: new SessionHolder(cfg, deps.native),
    mutex: new Mutex(),
  };
  const caps = onDeviceCaps(cfg);
  return {
    kind: KIND,
    capabilities: (model) => (model === call.modelKey && cfg.enabled ? caps : undefined),
    stream: (model, req, ctx) => streamTurn(call, { model, req, ctx }),
    probe: async () => {
      const unlock = await call.mutex.lock(); // never load the weights twice beside a running turn
      const r = await ready(call).finally(unlock);
      return r.ok
        ? { ok: true, value: undefined }
        : {
            ok: false,
            error: {
              kind: 'provider',
              code: r.error,
              providerId: ON_DEVICE_PROVIDER_ID,
              modelKey: call.modelKey,
              afterFirstToken: false,
            },
          };
    },
    release: async () => {
      const unlock = await call.mutex.lock(); // never free the weights under a running reply
      await call.holder.release();
      unlock();
    },
  };
}
