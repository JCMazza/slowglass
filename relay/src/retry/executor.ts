/**
 * The per-step chain executor (owner W3; M0 subset of 06 §5.5). Streams one model step as Slowglass SSE
 * frames and walks the fallback chain:
 * - before the first token, a fallbackable error moves to the next entry (no same-model retry in M0);
 * - after the first token, the relay keeps what it emitted and continues on the next entry inside the same
 *   response with a signed continuation: a new `meta` frame names the new model and there is NO `replace`;
 * - if nothing is left: `error{StreamDropped, partialChars, contSig}` so the device's outbox continues it.
 * The executor never throws: a failed write (client gone) aborts the upstream and ends quietly.
 */
import { ProviderId, type FinishReason, type SseFrame } from '@slowglass/contracts';
import {
  isFallbackable,
  type CallContext,
  type Logger,
  type ModelEvent,
  type ModelRequest,
  type ModelStreamError,
} from '@slowglass/core';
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
  readonly contSig: (partialText: string) => Promise<string>;
}

export interface StepRun {
  readonly chain: readonly ChainLink[];
  readonly request: ModelRequest;
  readonly ctx: CallContext;
  readonly abort: () => void;
  readonly io: StepIo;
  readonly log: Logger;
}

type Outcome =
  | { readonly kind: 'finished' }
  | { readonly kind: 'gone' }
  | { readonly kind: 'failed'; readonly error: ModelStreamError };

/** What one step has streamed so far (across chain links). */
class Acc {
  emitted = '';
  costMicros = 0;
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

interface Step {
  readonly run: StepRun;
  readonly acc: Acc;
}

const CONT_MAX = 4000;
const GONE: Outcome = { kind: 'gone' };

const written = async (run: StepRun, frame: SseFrame): Promise<Outcome | null> =>
  (await run.io.write(frame)) ? null : GONE;

async function writeAll(run: StepRun, frames: readonly SseFrame[]): Promise<Outcome | null> {
  for (const f of frames) {
    if ((await written(run, f)) !== null) return GONE;
  }
  return null;
}

async function finishStep({ run, acc }: Step, finishReason: FinishReason): Promise<Outcome> {
  const tail = await run.io.closing({ costMicros: acc.costMicros, emitted: acc.emitted, finishReason });
  return (await writeAll(run, acc.usage === null ? tail : [acc.usage, ...tail])) ?? { kind: 'finished' };
}

async function onEvent(step: Step, ev: ModelEvent): Promise<Outcome | null> {
  const { run, acc } = step;
  switch (ev.type) {
    case 'text_delta':
      acc.text(ev.text);
      return written(run, { type: 'delta', text: ev.text });
    case 'tool_call_start':
      acc.toolStart(ev.id, ev.name);
      return null;
    case 'tool_call_end':
      return written(run, { type: 'tool_call', id: ev.id, name: acc.toolName(ev.id), args: ev.args });
    case 'usage':
      acc.addUsage(ev);
      return null;
    case 'finish':
      return finishStep(step, ev.reason);
    case 'error':
      return { kind: 'failed', error: ev.error };
    case 'start':
    case 'tool_call_delta':
    case 'reasoning_block':
      return null;
  }
}

async function streamLink(step: Step, link: ChainLink, req: ModelRequest): Promise<Outcome> {
  const gone = await writeAll(step.run, await step.run.io.meta(link));
  if (gone !== null) return gone;
  for await (const ev of link.provider.stream(link.model.modelKey, req, step.run.ctx)) {
    const out = await onEvent(step, ev);
    if (out !== null) return out;
  }
  // A provider that ends without a terminal event broke invariant 1: treat it as a dropped stream.
  const error: ModelStreamError = {
    kind: 'provider',
    code: 'AdapterBug',
    providerId: ProviderId.parse(link.model.provider),
    modelKey: link.model.modelKey,
    afterFirstToken: step.acc.emitted !== '',
  };
  return { kind: 'failed', error };
}

async function withContinuation(run: StepRun, acc: Acc): Promise<ModelRequest> {
  if (acc.emitted === '') return run.request;
  const partialText = acc.emitted.slice(-CONT_MAX);
  return { ...run.request, continuation: { partialText, contSig: await run.io.contSig(partialText) } };
}

async function terminalError(run: StepRun, acc: Acc, error: ModelStreamError | null): Promise<void> {
  if (error?.kind === 'cancelled') return;
  const dropped = acc.emitted !== '';
  const base = { type: 'error' as const, kind: error?.kind ?? 'provider', afterFirstToken: dropped };
  if (!dropped) {
    await run.io.write({ ...base, code: error?.code ?? 'Unavailable' });
    return;
  }
  const contSig = await run.io.contSig(acc.emitted.slice(-CONT_MAX));
  await run.io.write({ ...base, code: 'StreamDropped', partialChars: acc.emitted.length, contSig });
}

/** Runs one step across the chain. @complexity time O(chain · stream) space O(emitted text) */
export async function runStep(run: StepRun): Promise<void> {
  const acc = new Acc();
  let req = run.request;
  let lastError: ModelStreamError | null = null;
  for (const [i, link] of run.chain.entries()) {
    const out = await streamLink({ run, acc }, link, req);
    if (out.kind === 'finished') return;
    if (out.kind === 'gone') {
      run.abort();
      return;
    }
    lastError = out.error;
    const next = run.chain[i + 1];
    if (next === undefined || !isFallbackable(out.error)) break;
    const code = out.error.kind === 'provider' ? out.error.code : 'Unavailable';
    run.log.info('provider.fallback', { from: link.model.modelKey, to: next.model.modelKey, code });
    req = await withContinuation(run, acc);
  }
  await terminalError(run, acc, lastError);
}
