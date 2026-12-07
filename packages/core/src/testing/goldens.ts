/**
 * M0 golden transcripts (06 §4.2). Recorded shapes, not network captures; W3 adds per-adapter recordings.
 */
import type { SseFrame } from '@slowglass/contracts';
import { ModelKey, ProviderId, TurnId } from '@slowglass/contracts';
import type { ModelEvent } from '../ports/model';

const TURN = TurnId.parse('019aef3c-7a10-7cc2-9a3e-0b6c1d2e3f40');
const HAIKU = ModelKey.parse('claude-haiku');
const SONNET = ModelKey.parse('claude-sonnet');
const LEASE = 'bGVhc2UtdG9rZW4tZml4dHVyZQ';
const SIG = 'Y29udC1zaWctZml4dHVyZQ';

/**
 * Provider level: Haiku emits two deltas, then a 529 after the first token. The relay executor must
 * continue on the next chain entry (it must not retry the same model after the first byte).
 */
export const GOLDEN_MIDSTREAM_529_PROVIDER: readonly ModelEvent[] = [
  { type: 'start', modelKey: HAIKU, providerModelId: 'claude-haiku-5-5' },
  { type: 'text_delta', text: 'The fern by the ' },
  { type: 'text_delta', text: 'east pane is ' },
  {
    type: 'error',
    afterFirstToken: true,
    error: {
      kind: 'provider',
      code: 'Overloaded',
      providerId: ProviderId.parse('anthropic'),
      modelKey: HAIKU,
      afterFirstToken: true,
    },
  },
];

/**
 * SSE level: mid-stream 529 → seamless continuation inside the same response: a second `meta` names the
 * new model, text continues, and there is no `replace` frame.
 */
export const GOLDEN_MIDSTREAM_529_SSE: readonly SseFrame[] = [
  {
    type: 'meta',
    turnId: TURN,
    step: 1,
    servedBy: { modelKey: HAIKU, serverFallback: false },
    lease: LEASE,
    stepsLeft: 3,
  },
  { type: 'delta', text: 'The fern by the ' },
  { type: 'delta', text: 'east pane is ' },
  {
    type: 'meta',
    turnId: TURN,
    step: 1,
    servedBy: { modelKey: SONNET, serverFallback: false },
    lease: LEASE,
    stepsLeft: 3,
  },
  { type: 'delta', text: 'putting out a new frond.' },
  { type: 'usage', input: 900, output: 40, cacheRead: 800, cacheWrite: 0 },
  { type: 'quota', seq: 7, receipt: LEASE },
  { type: 'done', finishReason: 'stop', contSig: SIG },
];
