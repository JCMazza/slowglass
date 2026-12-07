/**
 * POST /v1/turn (owner W3; M0 by O). One model step (06 §5.1, §5.3):
 *   capped read → zod entry validation → persona + continuation checks → relay L0 (crisis evidence) →
 *   step 1: InstallDO.admit (the turn's only DO call, one row) | step n: lease check (0 DO calls) →
 *   chain resolution → streamed SSE: meta(lease) [safety] delta… [tool_call…] usage quota(receipt) done.
 * In parallel with generation (step 1, no L0 hit): the L2 classifier subrequest on the internal
 * `safety.classify` route; a positive verdict adds a `relay-l2` safety frame (SPEC-008 SG-SAFE-015).
 * M0 probation path: no session token yet (W5), so every caller is a probation install keyed by session.
 */
import {
  type ProviderKind,
  type RelayTurnRequest,
  type RouteName,
  type SseFrame,
} from '@slowglass/contracts';
import {
  Defect,
  type AppError,
  type Clock,
  type Logger,
  type ModelProvider,
  type ProviderModel,
} from '@slowglass/core';
import { lastUserText } from '../adapters/llm/_shared/request';
import {
  checkLease,
  LEASE_TTL_MS,
  mintLease,
  mintReceipt,
  type LeasePayload,
} from '../admission/lease/index';
import type { RelayConfig } from '../core/env';
import { errorResponse, readTextCapped } from '../core/http';
import { createFrameSink, SSE_HEADERS } from '../core/sse';
import { contSig, verifyContSig } from '../core/tokens';
import { MAX_BODY_BYTES, validateTurn } from '../core/validate';
import type { AdmitRequest, AdmitResult } from '../do/install';
import { buildModelRequest, isPersonaVersion } from '../persona/index';
import { resolveRelayChain, runStep, servedRoute, type ChainLink, type StepIo } from '../retry/index';
import { createSafetyGate, l0Hit, L2_ROUTE, runL2, type SafetyGate } from '../safety/index';

/** Steps per turn (tool loop) reserved by one admit. */
export const MAX_STEPS = 4;
const DEADLINE_MS = 120_000;

export interface TurnDeps {
  readonly cfg: RelayConfig;
  readonly models: readonly ProviderModel[];
  readonly providers: ReadonlyMap<ProviderKind, ModelProvider>;
  readonly log: Logger;
  readonly clock: Clock;
  readonly admit: (installName: string, req: AdmitRequest) => Promise<AdmitResult>;
  /** Test seam for the L2 subrequest (timeout); production uses the defaults. */
  readonly l2?: { readonly timeoutMs?: number };
}

export interface ExecutionCtx {
  waitUntil(p: Promise<unknown>): void;
}

/** A semantically invalid turn; `path` names the offending field (never its value). */
const invalid = (path: 'clientTurnId' | 'personaVersion' | 'continuation' | 'lease'): AppError => ({
  kind: 'validation',
  code: 'SchemaMismatch',
  boundary: 'worker-request',
  paths: [path],
});

/** Admission (step 1) or lease check (step n) → the lease state for this step. */
async function stepGate(
  deps: TurnDeps,
  req: RelayTurnRequest,
  crisis: boolean,
): Promise<{ ok: true; value: Omit<LeasePayload, 'step' | 'exp'> } | { ok: false; error: AppError }> {
  const base = { v: 1 as const, turnId: req.clientTurnId, sessionId: req.sessionId };
  const nowMs = deps.clock.now();
  if (req.step > 1) {
    const r = await checkLease(deps.cfg.hmacKey, req.lease ?? '', { ...base, step: req.step, nowMs });
    return r.ok ? { ok: true, value: r.value } : r;
  }
  const iid = `probation:${req.sessionId}`;
  const a = await deps.admit(iid, {
    turnId: req.clientTurnId,
    step: 1,
    sessionId: req.sessionId,
    crisisEvidence: crisis,
    nowMs,
  });
  if (!a.ok) return { ok: false, error: invalid('clientTurnId') }; // duplicate (turnId, step)
  return { ok: true, value: { ...base, iid, seq: a.seq, stepsLeft: MAX_STEPS - 1 } };
}

interface IoArgs {
  readonly deps: TurnDeps;
  readonly req: RelayTurnRequest;
  readonly gate: Omit<LeasePayload, 'step' | 'exp'>;
  readonly crisis: boolean;
  /** The route actually served (relay-evidenced crisis → chat.sensitive). */
  readonly served: RouteName;
  /** The parallel L2 verdict, merged into the stream after `meta` (SG-SAFE-015). */
  readonly safety: SafetyGate;
}

function stepIo(a: IoArgs, write: StepIo['write']): StepIo {
  const key = a.deps.cfg.hmacKey;
  const firstMeta = { pending: true };
  return {
    write,
    contSig: (partial) => contSig(key, a.req.clientTurnId, partial),
    async meta(link: ChainLink) {
      const { stepsLeft } = a.gate;
      const exp = stepsLeft > 0 ? a.deps.clock.now() + LEASE_TTL_MS : 0; // exhausted lease: already expired
      const lease = await mintLease(key, {
        ...a.gate,
        step: a.req.step + 1,
        stepsLeft: Math.max(0, stepsLeft - 1),
        exp,
      });
      const servedBy = { modelKey: link.model.modelKey, serverFallback: false };
      const meta: SseFrame = {
        type: 'meta',
        turnId: a.req.clientTurnId,
        step: a.req.step,
        servedBy,
        lease,
        stepsLeft,
      };
      const safety: SseFrame = { type: 'safety', level: 'crisis', source: 'relay-l0', showCrisisCard: true };
      const out = firstMeta.pending && a.crisis ? [meta, safety] : [meta];
      firstMeta.pending = false;
      return out;
    },
    async closing({ costMicros, emitted, finishReason }) {
      const ts = a.deps.clock.now();
      const receipt = await mintReceipt(key, {
        v: 1,
        iid: a.gate.iid,
        turnId: a.req.clientTurnId,
        seq: a.gate.seq,
        est: 0,
        actual: costMicros,
        ts,
      });
      return [
        { type: 'quota', seq: a.gate.seq, receipt },
        { type: 'done', finishReason, contSig: await contSig(key, a.req.clientTurnId, emitted.slice(-4000)) },
      ];
    },
  };
}

/**
 * Interleaves L2 `safety` frames: none before the first `meta` (SG-RELAY-001), polled before every later
 * frame, and awaited (≤ the classifier timeout) before the terminal `done` / `error`.
 */
function withSafety(gate: SafetyGate, raw: StepIo['write']): StepIo['write'] {
  const seen = { meta: false };
  return async (f) => {
    const terminal = f.type === 'done' || f.type === 'error';
    const pre = !seen.meta ? [] : terminal ? await gate.settle() : gate.poll();
    if (f.type === 'meta') seen.meta = true;
    for (const p of pre) if (!(await raw(p))) return false;
    return raw(f);
  };
}

/** Starts L2 in parallel with generation on a turn's first step when L0 has not already flagged it. */
function startL2(deps: TurnDeps, req: RelayTurnRequest, crisis: boolean): SafetyGate {
  if (crisis || req.step !== 1) return createSafetyGate(null);
  const chain = resolveRelayChain(L2_ROUTE, {
    mode: deps.cfg.mode,
    models: deps.models,
    providers: deps.providers,
    recipients: req.recipients,
  });
  const text = lastUserText(req.messages);
  return createSafetyGate(
    runL2({ chain, text, turnId: req.clientTurnId, clock: deps.clock, log: deps.log, ...deps.l2 }),
  );
}

function streamResponse(a: IoArgs, chain: readonly ChainLink[], exec: ExecutionCtx): Response {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const sink = createFrameSink(writable, { nowMs: () => a.deps.clock.monotonicMs() });
  const ac = new AbortController();
  const write = withSafety(a.safety, (f) =>
    sink.write(f).then(
      () => true,
      () => false,
    ),
  );
  const ctx = {
    signal: ac.signal,
    deadlineMs: DEADLINE_MS,
    clock: a.deps.clock,
    log: a.deps.log,
    consent: [],
  };
  const run = runStep({
    chain,
    request: buildModelRequest({ req: a.req, route: a.served, crisis: a.crisis }),
    ctx,
    abort: () => {
      ac.abort();
    },
    io: stepIo(a, write),
    log: a.deps.log,
  })
    .then(
      () => sink.close(),
      // runStep never throws by contract; if an adapter broke that, stop the upstream and end the response
      // so the device's outbox takes over instead of waiting on an open stream. Logged as defect/Defect.
      () => {
        ac.abort();
        a.deps.log.error(new Defect('turn step threw'));
        return sink.abort();
      },
    )
    .catch(() => undefined); // close/abort after the client left: nothing more to do
  exec.waitUntil(run);
  return new Response(readable, { headers: SSE_HEADERS });
}

/** @complexity time O(body + stream) space O(body) */
export async function handleTurn(request: Request, deps: TurnDeps, exec: ExecutionCtx): Promise<Response> {
  const body = await readTextCapped(request, MAX_BODY_BYTES);
  if (!body.ok) return errorResponse(body.error);
  const v = validateTurn(body.value, new TextEncoder().encode(body.value).byteLength, deps.cfg.mode);
  if (!v.ok) return errorResponse(v.error);
  const { req, route } = v.value;
  if (!isPersonaVersion(req.personaVersion)) return errorResponse(invalid('personaVersion'));
  if (
    req.continuation !== undefined &&
    !(await verifyContSig(deps.cfg.hmacKey, req.clientTurnId, req.continuation))
  )
    return errorResponse(invalid('continuation'));
  const crisis = l0Hit(lastUserText(req.messages));
  const gate = await stepGate(deps, req, crisis);
  if (!gate.ok) return errorResponse(gate.error);
  const served = servedRoute(route, crisis);
  const chain = resolveRelayChain(served, {
    mode: deps.cfg.mode,
    models: deps.models,
    providers: deps.providers,
    recipients: req.recipients,
  });
  deps.log.info('chat.turn.start', { turnId: req.clientTurnId, route: req.route, locality: 'relay' });
  const safety = startL2(deps, req, crisis);
  return streamResponse({ deps, req, gate: gate.value, crisis, served, safety }, chain, exec);
}
