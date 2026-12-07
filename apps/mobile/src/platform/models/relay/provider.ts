/**
 * RelayModelProvider (device; owner W3): the whole relay as one ModelProvider (06 §4.3). POSTs the
 * RelayTurnRequest to /v1/turn and decodes the SSE frame union into ModelEvents.
 * Never throws or rejects; exactly one terminal event, last (port invariants 1, 4, 5):
 * - caller abort → `cancelled`; the step deadline → `Timeout` (before any text) or `StreamDropped` (after);
 * - fetch failure (offline, DNS, reset) → `Unavailable`; a body that ends without `done`/`error` →
 *   `StreamDropped` after text, `Unavailable` before (the outbox continues it, SPEC-025);
 * - HTTP errors map by status: 400 → InvalidRequest, 401/403 → Auth, 429 → RateLimited (retry-after),
 *   other → Unavailable. Users see these only through the error-copy catalogue (userMessageKey).
 * Boundary file: the one try/catch around fetch and the body reader lives here. Content-free: no text is
 * logged; the body is never read into a log.
 */
import { ProviderKind, type SseFrame, type TurnId } from '@slowglass/contracts';
import type { CallContext, ModelEvent, ModelProvider, ModelRequest, ProviderCode } from '@slowglass/core';
import type { FetchResponseLike, RelayConfig, RelayDeps } from './config';
import { FrameDecoder, parseFrame, SseSplitter } from './frames';
import { buildTurnRequest, TurnLedger } from './request';

const KIND = ProviderKind.parse('relay');

function statusCode(status: number): ProviderCode {
  if (status === 400 || status === 413 || status === 404) return 'InvalidRequest';
  if (status === 401 || status === 403) return 'Auth';
  if (status === 429) return 'RateLimited';
  return 'Unavailable';
}

function retryAfter(res: FetchResponseLike): number | undefined {
  const s = Number(res.headers.get('retry-after') ?? Number.NaN);
  return Number.isFinite(s) && s >= 0 ? Math.round(s * 1000) : undefined;
}

interface Call {
  readonly cfg: RelayConfig;
  readonly deps: RelayDeps;
  readonly ledger: TurnLedger;
}

interface Run {
  readonly call: Call;
  readonly turnId: TurnId;
  readonly dec: FrameDecoder;
  readonly ctx: CallContext;
}

/** Book-keeping and the observer for one frame, then its events. */
function onFrame(run: Run, f: SseFrame): readonly ModelEvent[] {
  if (f.type === 'meta') run.call.ledger.onMeta(f);
  if (f.type === 'quota') run.call.ledger.onReceipt(f.receipt);
  run.call.deps.observe?.(run.turnId, f);
  return run.dec.frame(f);
}

/** Events for one chunk's complete payloads; stops at the terminal frame. */
function chunkEvents(run: Run, payloads: readonly string[]): readonly ModelEvent[] {
  const out: ModelEvent[] = [];
  for (const payload of payloads) {
    const f = parseFrame(payload);
    if (f !== null) out.push(...onFrame(run, f));
    if (run.dec.done) break;
  }
  return out;
}

async function* readBody(run: Run, body: ReadableStream<Uint8Array>): AsyncGenerator<ModelEvent> {
  const reader = body.getReader();
  const sse = new SseSplitter();
  try {
    for (;;) {
      if (run.ctx.signal.aborted) return;
      const r = await reader.read();
      yield* chunkEvents(run, sse.feed(r.done ? null : r.value));
      if (r.done || run.dec.done) return;
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

/** The terminal event when the body ended, failed or was cut without a terminal frame. */
function cutShort(run: Run, deadline: { hit: boolean }): ModelEvent {
  const after = run.dec.sawText;
  if (run.ctx.signal.aborted && !deadline.hit)
    return { type: 'error', error: { kind: 'cancelled', reason: 'user' }, afterFirstToken: after };
  if (after) return run.dec.providerError('StreamDropped', true);
  return run.dec.providerError(deadline.hit ? 'Timeout' : 'Unavailable', false);
}

async function* respond(run: Run, res: FetchResponseLike): AsyncGenerator<ModelEvent> {
  if (res.status !== 200 || res.body === null) {
    yield run.dec.providerError(statusCode(res.status), false, retryAfter(res));
    return;
  }
  yield* readBody(run, res.body);
}

async function* streamTurn(call: Call, req: ModelRequest, ctx: CallContext): AsyncGenerator<ModelEvent> {
  const dec = new FrameDecoder();
  const built = buildTurnRequest(req, ctx, {
    cfg: call.cfg,
    session: call.deps.session(),
    ledger: call.ledger,
  });
  if (!built.ok) {
    yield dec.providerError(built.code, false);
    return;
  }
  const run: Run = { call, turnId: built.turnId, dec, ctx };
  const ac = new AbortController();
  const deadline = { hit: false };
  const onAbort = (): void => {
    ac.abort();
  };
  ctx.signal.addEventListener('abort', onAbort);
  const timer = setTimeout(() => {
    deadline.hit = true;
    ac.abort();
  }, ctx.deadlineMs);
  try {
    if (ctx.signal.aborted) ac.abort();
    const res = await call.deps.fetch(`${call.cfg.origin.replace(/\/$/, '')}/v1/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(built.body),
      signal: ac.signal,
    });
    yield* respond(run, res);
  } catch {
    // fetch rejected or the body stream failed: classified below from the state, never from the message
  } finally {
    clearTimeout(timer);
    ctx.signal.removeEventListener('abort', onAbort);
  }
  if (!dec.done) yield cutShort(run, deadline);
}

/** @complexity time O(response bytes) space O(longest frame) per call; O(16) ledger entries */
export function createRelayProvider(cfg: RelayConfig, deps: RelayDeps): ModelProvider {
  const call: Call = { cfg, deps, ledger: new TurnLedger() };
  return {
    kind: KIND,
    // The relay owns model capabilities; the device router only needs to know relay entries exist.
    capabilities: () => undefined,
    stream: (_model, req, ctx) => streamTurn(call, req, ctx),
  };
}
