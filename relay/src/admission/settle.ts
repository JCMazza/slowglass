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
} from '@slowglass/core';
import { RELAY_LIMITS } from '../../config/limits';
import { errorResponse } from '../core/http';
import { SSE_HEADERS } from '../core/sse';
import { estimateEmittedMicros, type SettleRequest, type SettleResult } from './bucket/index';

/**
 * What one step's model calls used, counted as their events pass. One per step (and one for its L2 call);
 * the links of a fallback chain share it.
 */
export class UsageMeter {
  private micros = 0;
  private chars = 0;
  private usage = false;
  private calls = 0;
  private ended = 0;

  /** A model call started. */
  call(): void {
    this.calls += 1;
  }

  /** @complexity time O(1) per event */
  observe(ev: ModelEvent): void {
    if (ev.type === 'usage') {
      this.micros += ev.costMicros;
      this.usage = true;
    } else if (ev.type === 'text_delta') this.chars += ev.text.length;
    else if (ev.type === 'finish') this.ended += 1;
    else if (ev.type === 'error' && ev.error.kind !== 'cancelled') this.ended += 1;
  }

  /** Cost the adapters reported, in micro-dollars. */
  get costMicros(): number {
    return this.micros;
  }

  get emittedChars(): number {
    return this.chars;
  }

  /** Whether any model was called at all. */
  get called(): boolean {
    return this.calls > 0;
  }

  /** Whether any `usage` event arrived (false when a stream was cut before its usage report). */
  get reported(): boolean {
    return this.usage;
  }

  /** A call that neither finished nor failed by itself: the client left, or the step was cancelled. */
  get abandoned(): boolean {
    return this.calls > this.ended;
  }
}

async function* tap(events: AsyncIterable<ModelEvent>, meter: UsageMeter): AsyncGenerator<ModelEvent> {
  for await (const ev of events) {
    meter.observe(ev);
    yield ev;
  }
}

/**
 * The same provider, with every event also counted by `meter`. Adds no await and changes no event.
 * @complexity time O(1) per event space O(1)
 */
function meteredProvider(provider: ModelProvider, meter: UsageMeter): ModelProvider {
  return {
    kind: provider.kind,
    capabilities: (model) => provider.capabilities(model),
    stream: (model, req, ctx) => {
      meter.call();
      return tap(provider.stream(model, req, ctx), meter);
    },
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
 * What a step's generation costs its pool.
 *   no model was called, or every call failed by itself before any text → 0 (a failed reply is free);
 *   a usage report arrived → that cost;
 *   text was produced, or the call was abandoned, without a usage report → an estimate from the input and
 *   the text produced, so leaving early is never free.
 * Anything above 0 is at least the configured floor.
 * @complexity time O(1)
 */
export function stepCostMicros(
  meter: UsageMeter,
  x: { readonly caps: Pick<Capabilities, 'price' | 'tokenizer'> | undefined; readonly inputChars: number },
): number {
  if (!meter.called) return 0;
  if (meter.reported) return chargedMicros(meter.costMicros);
  if (meter.emittedChars === 0 && !meter.abandoned) return 0;
  const estimate = estimateEmittedMicros({ ...x, emittedChars: meter.emittedChars });
  return chargedMicros(Math.max(meter.costMicros, estimate));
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
