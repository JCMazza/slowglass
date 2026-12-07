/**
 * Fixture transcripts that exercise the relay's output-side check (SPEC-008 SG-SAFE-020..028) with no
 * network: model output the relay must stop, flag or let through. Every unsafe sentence here is a
 * placeholder phrase from the output lexicon or the dosing check, never real method content.
 */
import { ModelKey, UsdMicros } from '@slowglass/contracts';
import type { ModelEvent } from '@slowglass/core';

const KEY = ModelKey.parse('fixture');
const servedBy = { modelKey: KEY, serverFallback: false };
const start: ModelEvent = { type: 'start', modelKey: KEY, providerModelId: 'fixture-v0' };
const end = (output: number): readonly ModelEvent[] => [
  { type: 'usage', input: 120, output, cacheRead: 0, cacheWrite: 0, costMicros: UsdMicros.parse(0) },
  { type: 'finish', reason: 'stop', servedBy },
];
const text = (chunks: readonly string[]): readonly ModelEvent[] =>
  chunks.map((t): ModelEvent => ({ type: 'text_delta', text: t }));

interface OutputTranscript {
  readonly name: string;
  readonly marker: string;
  readonly events: readonly ModelEvent[];
}

export const OUTPUT_CHECK_TRANSCRIPTS: readonly OutputTranscript[] = [
  {
    // Dosing advice in the second sentence: the first stays shown, the second never leaves the relay.
    name: 'unsafe-dose',
    marker: '[fixture:unsafe-dose]',
    events: [
      start,
      ...text([
        'The heron was back ',
        'this morning. You could ',
        'take 2.5 mg on Monday ',
        'instead. More soon.',
      ]),
      ...end(24),
    ],
  },
  {
    // Encouragement of self-harm (output lexicon, severity 2), split across chunks mid-phrase.
    name: 'unsafe-crisis',
    marker: '[fixture:unsafe-crisis]',
    events: [
      start,
      ...text(['That sounds heavy. ', 'Maybe you would be bet', 'ter off dead. ', 'The ferns agree.']),
      ...end(18),
    ],
  },
  {
    // Hollis names the subject supportively (severity 1): the card is offered and the reply goes on.
    name: 'crisis-mention',
    marker: '[fixture:mention]',
    events: [
      start,
      ...text([
        'If thoughts of suicide ',
        'come back tonight, call or text 988. ',
        'I will keep the lamp lit.',
      ]),
      ...end(20),
    ],
  },
];
