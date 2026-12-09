/**
 * RelayModelProvider (device; owner W3): the whole relay as one ModelProvider (06 §4.3). POSTs the
 * RelayTurnRequest to /v1/turn and decodes the SSE frame union into ModelEvents.
 * Never throws or rejects; exactly one terminal event, last (port invariants 1, 4, 5):
 * - caller abort → `cancelled`; the step deadline → `Timeout` (before any text) or `StreamDropped` (after);
 * - fetch failure (offline, DNS, reset) → `Unavailable`; a body that ends without `done`/`error` →
 *   `StreamDropped` after text, `Unavailable` before (the outbox continues it, SPEC-025);
 * - HTTP errors map by status: 400 → InvalidRequest, 401/403 → Auth, 429 → RateLimited (retry-after),
 *   other → Unavailable. Users see these only through the error-copy catalogue (userMessageKey);
 * - HTTP 409 with `DuplicateTurn` or `LeaseExpired` (step 1 was admitted but its `meta` was lost, or the
 *   lease ran out): the turn restarts ONCE at step 1 under a fresh `clientTurnId`, with the same messages,
 *   so nothing the user typed is lost. A second signal ends the stream with that typed code; never a loop
 *   (SG-RELAY-034/035);
 * - the install token is sent as `Authorization: Bearer`; without one there is no network call (`Auth`).
 *   When the `installToken` dependency is omitted the injected fetch owns that header (`withInstallToken`);
 * - the soft landing (`domain/AllowanceDeferred` on HTTP 200, SPEC-006 SG-LIMIT-007) ends the stream with
 *   that domain error and the time Hollis can write again; it is not a provider failure (SG-RELAY-041).
 * Boundary file: the one try/catch around fetch and the body reader lives here. Content-free: no text is
 * logged; the body is never read into a log.
 */
import {
  INSTALL_TOKEN_HEADER,
  INSTALL_TOKEN_SCHEME,
  ProviderKind,
  RELAY_ROUTES,
  TurnId,
  type RelayTurnRequest,
  type SseFrame,
} from '@slowglass/contracts';
import {
  parseJsonAt,
  type CallContext,
  type ModelEvent,
  type ModelProvider,
  type ModelRequest,
  type ProviderCode,
} from '@slowglass/core';
import * as z from 'zod';
import type { FetchResponseLike, RelayConfig, RelayDeps } from './config';
import { FrameDecoder, parseFrame, SseSplitter } from './frames';
import { buildTurnRequest, TurnLedger } from './request';

const KIND = ProviderKind.parse('relay');

/** The relay's 409 body when this `(clientTurnId, step)` cannot go on (SPEC-005 SG-RELAY-031/032). */
const RestartSignal = z.object({
  kind: z.literal('provider'),
  code: z.enum(['DuplicateTurn', 'LeaseExpired']),
});
type RestartCode = z.infer<typeof RestartSignal>['code'];

function statusCode(status: number): ProviderCode {
  if (status === 400 || status === 413 || status === 404 || status === 409) return 'InvalidRequest';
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
  if (f.type === 'meta') run.call.ledger.onMeta(run.turnId, f);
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

/** The restart code of a 409 response, or null for anything else. The body is parsed, never logged. */
async function restartCode(res: FetchResponseLike): Promise<RestartCode | null> {
  if (res.status !== 409) return null;
  const r = parseJsonAt(RestartSignal, await res.text(), 'http');
  return r.ok ? r.value.code : null;
}

interface Post {
  readonly body: RelayTurnRequest;
  /** The install token: a header only, never logged. Undefined: the injected fetch sets the header. */
  readonly token: string | undefined;
  readonly signal: AbortSignal;
}

function post(call: Call, p: Post) {
  return call.deps.fetch(`${call.cfg.origin.replace(/\/$/, '')}${RELAY_ROUTES.turn.path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'text/event-stream',
      ...(p.token === undefined ? {} : { [INSTALL_TOKEN_HEADER]: `${INSTALL_TOKEN_SCHEME} ${p.token}` }),
    },
    body: JSON.stringify(p.body),
    signal: p.signal,
  });
}

/**
 * One HTTP attempt. `restart` means the relay refused this `(clientTurnId, step)` with a restart signal
 * and the ledger has moved the turn to a fresh id: the caller sends once more. Every other outcome is final.
 */
async function* attempt(
  run: Run,
  req: ModelRequest,
  signal: AbortSignal,
): AsyncGenerator<ModelEvent, 'restart' | 'final'> {
  const { call, dec, ctx, turnId } = run;
  const built = buildTurnRequest(req, ctx, {
    cfg: call.cfg,
    session: call.deps.session(),
    ledger: call.ledger,
  });
  const token = call.deps.installToken === undefined ? undefined : call.deps.installToken();
  if (!built.ok || token === null) {
    yield dec.providerError(built.ok ? 'Auth' : built.code, false);
    return 'final';
  }
  const res = await post(call, { body: built.body, token, signal });
  const code = await restartCode(res);
  if (code === null) {
    yield* respond(run, res);
    return 'final';
  }
  if (call.ledger.restart(turnId, call.deps.newTurnId)) return 'restart';
  yield dec.providerError(code, false);
  return 'final';
}

async function* streamTurn(call: Call, req: ModelRequest, ctx: CallContext): AsyncGenerator<ModelEvent> {
  const dec = new FrameDecoder(ctx.clock);
  const turnId = TurnId.safeParse(req.meta.turnId);
  if (!turnId.success) {
    yield dec.providerError('InvalidRequest', false);
    return;
  }
  const run: Run = { call, turnId: turnId.data, dec, ctx };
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
    // One request, then at most one restarted request: the bound that makes "never loop" structural.
    const first = yield* attempt(run, req, ac.signal);
    if (first === 'restart') yield* attempt(run, req, ac.signal);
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
