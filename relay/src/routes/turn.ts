/**
 * POST /v1/turn (owner W3; M0 by O). One model step (06 §5.1, §5.3):
 *   install-token read (Authorization: Bearer; a missing, malformed, forged or wrong-audience token is
 *   answered 401 here, before the body is read, SG-LIMIT-026) →
 *   capped read → zod entry validation → persona + continuation checks → relay L0 (crisis evidence) →
 *   the W5 gate `admitInstall`: token expiry against that evidence, then
 *   step 1: InstallDO.admit (pools, session grace, one row) | step n: lease check and InstallDO.claim,
 *   each step served once wherever a replay lands (SG-RELAY-040, SPEC-006 SG-LIMIT-028) →
 *   chain resolution → streamed SSE: meta(lease) [safety] delta… [tool_call…] usage quota(receipt) done →
 *   after the stream, in waitUntil: InstallDO.settle with what the step used, L2 included (SG-LIMIT-010).
 * A gate refusal opens no stream: 401 for the token (SPEC-006 SG-LIMIT-017/018), and 409 with a typed
 * restart signal when this `(clientTurnId, step)` cannot go on (SG-RELAY-031/032). An empty pool at a turn
 * boundary is not a refusal: the answer is the soft landing, HTTP 200 with one typed frame (SG-LIMIT-007).
 * In parallel with generation (step 1, or a continuation directly after it; no L0 hit): the L2 classifier
 * subrequest on the internal `safety.classify` route; a positive verdict adds a `relay-l2` safety frame
 * (SPEC-008 SG-SAFE-015, SG-SAFE-019).
 */
import {
  ModelKey,
  ProviderId,
  ROUTES,
  type ProviderKind,
  type RelayTurnRequest,
  type RouteName,
  type SseFrame,
} from '@slowglass/contracts';
import {
  Defect,
  err,
  type AppError,
  type Clock,
  type Logger,
  type ModelProvider,
  type ProviderModel,
  type Result,
} from '@slowglass/core';
import { lastUserText } from '../adapters/llm/_shared/request';
import {
  admitInstall,
  chargedMicros,
  estimateStepMicros,
  INSTALL_TOKEN_HEADER,
  metered,
  mintNextLease,
  mintReceipt,
  readInstallToken,
  gateRefusal,
  settleServedStep,
  stepCostMicros,
  UsageMeter,
  withWindDown,
  type AdmissionDeps,
  type LeaseGrant,
  type ReadInstall,
  type SettleDeps,
  type StepGrant,
} from '../admission/index';
import type { RelayConfig } from '../core/env';
import { errorResponse, readTextCapped } from '../core/http';
import { createFrameSink, SSE_HEADERS } from '../core/sse';
import { contSig, verifyContSig } from '../core/tokens';
import { MAX_BODY_BYTES, validateTurn } from '../core/validate';
import { buildModelRequest, isPersonaVersion } from '../persona/index';
import { resolveRelayChain, runStep, servedRoute, type ChainLink, type StepIo } from '../retry/index';
import { createSafetyGate, l0Hit, L2_ROUTE, runL2, type L2Outcome, type SafetyGate } from '../safety/index';

/** Steps per turn (tool loop) reserved by one admit. */
export const MAX_STEPS = 4;
const DEADLINE_MS = 120_000;

/**
 * `admit` (step 1) and `claim` (later steps, SPEC-006 SG-LIMIT-028) are the gate's InstallDO calls; `settle`
 * runs after the stream (SG-LIMIT-010); `spent` is this isolate's served-lease set (SG-LIMIT-025).
 */
export interface TurnDeps
  extends Pick<AdmissionDeps, 'admit' | 'claim' | 'spent'>, Pick<SettleDeps, 'settle'> {
  readonly cfg: RelayConfig;
  readonly models: readonly ProviderModel[];
  readonly providers: ReadonlyMap<ProviderKind, ModelProvider>;
  readonly log: Logger;
  readonly clock: Clock;
  /** Test seam for the L2 subrequest (timeout); production uses the defaults. */
  readonly l2?: { readonly timeoutMs?: number };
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

/** A typed, content-free signal that this `(clientTurnId, step)` cannot go on (HTTP 409). */
const restartSignal = (code: 'DuplicateTurn' | 'LeaseExpired'): AppError => ({
  kind: 'provider',
  code,
  providerId: ProviderId.parse('relay'),
  modelKey: ModelKey.parse('relay'),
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

/** For an install whose token is read: admission (step 1) or the install-bound lease check (step n). W5 gate. */
async function stepGate(
  deps: TurnDeps,
  req: RelayTurnRequest,
  x: { readonly l0: boolean; readonly install: ReadInstall; readonly estMicros: number },
): Promise<Result<StepGrant, AppError>> {
  const input = {
    turnId: req.clientTurnId,
    sessionId: req.sessionId,
    step: req.step,
    lease: req.lease,
    crisisEvidence: x.l0,
    maxSteps: MAX_STEPS,
    estMicros: x.estMicros,
    restartOf: req.restartOf, // the turn this one restarts: admitted once on it (SG-LIMIT-041)
    nowMs: deps.clock.now(),
  };
  const r = await admitInstall(deps, input, x.install);
  return r.ok ? r : err(resumeSignal(r.error));
}

/** The L2 classifier run of one step: its stream gate, its verdict and what it cost. */
interface L2Step {
  readonly gate: SafetyGate;
  readonly outcome: Promise<L2Outcome> | null;
  readonly meter: UsageMeter;
}

interface IoArgs {
  readonly deps: TurnDeps;
  readonly req: RelayTurnRequest;
  readonly gate: LeaseGrant;
  /** Relay L0 matched this message: the `relay-l0` safety frame follows the first `meta` (SG-SAFE-007). */
  readonly l0: boolean;
  /** Any relay crisis evidence (L0, live `crisisUntil`, lease flag): persona and route (SG-LIMIT-023). */
  readonly crisis: boolean;
  /** The route actually served (relay-evidenced crisis → chat.sensitive). */
  readonly served: RouteName;
  /** The parallel L2 verdict, merged into the stream after `meta` (SG-SAFE-015), and its cost. */
  readonly l2: L2Step;
  /** From the gate: the tier, the wind-down flag and what the step holds until it is settled. */
  readonly pool: Pick<StepGrant, 'tier' | 'windDown' | 'holdMicros'>;
  /** Counts what this step's generation used, for settlement. */
  readonly meter: UsageMeter;
  /** Size of the request body: the input side of a cost estimate when no usage report arrives. */
  readonly inputChars: number;
}

function stepIo(a: IoArgs, write: StepIo['write']): StepIo {
  const key = a.deps.cfg.hmacKey;
  const firstMeta = { pending: true };
  return {
    write,
    contSig: (partial) => contSig(key, a.req.clientTurnId, partial),
    async meta(link: ChainLink) {
      const { stepsLeft } = a.gate;
      // An exhausted grant yields a lease that is already expired: the next step gets LeaseExpired.
      const lease = await mintNextLease(key, a.gate, { step: a.req.step, nowMs: a.deps.clock.now() });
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
      const out = firstMeta.pending && a.l0 ? [meta, safety] : [meta];
      firstMeta.pending = false;
      return out;
    },
    async closing({ emitted, finishReason }) {
      const ts = a.deps.clock.now();
      // The receipt states what settlement will charge: every link of the chain, metered per call.
      const receipt = await mintReceipt(key, {
        v: 1,
        iid: a.gate.iid,
        turnId: a.req.clientTurnId,
        seq: a.gate.seq,
        est: a.pool.holdMicros,
        actual: chargedMicros(stepCostMicros(a.meter, { caps: undefined, inputChars: a.inputChars })),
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

/**
 * Whether this step owes an L2 verdict: a turn's first step, or a continuation directly after it. A
 * continuation at step 2 means step 1 ended without `done`, so its verdict may never have reached the
 * device; the relay is stateless, so it classifies again instead of guessing (SG-SAFE-019). Later
 * continuations and plain tool steps do not run it. @complexity time O(1)
 */
const owesL2 = (req: RelayTurnRequest): boolean =>
  req.step === 1 || (req.step === 2 && req.continuation !== undefined);

/** Starts L2 in parallel with generation when the step owes a verdict and L0 has not already flagged it. */
function startL2(deps: TurnDeps, req: RelayTurnRequest, l0: boolean): L2Step {
  const meter = new UsageMeter();
  if (l0 || !owesL2(req)) return { gate: createSafetyGate(null), outcome: null, meter };
  const chain = resolveRelayChain(L2_ROUTE, {
    mode: deps.cfg.mode,
    models: deps.models,
    providers: deps.providers,
    recipients: req.recipients,
  });
  const text = lastUserText(req.messages);
  const outcome = runL2({
    chain: metered(chain, meter),
    text,
    turnId: req.clientTurnId,
    clock: deps.clock,
    log: deps.log,
    ...deps.l2,
  });
  return { gate: createSafetyGate(outcome), outcome, meter };
}

/**
 * Settles the step once its stream and its L2 call are over (SPEC-006 SG-LIMIT-010): what generation used
 * leaves the install's pool (the safety bucket for a crisis turn) and what L2 used leaves the safety
 * bucket. Runs in `waitUntil`, after the response; never rejects.
 */
async function settle(a: IoArgs, chain: readonly ChainLink[]): Promise<void> {
  const l2 = a.l2.outcome === null ? null : await a.l2.outcome;
  const caps = chain[0]?.model.caps;
  await settleServedStep(a.deps, {
    iid: a.gate.iid,
    tier: a.pool.tier,
    turnId: a.req.clientTurnId,
    step: a.req.step,
    micros: stepCostMicros(a.meter, { caps, inputChars: a.inputChars }),
    l2Micros: a.l2.meter.costMicros,
    crisis: a.crisis,
    l2Crisis: l2?.kind === 'label' && l2.level === 'crisis',
    nowMs: a.deps.clock.now(),
  });
}

function streamResponse(a: IoArgs, chain: readonly ChainLink[], exec: ExecutionCtx): Response {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const sink = createFrameSink(writable, { nowMs: () => a.deps.clock.monotonicMs() });
  const ac = new AbortController();
  const write = withSafety(a.l2.gate, (f) =>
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
    chain: metered(chain, a.meter),
    request: buildModelRequest({
      req: withWindDown(a.req, a.pool.windDown),
      route: a.served,
      crisis: a.crisis,
    }),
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
    .catch(() => undefined) // close/abort after the client left: nothing more to do
    .then(() => settle(a, chain));
  exec.waitUntil(run);
  return new Response(readable, { headers: SSE_HEADERS });
}

interface ValidStep {
  readonly req: RelayTurnRequest;
  readonly route: RouteName;
  readonly l0: boolean;
  readonly install: ReadInstall;
  readonly inputChars: number;
}

/** A validated step: the W5 gate, then the stream. @complexity time O(chain + stream) */
async function serveStep(deps: TurnDeps, v: ValidStep, exec: ExecutionCtx): Promise<Response> {
  const { req, route, l0, inputChars } = v;
  const chainFor = (r: RouteName): readonly ChainLink[] =>
    resolveRelayChain(r, {
      mode: deps.cfg.mode,
      models: deps.models,
      providers: deps.providers,
      recipients: req.recipients,
    });
  const planned = servedRoute(route, l0);
  const estMicros = estimateStepMicros({
    caps: chainFor(planned)[0]?.model.caps,
    inputChars,
    maxOutputTokens: ROUTES[planned].maxOut,
  });
  const gate = await stepGate(deps, req, { l0, install: v.install, estMicros });
  if (!gate.ok) return gateRefusal(gate.error, deps.clock.now());
  const { grant, crisis } = gate.value;
  const served = servedRoute(route, crisis);
  deps.log.info('chat.turn.start', { turnId: req.clientTurnId, route: req.route, locality: 'relay' });
  const l2 = startL2(deps, req, l0);
  const meter = new UsageMeter();
  const io: IoArgs = { deps, req, gate: grant, l0, crisis, served, l2, meter, inputChars, pool: gate.value };
  return streamResponse(io, chainFor(served), exec);
}

/** @complexity time O(body + stream) space O(body) */
export async function handleTurn(request: Request, deps: TurnDeps, exec: ExecutionCtx): Promise<Response> {
  // The token is read from the header alone, so a caller who cannot prove an install gets its 401 before
  // the relay reads, parses or scans up to MAX_BODY_BYTES for it (SG-LIMIT-026). Expiry is decided later.
  const install = await readInstallToken(
    deps.cfg,
    request.headers.get(INSTALL_TOKEN_HEADER),
    deps.clock.now(),
  );
  if (!install.ok) return errorResponse(install.error);
  const body = await readTextCapped(request, MAX_BODY_BYTES);
  if (!body.ok) return errorResponse(body.error);
  const v = validateTurn(body.value, new TextEncoder().encode(body.value).byteLength, deps.cfg.mode);
  if (!v.ok) return errorResponse(v.error);
  const { req, route } = v.value;
  if (!isPersonaVersion(req.personaVersion)) return errorResponse(invalid('personaVersion'));
  // A continuation is signed for the turn that streamed it; a restarted turn names that turn (SG-RELAY-033).
  const signedFor = req.restartOf ?? req.clientTurnId;
  if (req.continuation !== undefined && !(await verifyContSig(deps.cfg.hmacKey, signedFor, req.continuation)))
    return errorResponse(invalid('continuation'));
  const l0 = l0Hit(lastUserText(req.messages));
  return serveStep(deps, { req, route, l0, install: install.value, inputChars: body.value.length }, exec);
}
