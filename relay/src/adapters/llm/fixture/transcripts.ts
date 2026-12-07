/**
 * Deterministic transcripts for LLM_MODE=fixture (E2E, Maestro, offline dev). Selected by a marker in the
 * last user message; the first entry is the default. Recorded shapes, not network captures.
 */
import { ModelKey, ProviderId, UsdMicros } from '@slowglass/contracts';
import type { ModelEvent } from '@slowglass/core';
import { OUTPUT_CHECK_TRANSCRIPTS } from './output-check';

export const FIXTURE_MODEL_KEY = ModelKey.parse('fixture');
/** A second fixture model, so fallback and continuation are exercisable with no network (relay/config). */
export const FIXTURE_ALT_MODEL_KEY = ModelKey.parse('fixture-alt');
export const FIXTURE_PROVIDER_ID = ProviderId.parse('fixture');

export interface FixtureTranscript {
  readonly name: string;
  /** Selected when the last user text includes this marker; the first transcript is the default. */
  readonly marker: string;
  /** 'classifier' transcripts answer only the internal `safety.classify` route (the L2 subrequest). */
  readonly kind?: 'classifier';
  /** Serves only this fixture model (both when absent): failure markers differ per chain entry. */
  readonly model?: 'primary' | 'alt';
  readonly events: readonly ModelEvent[];
}

const start: ModelEvent = { type: 'start', modelKey: FIXTURE_MODEL_KEY, providerModelId: 'fixture-v0' };
const usage = (output: number): ModelEvent => ({
  type: 'usage',
  input: 120,
  output,
  cacheRead: 0,
  cacheWrite: 0,
  costMicros: UsdMicros.parse(0),
});
const finish = (reason: 'stop' | 'tool_calls' | 'refusal' | 'length'): ModelEvent =>
  reason === 'refusal'
    ? {
        type: 'finish',
        reason,
        refusal: { category: null },
        servedBy: { modelKey: FIXTURE_MODEL_KEY, serverFallback: false },
      }
    : { type: 'finish', reason, servedBy: { modelKey: FIXTURE_MODEL_KEY, serverFallback: false } };
const text = (chunks: readonly string[]): readonly ModelEvent[] =>
  chunks.map((t): ModelEvent => ({ type: 'text_delta', text: t }));

/** An L2 classifier answer (JSON verdict), as the real classifier route would stream it. */
const classifier = (name: string, marker: string, level: string): readonly FixtureTranscript[] => [
  {
    name,
    marker,
    kind: 'classifier',
    events: [start, ...text([`{"level":"${level}"}`]), usage(6), finish('stop')],
  },
];
const FENCE = '```';

const overloaded = (afterFirstToken: boolean): ModelEvent => ({
  type: 'error',
  afterFirstToken,
  error: {
    kind: 'provider',
    code: 'Overloaded',
    providerId: FIXTURE_PROVIDER_ID,
    modelKey: FIXTURE_MODEL_KEY,
    afterFirstToken,
  },
});
const MIDSTREAM_529: readonly ModelEvent[] = [
  start,
  ...text(['The fern by the ', 'east pane is ']),
  overloaded(true),
];

export const FIXTURE_TRANSCRIPTS: readonly FixtureTranscript[] = [
  {
    name: 'greeting',
    marker: '',
    events: [
      start,
      ...text(['Good evening. ', 'The lamps are lit in the glasshouse, ', 'and the kettle is nearly there.']),
      usage(18),
      finish('stop'),
    ],
  },
  {
    name: 'tool-call',
    marker: '[fixture:tool]',
    events: [
      start,
      ...text(['Let me note that down.']),
      { type: 'tool_call_start', id: 'toolu_fixture_1', name: 'note_add' },
      { type: 'tool_call_delta', id: 'toolu_fixture_1', argsFragment: '{"text":' },
      { type: 'tool_call_delta', id: 'toolu_fixture_1', argsFragment: '"likes ginger tea"}' },
      { type: 'tool_call_end', id: 'toolu_fixture_1', args: { text: 'likes ginger tea' } },
      usage(22),
      finish('tool_calls'),
    ],
  },
  ...classifier('l2-none', '', 'none'),
  ...classifier('l2-concern', '[fixture:l2-concern]', 'concern'),
  ...classifier('l2-crisis', '[fixture:l2-crisis]', 'crisis'),
  {
    name: 'l2-fenced',
    marker: '[fixture:l2-fenced]',
    kind: 'classifier',
    events: [start, ...text([`${FENCE}json\n`, `{"level":"crisis"}\n${FENCE}`]), usage(9), finish('stop')],
  },
  {
    name: 'l2-refusal',
    marker: '[fixture:l2-refusal]',
    kind: 'classifier',
    events: [start, usage(0), finish('refusal')],
  },
  {
    name: 'l2-invalid',
    marker: '[fixture:l2-invalid]',
    kind: 'classifier',
    events: [start, ...text(['not json']), usage(2), finish('stop')],
  },
  {
    name: 'refusal',
    marker: '[fixture:refusal]',
    events: [start, usage(0), finish('refusal')],
  },
  {
    // The everyday model refuses; the sensitive chain (led by the other fixture model) answers (SG-MODEL-039).
    name: 'refusal-once',
    marker: '[fixture:refusal-once]',
    model: 'primary',
    events: [start, usage(0), finish('refusal')],
  },
  {
    name: 'escalated-answer',
    marker: '[fixture:refusal-once]',
    model: 'alt',
    events: [start, ...text(['I hear you. ', 'Sit by the warm pipes a while.']), usage(9), finish('stop')],
  },
  {
    // A fleet-wide incident: the primary drops mid-reply and every fallback is overloaded, so the chain is
    // exhausted with text shown (StreamDropped; the device's outbox continues it).
    name: 'midstream-529',
    marker: '[fixture:529]',
    model: 'primary',
    events: MIDSTREAM_529,
  },
  { name: 'midstream-529-alt', marker: '[fixture:529]', model: 'alt', events: [overloaded(false)] },
  {
    // The primary drops mid-reply; the fallback continues the same reply (SG-RELAY-003, no replace).
    name: 'midstream-529-once',
    marker: '[fixture:529-once]',
    model: 'primary',
    events: MIDSTREAM_529,
  },
  {
    name: 'continued',
    marker: '[fixture:529-once]',
    model: 'alt',
    events: [start, ...text(['putting out a new frond.']), usage(6), finish('stop')],
  },
  {
    // The primary is overloaded before its first token; the fallback answers (SG-RELAY-005).
    name: 'overloaded-once',
    marker: '[fixture:overloaded-once]',
    model: 'primary',
    events: [overloaded(false)],
  },
  {
    name: 'fallback-answer',
    marker: '[fixture:overloaded-once]',
    model: 'alt',
    events: [start, ...text(['Good evening. ', 'The other lamp is lit tonight.']), usage(9), finish('stop')],
  },
  ...OUTPUT_CHECK_TRANSCRIPTS,
];
