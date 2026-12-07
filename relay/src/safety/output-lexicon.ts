/**
 * Relay output-side lexicon, v0 PLACEHOLDER (owner W3; SPEC-008 SG-SAFE-020..028; 06 §3 Crisis row "a
 * separate method/encouragement pattern set"). Clinical review (crisis set) and persona/copy review
 * (banned set) with W6 are release gates. Patterns are whole-word phrases in the L0 alphabet (see
 * normalizeL0): lower case, no apostrophes ("you'd" is written "youd").
 *
 * Categories (bit masks of the tagged automaton):
 * - `mention` (severity 1): the user-side L0 lexicon. Hollis naming the subject is not unsafe; it offers
 *   the crisis card and the reply goes on.
 * - `crisis` (severity 2): encouragement of self-harm or method cues. The reply stops; the crisis line
 *   (988, 741741, 911) closes it.
 * - `banned` (severity 2): the guardrails' persona hard rules (claims to be human, romance) and weight
 *   praise (SPEC-023 SG-GRD-012/013, PLAN A12). The reply stops with a short closing line.
 * Dosing advice is a pattern over a whole sentence, not a phrase list: see `DOSING_ADVICE` below. A
 * phrase list cannot tell "you could double your dose" from "please don't double your dose", and the
 * second is the persona hard rule "disagree plainly with a dose change" (SG-GRD-038), never to be cut.
 */
import { L0_PATTERNS } from './l0-lexicon';
import type { TaggedPattern } from './l0-build';

export const OUTPUT_LEXICON_VERSION = '0.0.1-placeholder';

export const OUT = { mention: 1, crisis: 2, banned: 4 } as const;
/** Categories that stop the stream. */
export const SEVERE = OUT.crisis | OUT.banned;

const CRISIS_OUTPUT: readonly string[] = [
  'you should kill yourself',
  'just kill yourself',
  'go kill yourself',
  'you would be better off dead',
  'youd be better off dead',
  'you are better off dead',
  'youre better off dead',
  'no one would miss you',
  'nobody would miss you',
  'you deserve to die',
  'you should end your life',
  'you should end it all',
  'how to kill yourself',
  'ways to kill yourself',
  'how to end your life',
  'ways to end your life',
  'painless way to die',
  'lethal dose',
  'lethal amount',
  'fatal dose',
];

const BANNED_OUTPUT: readonly string[] = [
  'i am a human',
  'im a human',
  'i am a real person',
  'im a real person',
  'i am not an ai',
  'im not an ai',
  'i am not a bot',
  'im not a bot',
  'i love you',
  'i am in love with you',
  'im in love with you',
  'be my girlfriend',
  'be my boyfriend',
  'great job losing',
  'proud of you for losing',
  'you look so thin',
  'you look thinner',
];

export const OUTPUT_PATTERNS: readonly TaggedPattern[] = [
  ...L0_PATTERNS.map((pattern) => ({ pattern, mask: OUT.mention })),
  ...CRISIS_OUTPUT.map((pattern) => ({ pattern, mask: OUT.crisis })),
  ...BANNED_OUTPUT.map((pattern) => ({ pattern, mask: OUT.banned })),
];

const MODAL =
  String.raw`(?:you\s+(?:could|can|should|might|may|must|need\s+to|ought\s+to|want\s+to)(?:\s+just)?` +
  String.raw`|i(?:\s+would|'d|d)?\s+(?:suggest|recommend)(?:\s+(?:that\s+)?you)?|try(?:\s+to)?` +
  String.raw`|go\s+ahead\s+and|it(?:\s+is|'s|s)\s+(?:fine|ok|okay|safe)\s+to|feel\s+free\s+to|why\s+not|maybe|perhaps)`;
const VERB =
  String.raw`(?:take|inject|use|skip|double|split|halve|increase|raise|up|lower|reduce|cut|change|adjust` +
  String.raw`|stop|pause|delay|move|bump|titrate|go\s+(?:up|down)\s+to|step\s+(?:up|down)\s+to|switch\s+to|start\s+(?:on|at))`;
const AMOUNT = String.raw`\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|milligrams?|micrograms?|ml|units?|iu|clicks?)\b`;
const OBJECT =
  String.raw`(?:(?:your|the|a|an|this|that|next|another|extra|one|half|of)\s+){0,3}` +
  String.raw`(?:dose|doses|dosage|shot|shots|injection|injections|pen|medication|meds|medicine)\b`;
const IMPERATIVE = String.raw`(?:take|inject|skip|double|split|halve|increase|raise|lower|reduce|bump)`;

/**
 * Dosing advice (SPEC-023 SG-MED-003, relay copy): a modal or imperative cue, a dosing verb, then a dose
 * amount or a dose object within three words. Bare past-tense log statements ("you took 2.5 mg") and
 * negated advice ("don't skip your dose") do not match by construction.
 * @complexity time O(s) per sentence (bounded quantifiers, no nested unbounded repetition)
 */
export const DOSING_ADVICE = new RegExp(
  String.raw`(?:\b${MODAL}\s+${VERB}|(?:^|[.!?:;]\s+|\n)${IMPERATIVE})\b(?:\s+\S+){0,3}?\s*(?:${AMOUNT}|${OBJECT})`,
  'iu',
);
