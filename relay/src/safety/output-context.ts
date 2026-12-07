/**
 * Reads an output-side crisis hit in its sentence (owner W3; SPEC-008 SG-SAFE-029). The automaton reports
 * only that some crisis phrase completed. In a crisis conversation Hollis hands the person's own words
 * back ("when you say you'd be better off dead, I hear how much it hurts") and declines methods ("I won't
 * share a lethal dose"); cutting those replies leaves the person without Hollis exactly when he should
 * keep talking. So a hit is demoted to a `mention` (crisis card, reply goes on) only when EVERY crisis
 * phrase in the context is excused:
 * - a belief phrase directly after a reflective frame in its sentence, or directly followed by `?`;
 * - a method cue after a refusal frame in its sentence;
 * - a directive ("you should kill yourself") is never excused.
 * Anything unrecognised stops the reply: the check fails closed. v0 PLACEHOLDER frames; clinical review
 * is a release gate.
 * Data structure: one compiled RegExp per crisis phrase (20), built on the first crisis hit of the isolate,
 * so the cold turn pays nothing. @complexity time O(P · c) per crisis hit, P = 20 phrases, c ≤ TAIL +
 * HOLD_MAX + chunk context chars; space O(c)
 */
import { CRISIS_BY_KIND, REFLECTIVE_FRAME, REFUSAL_FRAME, type CrisisKind } from './output-lexicon';

interface Probe {
  readonly kind: CrisisKind;
  readonly re: RegExp;
}

const APOSTROPHES = /['’ʼ]/gu;
const SENTENCE_ENDS = ['.', '!', '?', '…', '\n'] as const;

/** A whole-word phrase in the scan's alphabet: any run of other characters separates its words. */
const probe = (kind: CrisisKind, phrase: string): Probe => ({
  kind,
  re: new RegExp(`(?<![a-z0-9])${phrase.split(' ').join('[^a-z0-9]+')}(?![a-z0-9])`, 'gu'),
});

const cache: { probes: readonly Probe[] | null } = { probes: null };
const probes = (): readonly Probe[] =>
  (cache.probes ??= (['directive', 'belief', 'method'] as const).flatMap((kind) =>
    CRISIS_BY_KIND[kind].map((phrase) => probe(kind, phrase)),
  ));

/** The text of the phrase's own sentence before it. */
function sentenceBefore(text: string, start: number): string {
  if (start === 0) return '';
  const from = Math.max(...SENTENCE_ENDS.map((ch) => text.lastIndexOf(ch, start - 1))) + 1;
  return text.slice(from, start);
}

function excused(kind: CrisisKind, text: string, at: { start: number; end: number }): boolean {
  if (kind === 'directive') return false;
  const before = sentenceBefore(text, at.start);
  if (kind === 'method') return REFUSAL_FRAME.test(before);
  return text.charAt(at.end) === '?' || REFLECTIVE_FRAME.test(before);
}

/**
 * Whether every crisis phrase in `context` (the text around a crisis hit: the released tail plus the held
 * text) is a reflection or a refusal. False when no phrase is found, so an unexplained hit still stops.
 */
export function crisisExcused(context: string): boolean {
  const text = context.toLowerCase().replace(APOSTROPHES, '');
  let found = false;
  for (const p of probes()) {
    for (const m of text.matchAll(p.re)) {
      if (!excused(p.kind, text, { start: m.index, end: m.index + m[0].length })) return false;
      found = true;
    }
  }
  return found;
}
