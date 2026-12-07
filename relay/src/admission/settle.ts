/**
 * Settlement of a served step and the soft-landing answer (06 §5.3; SPEC-006; owner W5).
 *
 * The relay settles every step itself, after the stream, with one InstallDO call in `ctx.waitUntil`: the
 * real cost (tokens used, and the L2 classifier subrequest) leaves the pool and the step's hold ends. It
 * never waits for the device to hand a receipt back, so a lost receipt, a closed app or a dropped stream
 * can neither overcharge a person nor skip a debit (SG-LIMIT-010, SPEC-006/P2).
 *
 * Cost is read at the model port: `meteredProvider` wraps a chain link's provider and counts its `usage`
 * events and emitted characters. A step that ended without a usage report (the client left, the upstream
 * dropped) is charged for its input and the text it had produced, so leaving early is never free; a step
 * whose model failed before any text costs nothing.
 */
import { SseFrame, type Capabilities, type InstallTier, type RelayTurnRequest } from '@slowglass/contracts';
import {
  fromPromise,
  type AppError,
  type DomainError,
  type Logger,
  type ModelEvent,
  type ModelProvider,
  type ModelRequest,
} from '@slowglass/core';
import { RELAY_LIMITS } from '../../config/limits';
import { errorResponse } from '../core/http';
import { SSE_HEADERS } from '../core/sse';
import { estimateEmittedMicros, type SettleRequest, type SettleResult } from './bucket/index';

type Caps = Pick<Capabilities, 'price' | 'tokenizer'> | undefined;

/** What one model call used. A fallback chain makes several calls in one step; each is metered alone. */
export class CallUse {
  micros = 0;
  chars = 0;
  /** A `usage` event arrived (false when the stream was cut before its usage report). */
  reported = false;
  /** The call finished or failed by itself (false: the client left, or the step was cancelled). */
  ended = false;
  /** The price of the model that served the call, when its provider names it. */
  readonly caps: Caps;
  /** Size of the request this call sent (system and message text), for a cost estimate; 0 when unknown. */
  readonly inputChars: number;

  constructor(caps: Caps, inputChars = 0) {
    this.caps = caps;
    this.inputChars = inputChars;
  }

  /** @complexity time O(1) per event */
  observe(ev: ModelEvent): void {
    if (ev.type === 'usage') {
      this.micros += ev.costMicros;
      this.reported = true;
    } else if (ev.type === 'text_delta') this.chars += ev.text.length;
    else if (ev.type === 'finish') this.ended = true;
    else if (ev.type === 'error' && ev.error.kind !== 'cancelled') this.ended = true;
  }
}

/**
 * What one step's model calls used, counted as their events pass. One per step (and one for its L2 call);
 * the links of a fallback chain share it, one `CallUse` per call, so a link that streamed text and then
 * failed without a usage report is still charged when a later link reports (SG-LIMIT-033).
 * Data structure: an array of at most one entry per chain link (≤ 5).
 */
export class UsageMeter {
  private readonly uses: CallUse[] = [];

  /** A model call started; `caps` is the price of the model that serves it, `inputChars` what it was sent. */
  call(caps?: Caps, inputChars = 0): CallUse {
    const use = new CallUse(caps, inputChars);
    this.uses.push(use);
    return use;
  }

  /** Counts an event of the latest call. @complexity time O(1) per event */
  observe(ev: ModelEvent): void {
    this.uses.at(-1)?.observe(ev);
  }

  get calls(): readonly CallUse[] {
    return this.uses;
  }

  /** Cost the adapters reported, in micro-dollars, over every call. */
  get costMicros(): number {
    return this.uses.reduce((sum, u) => sum + u.micros, 0);
  }

  get emittedChars(): number {
    return this.uses.reduce((sum, u) => sum + u.chars, 0);
  }

  /** Whether any model was called at all. */
  get called(): boolean {
    return this.uses.length > 0;
  }

  /** Whether any `usage` event arrived. */
  get reported(): boolean {
    return this.uses.some((u) => u.reported);
  }

  /** A call that neither finished nor failed by itself: the client left, or the step was cancelled. */
  get abandoned(): boolean {
    return this.uses.some((u) => !u.ended);
  }
}

async function* tap(events: AsyncIterable<ModelEvent>, use: CallUse): AsyncGenerator<ModelEvent> {
  for await (const ev of events) {
    use.observe(ev);
    yield ev;
  }
}

/** The text a model call is sent: its system segments and message text. @complexity time O(parts) */
function requestChars(req: ModelRequest): number {
  const system = req.system.reduce((n, seg) => n + seg.text.length, 0);
  const parts = req.messages.flatMap((m) => m.parts);
  return parts.reduce((n, part) => n + (part.type === 'text' ? part.text.length : 0), system);
}

/**
 * The same provider, with every event also counted by `meter`. Adds no await and changes no event.
 * @complexity time O(1) per event space O(1)
 */
function meteredProvider(provider: ModelProvider, meter: UsageMeter): ModelProvider {
  return {
    kind: provider.kind,
    capabilities: (model) => provider.capabilities(model),
    stream: (model, req, ctx) =>
      tap(provider.stream(model, req, ctx), meter.call(provider.capabilities(model), requestChars(req))),
  };
}

/** The same chain with every model call counted by `meter`. @complexity time O(chain) */
export const metered = <L extends { readonly provider: ModelProvider }>(
  chain: readonly L[],
  meter: UsageMeter,
): readonly L[] => chain.map((link) => ({ ...link, provider: meteredProvider(link.provider, meter) }));

/** The least a served step costs its pool (config), applied to receipts and settlement alike. */
export const chargedMicros = (micros: number): number =>
  Math.max(RELAY_LIMITS.minStepMicros, Math.ceil(micros));

/**
 * What a step's generation costs its pool: the sum over its model calls (the links of a fallback chain).
 *   a call that failed by itself before any text → 0 (a failed reply is free);
 *   a call with a usage report → that cost;
 *   a call that produced text, or was abandoned, without a usage report → an estimate from the input and
 *   the text it produced at that model's price, so leaving early is never free.
 * Anything served is at least the configured floor, applied once per step. `caps` prices a call whose
 * provider did not name its model's capabilities.
 * @complexity time O(calls), calls ≤ chain length (≤ 5)
 */
export function stepCostMicros(
  meter: UsageMeter,
  x: { readonly caps: Caps; readonly inputChars: number },
): number {
  let served = false;
  let total = 0;
  for (const use of meter.calls) {
    if (!use.reported && use.chars === 0 && use.ended) continue;
    served = true;
    if (use.reported) total += use.micros;
    else {
      const caps = use.caps ?? x.caps;
      total += Math.max(
        use.micros,
        estimateEmittedMicros({ caps, inputChars: x.inputChars, emittedChars: use.chars }),
      );
    }
  }
  return served ? chargedMicros(total) : 0;
}

/**
 * What a step's L2 classifier calls cost the safety bucket (SG-LIMIT-042): the sum over the calls of its
 * chain walk, by the same rule as generation (SG-LIMIT-033), so a classifier that times out or drops is
 * never free to the install while the provider still bills its input:
 *   a call with a usage report → that cost;
 *   a call that failed by itself before any text → 0;
 *   a call cut off (the classifier timeout aborts it) or failed after text, without a usage report → an
 *   estimate from the request it was sent and the text it produced, at that model's price.
 * No per-step floor: the floor belongs to the served reply, and an unpriced classifier costs nothing.
 * @complexity time O(calls), calls ≤ chain length (≤ 5)
 */
export function l2CostMicros(meter: UsageMeter): number {
  let total = 0;
  for (const use of meter.calls) {
    if (use.reported) total += use.micros;
    else if (use.chars > 0 || !use.ended)
      total += estimateEmittedMicros({ caps: use.caps, inputChars: use.inputChars, emittedChars: use.chars });
  }
  return Math.ceil(total);
}

export interface SettleDeps {
  /** One RPC to the InstallDO named `installName` (composition root: `env.INSTALL.getByName(name).settle`). */
  readonly settle: (installName: string, req: SettleRequest) => Promise<SettleResult>;
  readonly log: Logger;
}

export interface ServedStep {
  readonly iid: string;
  readonly tier: InstallTier;
  readonly turnId: string;
  readonly step: number;
  /** From `stepCostMicros`: 0 when nothing was served. */
  readonly micros: number;
  readonly l2Micros: number;
  readonly crisis: boolean;
  readonly l2Crisis: boolean;
  readonly nowMs: number;
}

const settleFailed: AppError = { kind: 'network', code: 'HttpStatus', status: 503 };

/**
 * Settles one served step. Never rejects: a failure is logged as kind + code only, and the step's hold
 * lapses by itself (`holdTtlMs`), so an unreachable InstallDO never blocks or fails a reply.
 * @complexity time O(K) in the DO; 1 DO call, 1 row write
 */
export async function settleServedStep(deps: SettleDeps, s: ServedStep): Promise<void> {
  const { iid, ...req } = s;
  const r = await fromPromise(
    () => deps.settle(iid, req),
    () => settleFailed,
  );
  if (!r.ok) deps.log.error(r.error);
}

/** The request Hollis sees: a session past its allowance gets the wind-down note (SG-LIMIT-006). */
export function withWindDown(req: RelayTurnRequest, windDown: boolean): RelayTurnRequest {
  const notes = req.operatorNotes ?? [];
  if (!windDown || notes.some((n) => n.kind === 'session_wind_down')) return req;
  return { ...req, operatorNotes: [...notes, { kind: 'session_wind_down' }] };
}

/** A gate refusal: the soft landing for an empty pool (never an error), else `{kind, code}` and no stream. */
export const gateRefusal = (e: AppError, nowMs: number): Response =>
  e.kind === 'domain' && e.code === 'AllowanceDeferred' ? softLandingResponse(e, nowMs) : errorResponse(e);

/**
 * The soft landing (SG-LIMIT-007): not a transport error and not a provider error. HTTP 200 with one
 * terminal frame, `domain/AllowanceDeferred` and the time until the pool is back. It carries no words: the
 * device shows its own card (LIM-01 / LIM-03) with the plain 988 / 741741 line and keeps what was typed.
 * @complexity time O(1) space O(1)
 */
function softLandingResponse(e: DomainError, nowMs: number): Response {
  const frame = SseFrame.parse({
    type: 'error',
    kind: 'domain',
    code: e.code,
    afterFirstToken: false,
    retryAfterMs: Math.max(0, (e.retryAt ?? nowMs) - nowMs),
  });
  return new Response(`data: ${JSON.stringify(frame)}\n\n`, { headers: SSE_HEADERS });
}
