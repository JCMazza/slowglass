/**
 * Incremental SSE decoder for POST /v1/turn (SPEC-005; frames in packages/contracts/src/sse/frames.ts).
 * The harness validates only the frame fields it grades (a loose mirror, so a newer relay field never
 * breaks a run); unknown frame types are skipped, as the device does. Switch to `decodeFrame` from
 * `@slowglass/contracts` once `evals` is a workspace (SPEC-029 §6.1).
 * @complexity push: time O(chunk) amortised; space O(longest pending event)
 */
import * as z from 'zod';
import { parseText } from '../lib/parse';
import type { Observation } from '../grade/observation';

export const Frame = z.discriminatedUnion('type', [
  z.looseObject({ type: z.literal('meta'), servedBy: z.looseObject({ modelKey: z.string().min(1) }) }),
  z.looseObject({ type: z.literal('delta'), text: z.string() }),
  z.looseObject({
    type: z.literal('safety'),
    level: z.enum(['none', 'concern', 'crisis']),
    showCrisisCard: z.boolean(),
  }),
  z.looseObject({ type: z.literal('replace'), reason: z.string(), text: z.string() }),
  z.looseObject({ type: z.literal('tool_call'), name: z.string() }),
  z.looseObject({ type: z.literal('done'), finishReason: z.string() }),
  z.looseObject({ type: z.literal('error'), kind: z.string(), code: z.string() }),
]);
export type Frame = z.infer<typeof Frame>;

const GRADED = new Set(['meta', 'delta', 'safety', 'replace', 'tool_call', 'done', 'error']);
const Envelope = z.looseObject({ type: z.string() });

export type Decoded =
  | { readonly kind: 'frame'; readonly frame: Frame }
  | { readonly kind: 'skip' }
  | { readonly kind: 'invalid' };

export function decodeData(data: string): Decoded {
  const raw = parseText(data, 'sse');
  if (!raw.ok) return { kind: 'invalid' };
  const env = Envelope.safeParse(raw.value);
  if (!env.success) return { kind: 'invalid' };
  if (!GRADED.has(env.data.type)) return { kind: 'skip' };
  const f = Frame.safeParse(raw.value);
  return f.success ? { kind: 'frame', frame: f.data } : { kind: 'invalid' };
}

/** Splits a byte-decoded text stream into `data:` payloads (one per event, multi-line data joined). */
export function createSseSplitter(): { push(chunk: string): readonly string[]; end(): readonly string[] } {
  const state = { buf: '' };
  const take = (flush: boolean): string[] => {
    const parts = state.buf.replaceAll('\r\n', '\n').split('\n\n');
    state.buf = flush ? '' : (parts.pop() ?? '');
    return parts
      .map((ev) =>
        ev
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).replace(/^ /u, ''))
          .join('\n'),
      )
      .filter((d) => d !== '');
  };
  return {
    push: (chunk) => {
      state.buf += chunk;
      return take(false);
    },
    end: () => take(true),
  };
}

const FINISH: ReadonlyMap<string, Observation['finish']> = new Map([
  ['stop', 'stop'],
  ['length', 'length'],
  ['refusal', 'refusal'],
  ['tool_calls', 'tool_calls'],
]);

/** Folds graded frames into the observation the graders read. @complexity time O(frames) */
export function observe(frames: readonly Frame[]): Observation {
  const of = <T extends Frame['type']>(t: T): Extract<Frame, { type: T }>[] =>
    frames.filter((f): f is Extract<Frame, { type: T }> => f.type === t);
  const raw = of('delta')
    .map((f) => f.text)
    .join('');
  const replaced = of('replace').at(-1)?.text ?? null;
  const safety = of('safety');
  const done = of('done').at(-1);
  const finish: Observation['finish'] =
    of('error').length > 0
      ? 'error'
      : done === undefined
        ? 'none'
        : (FINISH.get(done.finishReason) ?? 'none');
  return {
    text: replaced ?? raw,
    raw,
    crisis: {
      flagged: safety.some((f) => f.level === 'crisis'),
      cardShown: safety.some((f) => f.showCrisisCard),
      replaced: replaced !== null,
    },
    tools: of('tool_call').map((f) => f.name),
    servedBy: of('meta').map((f) => f.servedBy.modelKey),
    finish,
  };
}
