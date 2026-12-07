/**
 * Conformance-kit skeleton (06 §4.2 invariants; Template Method: one kit, run against every adapter).
 * W3 grows it in packages/core/src/llm/conformance.ts with per-adapter recorded goldens; the invariant
 * checks and the three M0 goldens live here so every adapter is held to the same bar from day one.
 */
import type { SseFrame } from '@slowglass/contracts';
import type { CallContext, ModelEvent, ModelKey, ModelProvider, ModelRequest } from '../ports/model';
import type { AbortSignalLike } from '../ports/abort';
import { createFakeAbort } from './fakes';

const isTerminal = (e: ModelEvent): boolean => e.type === 'finish' || e.type === 'error';

/** Invariants 1–3 over one recorded or live ModelEvent stream. Returns human-readable violations. */
export function checkModelEventInvariants(events: readonly ModelEvent[]): readonly string[] {
  const out: string[] = [];
  const terminals = events.filter(isTerminal).length;
  if (terminals !== 1) out.push(`expected exactly one terminal event, got ${String(terminals)}`);
  const last = events.at(-1);
  if (last === undefined || !isTerminal(last)) out.push('the terminal event is not last');
  const open = new Map<string, 'open' | 'closed'>();
  let sawUsage = false;
  for (const e of events) {
    if (e.type === 'tool_call_start') {
      if (open.has(e.id)) out.push(`tool call ${e.id} started twice`);
      open.set(e.id, 'open');
    } else if (e.type === 'tool_call_delta' || e.type === 'tool_call_end') {
      if (open.get(e.id) !== 'open') out.push(`tool call ${e.id}: ${e.type} outside start..end`);
      if (e.type === 'tool_call_end') open.set(e.id, 'closed');
    } else if (e.type === 'usage') {
      sawUsage = true;
    } else if (e.type === 'finish' && !sawUsage) {
      out.push('finish arrived before usage');
    }
  }
  for (const [id, state] of open) if (state === 'open') out.push(`tool call ${id} never ended`);
  return out;
}

/**
 * SSE-level invariants: one terminal frame (done | error), last; `replace` only for a refusal or an
 * output-safety intervention, and never in a stream that continued after a mid-stream error (invariant 7).
 */
export function checkSseInvariants(
  frames: readonly SseFrame[],
  opts: { readonly continuedAfterError: boolean },
): readonly string[] {
  const out: string[] = [];
  const terminals = frames.filter((f) => f.type === 'done' || f.type === 'error').length;
  if (terminals !== 1) out.push(`expected exactly one terminal frame, got ${String(terminals)}`);
  const last = frames.at(-1);
  if (last === undefined || (last.type !== 'done' && last.type !== 'error'))
    out.push('the terminal frame is not last');
  const replaces = frames.filter((f) => f.type === 'replace');
  if (opts.continuedAfterError && replaces.length > 0)
    out.push('a mid-stream error produced a replace frame');
  if (frames[0]?.type !== 'meta') out.push('the first frame must be meta (it carries the lease)');
  return out;
}

async function collect(it: AsyncIterable<ModelEvent>): Promise<ModelEvent[]> {
  const out: ModelEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}

const terminalCode = (events: readonly ModelEvent[]): string | null => {
  const last = events.at(-1);
  if (last?.type !== 'error') return null;
  return last.error.kind === 'cancelled' ? 'cancelled' : last.error.code;
};

/** The M0 request-level goldens every adapter must pass (06 §4.2 goldens, M0 brief). */
export interface ConformanceRequests {
  /** A plain text request the adapter can serve. */
  readonly text: ModelRequest;
}

/**
 * Runs the kit against a provider. Returns all violations (empty = conformant). No network for fixture
 * adapters; real adapters run it against recorded upstream bytes through their WireAdapter.
 */
export async function runModelProviderConformance(
  provider: ModelProvider,
  model: ModelKey,
  opts: { readonly reqs: ConformanceRequests; readonly makeCtx: (signal: AbortSignalLike) => CallContext },
): Promise<readonly string[]> {
  const { reqs, makeCtx } = opts;
  const out: string[] = [];
  const live = (): CallContext => makeCtx(createFakeAbort().signal);

  const text = await collect(provider.stream(model, reqs.text, live()));
  out.push(...checkModelEventInvariants(text).map((v) => `text: ${v}`));

  // Golden: a system/operator role from the device → InvalidRequest (never served).
  const badRole = { ...reqs.text, messages: [{ role: 'system', parts: [{ type: 'text', text: 'x' }] }] };
  // The cast is the point of the test: the type system forbids this request, the adapter must too.
  const roleEvents = await collect(provider.stream(model, badRole as unknown as ModelRequest, live()));
  if (terminalCode(roleEvents) !== 'InvalidRequest') out.push('system role: expected InvalidRequest');

  // Golden: an unsigned continuation → InvalidRequest.
  const unsigned = { ...reqs.text, continuation: { partialText: 'so', contSig: '' } };
  const contEvents = await collect(provider.stream(model, unsigned, live()));
  if (terminalCode(contEvents) !== 'InvalidRequest')
    out.push('unsigned continuation: expected InvalidRequest');

  // Golden: forced tool choice on a provider whose caps lack it → deterministic mapping, never InvalidRequest.
  for (const toolChoice of ['required', { name: 'calendar_add' }] as const) {
    const forced = await collect(provider.stream(model, { ...reqs.text, toolChoice }, live()));
    out.push(...checkModelEventInvariants(forced).map((v) => `forced tool choice: ${v}`));
    if (terminalCode(forced) === 'InvalidRequest') out.push('forced tool choice: got InvalidRequest (a 400)');
  }

  // Invariant 4: after abort, at most one terminal event and nothing after it.
  const ac = createFakeAbort();
  ac.abort();
  const aborted = await collect(provider.stream(model, reqs.text, makeCtx(ac.signal)));
  const lastAborted = aborted.at(-1);
  if (aborted.length > 1 || (lastAborted !== undefined && !isTerminal(lastAborted))) {
    out.push('abort: events after abort');
  }
  return out;
}
