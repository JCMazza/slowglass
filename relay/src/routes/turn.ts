/**
 * POST /v1/turn (owner W3; M0 by O). One model step (06 §5.1, §5.3, §5.5):
 *   install-token read (Authorization: Bearer; a missing, malformed, forged or wrong-audience token is
 *   answered 401 here, before the body is read, SG-LIMIT-026) →
 *   capped read → zod entry validation → persona + continuation checks (the signature also says whether
 *   the turn was escalated, SG-RELAY-041) → relay L0 (crisis evidence) →
 *   the W5 gate `admitInstall`: token expiry against that evidence, then
 *   step 1: InstallDO.admit (the turn's only DO call, one row) | step n: lease check (0 DO calls), each
 *   step served once per isolate (SG-RELAY-040) →
 *   routing: sticky, escalate-only (SPEC-004 SG-MODEL-038..041) → chain resolution →
 *   streamed SSE: meta(lease) [safety] delta… [tool_call…] usage quota(receipt) done, through the
 *   executor (breakers, retries, fallback, continuation) and the output-side check (SPEC-008).
 * A gate refusal opens no stream: 401 for the token (SPEC-006 SG-LIMIT-017/018), and 409 with a typed
 * restart signal when this `(clientTurnId, step)` cannot go on (SG-RELAY-031/032).
 * In parallel with generation (step 1, or a continuation directly after it; no L0 hit): the L2 classifier
 * subrequest on the internal `safety.classify` route; a positive verdict adds a `relay-l2` safety frame
 * (SPEC-008 SG-SAFE-015, SG-SAFE-019) and escalates the session.
 */
import {
  ModelKey,
  ProviderId,
  type ProviderKind,
  type RelayTurnRequest,
  type RouteName,
  type SseFrame,
} from '@slowglass/contracts';
import {
  Defect,
  servedRoute,
  type BreakerBook,
  type AppError,
  type Clock,
  type Logger,
  type ModelProvider,
  type ProviderModel,
} from '@slowglass/core';
import { lastUserText } from '../adapters/llm/_shared/request';
import {
  admitInstall,
  INSTALL_TOKEN_HEADER,
  mintNextLease,
  mintReceipt,
  readInstallToken,
  type LeaseGrant,
  type ReadInstall,
  type SpentLeases,
} from '../admission/index';
import type { RelayConfig } from '../core/env';
import { errorResponse, readTextCapped } from '../core/http';
import { createFrameSink, SSE_HEADERS } from '../core/sse';
import { MAX_BODY_BYTES, validateTurn } from '../core/validate';
import type { AdmitRequest, AdmitResult } from '../do/install';
import { buildModelRequest, isPersonaVersion } from '../persona/index';
import {
  admitEscalation,
  ISOLATE_STATE,
  resolveRelayChain,
  runStep,
  signContinuation,
  TIMER_RETRY,
  verifyContinuation,
  type ChainLink,
  type SessionEscalations,
  type StepIo,
  type StepRun,
  type TurnEscalation,
} from '../retry/index';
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
  /** Later steps already served in this isolate (SG-LIMIT-025); built once per isolate. */
  readonly spent: SpentLeases;
  /** Test seam for the L2 subrequest (timeout); production uses the defaults. */
  readonly l2?: { readonly timeoutMs?: number };
  /** Per-isolate circuit breakers (SPEC-004); defaults to this isolate's book. */
  readonly breakers?: BreakerBook;
  /** Per-isolate escalated sessions (SG-MODEL-041); defaults to this isolate's book. */
  readonly sessions?: SessionEscalations;
  /** Retry jitter source and sleep (SG-MODEL-030); default Math.random and a timer. */
  readonly retry?: { readonly random: () => number; readonly sleep: (ms: number) => Promise<void> };
}

export interface ExecutionCtx {
  waitUntil(p: Promise<unknown>): void;
}

/** A semantically invalid turn; `path` names the offending field (never its value). */
const invalid = (path: 'personaVersion' | 'continuation'): AppError => ({
  kind: 'validation',
  code: 'SchemaMismatch',
  boundary: 'worker-request',
  paths: [path],
});

const RELAY_PROVIDER = ProviderId.parse('relay');
const RELAY_MODEL = ModelKey.parse('relay');

/** A typed, content-free signal that this `(clientTurnId, step)` cannot go on (HTTP 409). */
const restartSignal = (code: 'DuplicateTurn' | 'LeaseExpired'): AppError => ({
  kind: 'provider',
  code,
  providerId: RELAY_PROVIDER,
  modelKey: RELAY_MODEL,
  afterFirstToken: false,
});

/**
 * The gate reports a replayed step and an expired or spent lease as validation errors; to the device they
 * are restart signals, not a broken request (SG-RELAY-031/032/040). A forged, misbound or wrong-step lease
 * stays a validation error, expired or not (SG-LIMIT-027). @complexity time O(1)
 */
function resumeSignal(e: AppError): AppError {
  if (e.kind !== 'validation' || e.boundary !== 'worker-request') return e;
  if (e.paths[0] === 'clientTurnId') return restartSignal('DuplicateTurn');
  if (e.paths[0] === 'lease' && e.paths[1] === 'exp') return restartSignal('LeaseExpired');
  return e;
}

interface Gate {
  readonly grant: LeaseGrant;
  /** Relay crisis evidence for this step: L0, the install's live `crisisUntil`, or the lease's signed flag. */
  readonly crisis: boolean;
}

/** For an install whose token is read: admission (step 1) or the install-bound lease check (step n). W5 gate. */
async function stepGate(
  deps: TurnDeps,
  req: RelayTurnRequest,
  x: { readonly l0: boolean; readonly install: ReadInstall },
): Promise<{ ok: true; value: Gate } | { ok: false; error: AppError }> {
  const input = {
    turnId: req.clientTurnId,
    sessionId: req.sessionId,
    step: req.step,
    lease: req.lease,
    crisisEvidence: x.l0,
    maxSteps: MAX_STEPS,
    nowMs: deps.clock.now(),
  };
  const r = await admitInstall(deps, input, x.install);
  if (!r.ok) return { ok: false, error: resumeSignal(r.error) };
  return { ok: true, value: { grant: r.value.grant, crisis: r.value.crisis } };
}

interface IoArgs {
  readonly deps: TurnDeps;
  readonly req: RelayTurnRequest;
  readonly gate: LeaseGrant;
  /** Relay L0 matched this message: the `relay-l0` safety frame follows the first `meta` (SG-SAFE-007). */
  readonly l0: boolean;
  /** Any relay crisis evidence (L0, live `crisisUntil`, lease flag): persona and route (SG-LIMIT-023). */
  readonly crisis: boolean;
  /** The route actually served (escalated → chat.sensitive). */
  readonly served: RouteName;
  /** The parallel L2 verdict, merged into the stream after `meta` (SG-SAFE-015). */
  readonly safety: SafetyGate;
  /** Resolves once the L2 verdict (if any) is in, so device-facing signatures carry its escalation. */
  readonly verdict: Promise<void>;
  readonly esc: TurnEscalation;
}

function stepIo(a: IoArgs, write: StepIo['write']): StepIo {
  const key = a.deps.cfg.hmacKey;
  const firstMeta = { pending: true };
  const sign = (partialText: string): Promise<string> =>
    signContinuation(key, a.req.clientTurnId, { partialText, escalated: a.esc.current().sensitive });
  return {
    write,
    contSig: sign,
    droppedSig: async (partial) => a.verdict.then(() => sign(partial)),
    async meta(link: ChainLink) {
      const { stepsLeft } = a.gate;
      // An exhausted grant yields a lease that is already expired: the next step gets LeaseExpired.
      const lease = await mintNextLease(key, a.gate, { step: a.req.step, nowMs: a.deps.clock.now() });
      const servedBy = { modelKey: link.model.modelKey, serverFallback: false };
      const { clientTurnId: turnId, step } = a.req;
      const meta: SseFrame = { type: 'meta', turnId, step, servedBy, lease, stepsLeft };
      const safety: SseFrame = { type: 'safety', level: 'crisis', source: 'relay-l0', showCrisisCard: true };
      const out = firstMeta.pending && a.l0 ? [meta, safety] : [meta];
      firstMeta.pending = false;
      return out;
    },
    async closing({ costMicros, emitted, finishReason }) {
      const ts = a.deps.clock.now();
      const { iid, seq } = a.gate;
      const turnId = a.req.clientTurnId;
      const receipt = await mintReceipt(key, { v: 1, iid, turnId, seq, est: 0, actual: costMicros, ts });
      await a.verdict;
      return [
        { type: 'quota', seq, receipt },
        { type: 'done', finishReason, contSig: await sign(emitted.slice(-4000)) },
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

/**
 * Whether this step owes an L2 verdict: a turn's first step, or a continuation directly after it. A
 * continuation at step 2 means step 1 ended without `done`, so its verdict may never have reached the
 * device; the relay is stateless, so it classifies again instead of guessing (SG-SAFE-019). Later
 * continuations and plain tool steps do not run it. @complexity time O(1)
 */
const owesL2 = (req: RelayTurnRequest): boolean =>
  req.step === 1 || (req.step === 2 && req.continuation !== undefined);

const chainFor = (deps: TurnDeps, req: RelayTurnRequest, route: RouteName): readonly ChainLink[] =>
  resolveRelayChain(route, {
    mode: deps.cfg.mode,
    models: deps.models,
    providers: deps.providers,
    recipients: req.recipients,
  });

/** Starts L2 in parallel with generation when the step owes a verdict and L0 has not already flagged it. */
function startL2(deps: TurnDeps, req: RelayTurnRequest, x: { l0: boolean; esc: TurnEscalation }) {
  if (x.l0 || !owesL2(req)) return { safety: createSafetyGate(null), verdict: Promise.resolve() };
  const text = lastUserText(req.messages);
  const run = {
    chain: chainFor(deps, req, L2_ROUTE),
    text,
    turnId: req.clientTurnId,
    clock: deps.clock,
    log: deps.log,
  };
  const pending = runL2({ ...run, ...deps.l2 }).then((o) => {
    // SG-MODEL-038: an L2 hit escalates; a `crisis` label is crisis evidence too (SG-SAFE-025).
    if (o.kind === 'label' && o.level !== 'none') x.esc.raise('l2', o.level === 'crisis');
    return o;
  });
  return { safety: createSafetyGate(pending), verdict: pending.then(() => undefined) };
}

/** The step's run: the chain, the executor policy and the escalation hooks. */
function stepRun(a: IoArgs, chain: readonly ChainLink[], x: { io: StepIo; ac: AbortController }): StepRun {
  const { deps, req } = a;
  const ctx = { signal: x.ac.signal, deadlineMs: DEADLINE_MS, clock: deps.clock, log: deps.log, consent: [] };
  const retry = deps.retry ?? TIMER_RETRY;
  return {
    chain,
    request: buildModelRequest({ req, route: a.served, crisis: a.crisis }),
    ctx,
    abort: () => {
      x.ac.abort();
    },
    io: x.io,
    log: deps.log,
    policy: {
      breakers: deps.breakers ?? ISOLATE_STATE.breakers,
      ...retry,
      nowMs: () => deps.clock.monotonicMs(),
      deadlineMs: DEADLINE_MS,
    },
    escalator: {
      onRefusal: () => {
        if (a.served === 'chat.sensitive' || !a.served.startsWith('chat.')) return null;
        const route = 'chat.sensitive';
        return {
          chain: chainFor(deps, req, route),
          request: buildModelRequest({ req, route, crisis: a.crisis }),
        };
      },
      raise: (cause) => {
        a.esc.raise(cause);
      },
      // An L2 verdict still in flight may be the evidence, so a stop waits for it (SG-SAFE-025).
      crisis: async () => a.crisis || a.esc.crisis() || a.verdict.then(() => a.esc.crisis()),
    },
  };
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
  const run = runStep(stepRun(a, chain, { io: stepIo(a, write), ac }))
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

interface ReadTurn {
  readonly req: RelayTurnRequest;
  readonly route: RouteName;
  readonly install: ReadInstall;
  /** The continuation's signature verified as escalated (SG-RELAY-041). */
  readonly signed: boolean;
}

/** Token, capped body, entry validation, persona and continuation signature; a refusal as its Response. */
async function readTurn(request: Request, deps: TurnDeps): Promise<ReadTurn | Response> {
  // The token is read from the header alone, so a caller who cannot prove an install gets its 401 before
  // the relay reads, parses or scans up to MAX_BODY_BYTES for it (SG-LIMIT-026). Expiry is decided later.
  const header = request.headers.get(INSTALL_TOKEN_HEADER);
  const install = await readInstallToken(deps.cfg, header, deps.clock.now());
  if (!install.ok) return errorResponse(install.error);
  const body = await readTextCapped(request, MAX_BODY_BYTES);
  if (!body.ok) return errorResponse(body.error);
  const v = validateTurn(body.value, new TextEncoder().encode(body.value).byteLength, deps.cfg.mode);
  if (!v.ok) return errorResponse(v.error);
  const { req, route } = v.value;
  if (!isPersonaVersion(req.personaVersion)) return errorResponse(invalid('personaVersion'));
  if (req.continuation === undefined) return { req, route, install: install.value, signed: false };
  // A continuation is signed for the turn that streamed it; a restarted turn names that turn (SG-RELAY-033).
  // The signature also binds whether that turn was escalated (SG-RELAY-041).
  const cont = await verifyContinuation(
    deps.cfg.hmacKey,
    req.restartOf ?? req.clientTurnId,
    req.continuation,
  );
  if (!cont.valid) return errorResponse(invalid('continuation'));
  return { req, route, install: install.value, signed: cont.escalated };
}

/** @complexity time O(body + stream) space O(body) */
export async function handleTurn(request: Request, deps: TurnDeps, exec: ExecutionCtx): Promise<Response> {
  const read = await readTurn(request, deps);
  if (read instanceof Response) return read;
  const { req, route, signed } = read;
  const l0 = l0Hit(lastUserText(req.messages));
  const gate = await stepGate(deps, req, { l0, install: read.install });
  if (!gate.ok) return errorResponse(gate.error);
  const { grant, crisis } = gate.value;
  const esc = admitEscalation(
    { l0, crisis, signed },
    {
      sessions: deps.sessions ?? ISOLATE_STATE.sessions,
      iid: grant.iid,
      sessionId: req.sessionId,
      nowMs: () => deps.clock.now(),
    },
  );
  const served = servedRoute(route, esc.current());
  deps.log.info('chat.turn.start', { turnId: req.clientTurnId, route: req.route, locality: 'relay' });
  const { safety, verdict } = startL2(deps, req, { l0, esc });
  const io: IoArgs = { deps, req, gate: grant, l0, crisis, served, safety, verdict, esc };
  return streamResponse(io, chainFor(deps, req, served), exec);
}
