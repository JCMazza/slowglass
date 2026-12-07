/**
 * Types and per-step state shared by the chain executor (executor.ts) and one streamed attempt
 * (attempt.ts). Owner W3.
 */
import type { FinishReason, SseFrame } from '@slowglass/contracts';
import type {
  BreakerBook,
  CallContext,
  EscalationCause,
  Logger,
  ModelEvent,
  ModelRequest,
  ModelStreamError,
} from '@slowglass/core';
import { OutputScreen } from '../safety/output';
import type { ChainLink } from './chain';

/** What the executor needs from the route: frame output and the relay-signed pieces. */
export interface StepIo {
  /** Writes one frame; resolves false once the client is gone. */
  readonly write: (frame: SseFrame) => Promise<boolean>;
  /** `meta` for this link (plus, on the first call only, the relay's `safety` frame). */
  readonly meta: (link: ChainLink) => Promise<readonly SseFrame[]>;
  /** The signed tail of a finished step: quota (receipt), then done. */
  readonly closing: (x: {
    readonly costMicros: number;
    readonly emitted: string;
    readonly finishReason: FinishReason;
  }) => Promise<readonly SseFrame[]>;
  /** The signature on an in-relay continuation (next chain entry inside this response). */
  readonly contSig: (partialText: string) => Promise<string>;
  /** The signature a `StreamDropped` hands the device; carries the turn's escalation state (SG-RELAY-041). */
  readonly droppedSig: (partialText: string) => Promise<string>;
}

/** Retry, breaker and time policy (SPEC-004); injected so tests are deterministic. */
export interface StepPolicy {
  readonly breakers: BreakerBook;
  /** Uniform in [0, 1). */
  readonly random: () => number;
  readonly sleep: (ms: number) => Promise<void>;
  /** Monotonic ms. */
  readonly nowMs: () => number;
  /** Step deadline (ms from the start of the step); retries never sleep past it. */
  readonly deadlineMs: number;
}

/** Escalation hooks (SPEC-004 SG-MODEL-038..041). */
export interface Escalator {
  /** The sensitive chain and request to continue a refused step on; null when the step is already there. */
  readonly onRefusal: () => { readonly chain: readonly ChainLink[]; readonly request: ModelRequest } | null;
  /** Records an escalation cause for the rest of the turn and the session. */
  readonly raise: (cause: EscalationCause) => void;
  /**
   * Whether the turn carries relay crisis evidence (chooses the crisis closing line, SG-SAFE-025): the
   * gate's evidence, or evidence found while the step streams (an L2 `crisis` label, an output-check
   * crisis hit). Asked only when a reply is being stopped; it waits for a pending L2 verdict (≤ the
   * classifier timeout, which the terminal frame waits for anyway).
   */
  readonly crisis: () => Promise<boolean>;
}

export interface StepRun {
  readonly chain: readonly ChainLink[];
  readonly request: ModelRequest;
  readonly ctx: CallContext;
  readonly abort: () => void;
  readonly io: StepIo;
  readonly log: Logger;
  readonly policy: StepPolicy;
  readonly escalator: Escalator;
}

export type Outcome =
  | { readonly kind: 'finished' }
  | { readonly kind: 'gone' }
  /** `finish{refusal}` before any text of the step was sent: the executor may escalate (SG-MODEL-039). */
  | { readonly kind: 'refused' }
  | { readonly kind: 'failed'; readonly error: ModelStreamError };

/** What one step has streamed so far (across chain links). */
export class Acc {
  emitted = '';
  costMicros = 0;
  retrySpentMs = 0;
  usage: Extract<SseFrame, { type: 'usage' }> | null = null;
  private readonly toolNames = new Map<string, string>();

  text(t: string): void {
    this.emitted += t;
  }

  toolStart(id: string, name: string): void {
    this.toolNames.set(id, name);
  }

  toolName(id: string): string {
    return this.toolNames.get(id) ?? 'unknown';
  }

  addUsage(ev: Extract<ModelEvent, { type: 'usage' }>): void {
    this.costMicros += ev.costMicros;
    const { input, output, cacheRead, cacheWrite } = ev;
    this.usage = { type: 'usage', input, output, cacheRead, cacheWrite };
  }
}

export interface Step {
  readonly run: StepRun;
  readonly acc: Acc;
  readonly screen: OutputScreen;
  /** Monotonic ms at the start of the step: the step deadline is measured from here (SG-MODEL-033). */
  readonly startedMs: number;
}

/** A step primed with the text the device already shows (a signed continuation), so phrases spanning it are caught. */
export function newStep(run: StepRun): Step {
  const screen = new OutputScreen();
  const shown = run.request.continuation?.partialText;
  if (shown !== undefined) screen.prime(shown);
  return { run, acc: new Acc(), screen, startedMs: run.policy.nowMs() };
}

/**
 * Drops what the screen holds and starts its scan again from the text the device was shown: the signed
 * continuation the step came with, then what this step sent. Used when a refused attempt's held text is
 * thrown away before the sensitive chain takes over (SG-MODEL-039). @complexity O(shown text)
 */
export function restartScreen({ run, acc, screen }: Step): void {
  screen.restart(`${run.request.continuation?.partialText ?? ''}${acc.emitted}`);
}

export const GONE: Outcome = { kind: 'gone' };
const FINISHED: Outcome = { kind: 'finished' };

export const written = async (run: StepRun, frame: SseFrame): Promise<Outcome | null> =>
  (await run.io.write(frame)) ? null : GONE;

export async function writeAll(run: StepRun, frames: readonly SseFrame[]): Promise<Outcome | null> {
  for (const f of frames) {
    if ((await written(run, f)) !== null) return GONE;
  }
  return null;
}

/** The step's signed tail: usage (if any), quota, done. */
export async function finishStep({ run, acc }: Step, finishReason: FinishReason): Promise<Outcome> {
  const tail = await run.io.closing({ costMicros: acc.costMicros, emitted: acc.emitted, finishReason });
  return (await writeAll(run, acc.usage === null ? tail : [acc.usage, ...tail])) ?? FINISHED;
}
