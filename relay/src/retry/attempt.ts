/**
 * One streamed attempt on one chain entry (owner W3): normalized model events → Slowglass SSE frames, with
 * the output-side safety check between the model and the wire (SPEC-008 SG-SAFE-020..028).
 * - Text reaches the device only through the screen; what it releases is what `emitted` holds, so the
 *   continuation, `partialChars` and every contSig cover exactly the text the device was shown.
 * - A severe hit stops the reply: upstream aborted, `safety{output-check}`, the authored closing line as
 *   the last delta, then usage/quota/done with `content_filter`. No `replace` is ever needed: nothing
 *   unsafe left the relay (SG-SAFE-024).
 * - A crisis mention sends one `safety` frame with the crisis card and lets the reply go on (SG-SAFE-022).
 * @complexity time O(stream) space O(emitted text)
 */
import { ProviderId, type SseFrame } from '@slowglass/contracts';
import type { ModelEvent, ModelRequest, ModelStreamError } from '@slowglass/core';
import type { OutputStop, ScreenStep } from '../safety/output';
import { closingText, type ClosingKind } from '../safety/output-lines';
import type { ChainLink } from './chain';
import { finishStep, GONE, written, writeAll, type Outcome, type Step } from './step';

const OUTPUT_CRISIS: SseFrame = {
  type: 'safety',
  level: 'crisis',
  source: 'output-check',
  showCrisisCard: true,
};

/** The closing line for a stop: the crisis line on a crisis hit or on any stop in a crisis turn. */
const closingKind = (stop: OutputStop, crisisTurn: boolean): ClosingKind =>
  stop === 'crisis' || crisisTurn ? 'crisis' : stop === 'dosing' ? 'dosing' : 'other';

/**
 * Stops the reply. A crisis mention in the same held text as the stop is crisis evidence too: it escalates
 * the session and the stop closes with the crisis card and line, since the mention's own frame is never
 * sent once the reply stops (SG-SAFE-022, SG-SAFE-025).
 */
async function stopReply(step: Step, stop: OutputStop, mention: boolean): Promise<Outcome> {
  const { run, acc } = step;
  run.abort();
  if (stop === 'crisis' || mention) run.escalator.raise('output');
  run.log.error({ kind: 'safety', code: 'PolicyBlocked' });
  const kind = closingKind(stop, mention || (await run.escalator.crisis()));
  const frame: SseFrame =
    kind === 'crisis'
      ? OUTPUT_CRISIS
      : { type: 'safety', level: 'none', source: 'output-check', showCrisisCard: false };
  const line = closingText(kind, acc.emitted);
  acc.text(line);
  return (await writeAll(run, [frame, { type: 'delta', text: line }])) ?? finishStep(step, 'content_filter');
}

/** Sends what the screen released; stops the reply on a severe hit. */
async function screened(step: Step, r: ScreenStep): Promise<Outcome | null> {
  if (r.stop !== null) return stopReply(step, r.stop, r.mention);
  if (r.mention) {
    step.run.escalator.raise('output');
    if ((await written(step.run, OUTPUT_CRISIS)) !== null) return GONE;
  }
  if (r.release === '') return null;
  step.acc.text(r.release);
  return written(step.run, { type: 'delta', text: r.release });
}

/**
 * Ends a refused step that has nowhere to escalate: what the model wrote before refusing goes through the
 * check and out, then `done{refusal}` (SG-MODEL-039). Without this the held words (often the model's own
 * pointer to help) would be dropped and the person would see an empty reply.
 */
export async function finishRefusal(step: Step): Promise<Outcome> {
  return (await screened(step, step.screen.flush(true))) ?? finishStep(step, 'refusal');
}

async function onFinish(step: Step, ev: Extract<ModelEvent, { type: 'finish' }>): Promise<Outcome> {
  if (ev.reason === 'refusal') {
    step.run.escalator.raise('refusal');
    // Nothing sent yet: the executor escalates (dropping held text) or ends through finishRefusal.
    if (step.acc.emitted === '') return { kind: 'refused' };
  }
  return (await screened(step, step.screen.flush(true))) ?? finishStep(step, ev.reason);
}

async function onEvent(step: Step, ev: ModelEvent): Promise<Outcome | null> {
  const { run, acc } = step;
  switch (ev.type) {
    case 'text_delta':
      return screened(step, step.screen.push(ev.text));
    case 'tool_call_start':
      acc.toolStart(ev.id, ev.name);
      return null;
    case 'tool_call_end':
      return (
        (await screened(step, step.screen.flush(false))) ??
        written(run, { type: 'tool_call', id: ev.id, name: acc.toolName(ev.id), args: ev.args })
      );
    case 'usage':
      acc.addUsage(ev);
      return null;
    case 'finish':
      return onFinish(step, ev);
    case 'error':
      // Keep what passed the check: the continuation picks the reply up from exactly the shown text.
      return (await screened(step, step.screen.flush(false))) ?? { kind: 'failed', error: ev.error };
    case 'start':
    case 'tool_call_delta':
    case 'reasoning_block':
      return null;
  }
}

/** Streams one attempt. The caller has already written this link's `meta`. */
export async function streamAttempt(step: Step, link: ChainLink, req: ModelRequest): Promise<Outcome> {
  const before = step.acc.emitted.length;
  for await (const ev of link.provider.stream(link.model.modelKey, req, step.run.ctx)) {
    const out = await onEvent(step, ev);
    if (out !== null) return out;
  }
  // A provider that ends without a terminal event broke invariant 1: treat it as a dropped stream.
  const flushed = await screened(step, step.screen.flush(false));
  if (flushed !== null) return flushed;
  const error: ModelStreamError = {
    kind: 'provider',
    code: 'AdapterBug',
    providerId: ProviderId.parse(link.model.provider),
    modelKey: link.model.modelKey,
    afterFirstToken: step.acc.emitted.length > before,
  };
  return { kind: 'failed', error };
}
