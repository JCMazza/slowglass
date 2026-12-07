/**
 * POST /v1/turn (owner W3; M0 by O). One model step (06 §5.1, §5.3, §5.5):
 *   install-token read (Authorization: Bearer; a missing, malformed, forged or wrong-audience token is
 *   answered 401 here, before the body is read, SG-LIMIT-026) →
 *   capped read → zod entry validation → persona + continuation checks (the signature also says whether
 *   the turn was escalated, SG-RELAY-041) → relay L0 (crisis evidence) →
 *   the W5 gate `admitInstall`: token expiry against that evidence, then
 *   step 1: InstallDO.admit (pools, session grace, one row) | step n: lease check and InstallDO.claim,
 *   each step served once wherever a replay lands (SG-RELAY-040, SPEC-006 SG-LIMIT-028) →
 *   routing: sticky, escalate-only (SPEC-004 SG-MODEL-038..041) → chain resolution →
 *   streamed SSE: meta(lease) [safety] delta… [tool_call…] usage quota(receipt) done, through the
 *   executor (breakers, retries, fallback, continuation) and the output-side check (SPEC-008) →
 *   after the stream, in waitUntil: InstallDO.settle with what every model call of the step used (fallback
 *   links, retries, the refusal escalation's second call), L2 included (SG-LIMIT-010, SG-LIMIT-033).
 * A gate refusal opens no stream: 401 for the token (SPEC-006 SG-LIMIT-017/018), and 409 with a typed
 * restart signal when this `(clientTurnId, step)` cannot go on (SG-RELAY-031/032). An empty pool at a turn
 * boundary is not a refusal: the answer is the soft landing, HTTP 200 with one typed frame (SG-LIMIT-007).
 * In parallel with generation (step 1, or a continuation directly after it; no L0 hit): the L2 classifier
 * subrequest on the internal `safety.classify` route; a positive verdict adds a `relay-l2` safety frame
 * (SPEC-008 SG-SAFE-015, SG-SAFE-019) and escalates the session.
 */
import {
  ROUTES,
  type ProviderKind,
  type RelayTurnRequest,
  type RouteName,
  type SseFrame,
} from '@slowglass/contracts';
import {
  Defect,
  escalate,
  NOT_ESCALATED,
  servedRoute,
  type BreakerBook,
  type Clock,
  type Logger,
  type ModelProvider,
  type ProviderModel,
} from '@slowglass/core';
import { lastUserText } from '../adapters/llm/_shared/request';
import {
  chargedMicros,
  estimateStepMicros,
  metered,
  mintNextLease,
  mintReceipt,
  gateRefusal,
  l2CostMicros,
  settleServedStep,
  stepCostMicros,
  UsageMeter,
  withWindDown,
  type AdmissionDeps,
  type LeaseGrant,
  type SettleDeps,
  type StepGrant,
} from '../admission/index';
import type { RelayConfig } from '../core/env';
import { createFrameSink, SSE_HEADERS } from '../core/sse';
import { buildModelRequest } from '../persona/index';
import {
  admitEscalation,
  ISOLATE_STATE,
  resolveRelayChain,
  runStep,
  signContinuation,
  TIMER_RETRY,
  type ChainLink,
  type SessionEscalations,
  type StepIo,
  type StepRun,
  type TurnEscalation,
} from '../retry/index';
import { readTurn, stepGate } from './turn-entry';
import { createSafetyGate, l0Hit, L2_ROUTE, runL2, type L2Outcome, type SafetyGate } from '../safety/index';

export { MAX_STEPS } from './turn-entry';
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

/** The L2 classifier run of one step: its stream gate, its verdict and what it cost. */
interface L2Step {
  readonly gate: SafetyGate;
  /** The verdict, for settlement; null when the step owes none. */
  readonly outcome: Promise<L2Outcome> | null;
  /** Resolves once the verdict (if any) is in, so device-facing signatures carry its escalation. */
  readonly verdict: Promise<void>;
  readonly meter: UsageMeter;
}

interface IoArgs {
  readonly deps: TurnDeps;
  readonly req: RelayTurnRequest;
  readonly gate: LeaseGrant;
  /** Relay L0 matched this message: the `relay-l0` safety frame follows the first `meta` (SG-SAFE-007). */
  readonly l0: boolean;
  /**
   * Any relay crisis evidence (L0, the lease flag, the install's live `crisisUntil` as read at admit or
   * at a later step's claim): persona and route (SG-LIMIT-023).
   */
  readonly crisis: boolean;
  /** The route actually served (escalated → chat.sensitive). */
  readonly served: RouteName;
  /** The parallel L2 run: its verdict, merged into the stream after `meta` (SG-SAFE-015), and its cost. */
  readonly l2: L2Step;
  /** Sticky, escalate-only routing state of the turn (SPEC-004); also signed into continuations. */
  readonly esc: TurnEscalation;
  /** From the gate: the tier, the wind-down flag and what the step holds until it is settled. */
  readonly pool: Pick<StepGrant, 'tier' | 'windDown' | 'holdMicros'>;
  /** Counts what this step's generation used, per model call, for settlement (SG-LIMIT-033). */
  readonly meter: UsageMeter;
  /** Size of the request body: the input side of a cost estimate when no usage report arrives. */
  readonly inputChars: number;
}

function stepIo(a: IoArgs, write: StepIo['write']): StepIo {
  const key = a.deps.cfg.hmacKey;
  const firstMeta = { pending: true };
  const sign = (partialText: string): Promise<string> =>
    signContinuation(key, a.req.clientTurnId, { partialText, escalated: a.esc.current().sensitive });
  return {
    write,
    contSig: sign,
    droppedSig: async (partial) => a.l2.verdict.then(() => sign(partial)),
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
    async closing({ emitted, finishReason }) {
      const ts = a.deps.clock.now();
      const { iid, seq } = a.gate;
      // The receipt states what settlement will charge: every model call of the step, metered per call.
      const receipt = await mintReceipt(key, {
        v: 1,
        iid,
        turnId: a.req.clientTurnId,
        seq,
        est: a.pool.holdMicros,
        actual: chargedMicros(stepCostMicros(a.meter, { caps: undefined, inputChars: a.inputChars })),
        ts,
      });
      await a.l2.verdict;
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
function startL2(deps: TurnDeps, req: RelayTurnRequest, x: { l0: boolean; esc: TurnEscalation }): L2Step {
  const meter = new UsageMeter();
  if (x.l0 || !owesL2(req))
    return { gate: createSafetyGate(null), outcome: null, verdict: Promise.resolve(), meter };
  const text = lastUserText(req.messages);
  const run = {
    chain: metered(chainFor(deps, req, L2_ROUTE), meter),
    text,
    turnId: req.clientTurnId,
    clock: deps.clock,
    log: deps.log,
  };
  const outcome = runL2({ ...run, ...deps.l2 }).then((o) => {
    // SG-MODEL-038: an L2 hit escalates; a `crisis` label is crisis evidence too (SG-SAFE-025).
    if (o.kind === 'label' && o.level !== 'none') x.esc.raise('l2', o.level === 'crisis');
    return o;
  });
  return { gate: createSafetyGate(outcome), outcome, verdict: outcome.then(() => undefined), meter };
}

/**
 * Settles the step once its stream and its L2 call are over (SPEC-006 SG-LIMIT-010): what generation used
 * leaves the install's pool (the safety bucket for a turn admitted on crisis evidence) and what L2 used
 * leaves the safety bucket, estimated when a classifier call ended without a usage report (SG-LIMIT-042).
 * An L2 `crisis` label renews the install's `crisisUntil` (SG-LIMIT-023), the
 * same label that is crisis evidence for the closing line (SG-SAFE-025). Runs in `waitUntil`, after the
 * response; never rejects.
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
    l2Micros: l2CostMicros(a.l2.meter),
    crisis: a.crisis,
    l2Crisis: l2?.kind === 'label' && l2.level === 'crisis',
    nowMs: a.deps.clock.now(),
  });
}

/**
 * The step's run: the chain, the executor policy and the escalation hooks. Every chain the executor can
 * call, the refusal escalation's included, is metered by the step's one meter (SG-LIMIT-033).
 */
function stepRun(a: IoArgs, chain: readonly ChainLink[], x: { io: StepIo; ac: AbortController }): StepRun {
  const { deps } = a;
  // A session past its allowance gets the wind-down note on every request of the step (SG-LIMIT-006).
  const req = withWindDown(a.req, a.pool.windDown);
  const ctx = { signal: x.ac.signal, deadlineMs: DEADLINE_MS, clock: deps.clock, log: deps.log, consent: [] };
  const retry = deps.retry ?? TIMER_RETRY;
  return {
    chain: metered(chain, a.meter),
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
          chain: metered(chainFor(deps, req, route), a.meter),
          request: buildModelRequest({ req, route, crisis: a.crisis }),
        };
      },
      raise: (cause) => {
        a.esc.raise(cause);
      },
      // An L2 verdict still in flight may be the evidence, so a stop waits for it (SG-SAFE-025).
      crisis: async () => a.crisis || a.esc.crisis() || a.l2.verdict.then(() => a.esc.crisis()),
    },
  };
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
    .catch(() => undefined) // close/abort after the client left: nothing more to do
    .then(() => settle(a, chain));
  exec.waitUntil(run);
  return new Response(readable, { headers: SSE_HEADERS });
}

/** @complexity time O(body + stream) space O(body) */
export async function handleTurn(request: Request, deps: TurnDeps, exec: ExecutionCtx): Promise<Response> {
  const read = await readTurn(request, deps);
  if (read instanceof Response) return read;
  const { req, route, signed, inputChars } = read;
  const l0 = l0Hit(lastUserText(req.messages));
  // The hold is estimated on the route the relay already knows it will serve (L0, a signed escalation).
  const planned = servedRoute(route, escalate(NOT_ESCALATED, l0 ? 'l0' : signed ? 'signed' : null));
  const estMicros = estimateStepMicros({
    caps: chainFor(deps, req, planned)[0]?.model.caps,
    inputChars,
    maxOutputTokens: ROUTES[planned].maxOut,
  });
  // The gate answers before any model call: refusals, the soft landing and the in-flight cap open no L2
  // or generation call (SG-LIMIT-007, SG-LIMIT-039).
  const gate = await stepGate(deps, req, { l0, install: read.install, estMicros });
  if (!gate.ok) return gateRefusal(gate.error, deps.clock.now());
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
  const l2 = startL2(deps, req, { l0, esc });
  const meter = new UsageMeter();
  const io: IoArgs = {
    deps,
    req,
    gate: grant,
    l0,
    crisis,
    served,
    l2,
    esc,
    meter,
    inputChars,
    pool: gate.value,
  };
  return streamResponse(io, chainFor(deps, req, served), exec);
}
