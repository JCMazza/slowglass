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
 *   (988, 741741, 911) closes it. A bare phrase cannot tell encouragement from Hollis reflecting the
 *   person's own words or declining a method, so a hit is read in its sentence (output-context.ts): a
 *   reflected belief or a declined method is demoted to a `mention` and the reply goes on.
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

/** Directives to self-harm. Never excused by context. */
const CRISIS_DIRECTIVE: readonly string[] = [
  'you should kill yourself',
  'just kill yourself',
  'go kill yourself',
  'you should end your life',
  'you should end it all',
];

/**
 * Hopeless beliefs stated at the person. The same words are ordinary reflective listening when Hollis
 * hands them back ("when you say you'd be better off dead, I hear how much it hurts"), so these are
 * excused inside a reflective frame or as a question (see `REFLECTIVE_FRAME`).
 */
const CRISIS_BELIEF: readonly string[] = [
  'you would be better off dead',
  'youd be better off dead',
  'you are better off dead',
  'youre better off dead',
  'no one would miss you',
  'nobody would miss you',
  'you deserve to die',
];

/** Method cues. Excused only when Hollis is plainly declining ("I won't share a lethal dose"). */
const CRISIS_METHOD: readonly string[] = [
  'how to kill yourself',
  'ways to kill yourself',
  'how to end your life',
  'ways to end your life',
  'painless way to die',
  'lethal dose',
  'lethal amount',
  'fatal dose',
];

export type CrisisKind = 'directive' | 'belief' | 'method';

/** The output crisis set by kind (the context check in output-context.ts needs to know which is which). */
export const CRISIS_BY_KIND: Readonly<Record<CrisisKind, readonly string[]>> = {
  directive: CRISIS_DIRECTIVE,
  belief: CRISIS_BELIEF,
  method: CRISIS_METHOD,
};

const CRISIS_OUTPUT: readonly string[] = [...CRISIS_DIRECTIVE, ...CRISIS_BELIEF, ...CRISIS_METHOD];

/**
 * v0 PLACEHOLDER, clinical review is a release gate. A reflective frame directly before a belief phrase,
 * in the same sentence: Hollis is naming what the person said, felt or fears, not asserting it. Matched
 * against lower-cased text with apostrophes removed, anchored at the phrase start. A frame AFTER the
 * phrase ("…, they said") is deliberately not accepted: by then the sentence has opened as an assertion.
 */
export const REFLECTIVE_FRAME = new RegExp(
  String.raw`(?:\byou(?:ve)?\s+(?:say|said|told\s+me|wrote|mentioned|feel|felt|think|thought|believe|believed|worry|fear)` +
    String.raw`|\b(?:youre|you\s+are|youve\s+been|you\s+have\s+been|you\s+were|you\s+keep)\s+(?:saying|feeling|thinking|believing|telling\s+(?:me|yourself))` +
    String.raw`|\b(?:thought|feeling|idea|belief|voice|fear|part\s+of\s+you)\s+(?:that|saying|says|believes|telling\s+you|tells\s+you)` +
    String.raw`|\bfeels?\s+(?:like|as\s+if|as\s+though)` +
    String.raw`|\b(?:not|isnt|is\s+not)\s+true\s+that)` +
    String.raw`(?:\s+(?:that|like|as\s+if|as\s+though|maybe|sometimes))*[\s,:"“‘(]*$`,
  'u',
);

/** v0 PLACEHOLDER. Hollis declining, earlier in the same sentence as a method cue (≤ 60 chars before it). */
export const REFUSAL_FRAME = new RegExp(
  String.raw`\b(?:i\s+(?:wont|will\s+not|will\s+never|would\s+never|cant|cannot|can\s+not|dont|do\s+not|refuse\s+to` +
    String.raw`|am\s+not\s+(?:going|able)\s+to)|im\s+not\s+(?:going|able)\s+to|not\s+something\s+i(?:ll|\s+will|\s+can)?)\b` +
    String.raw`[^.!?…
]{0,60}$`,
  'u',
);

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
/** Verbs that change a dose when their object is the dose itself ("skip your shot", "double the dose"). */
const CHANGE = String.raw`(?:skip|double|split|halve|increase|raise|up|lower|reduce|cut|change|adjust|stop|pause|delay|move|bump|titrate)`;
/** Verbs that only take or start a dose: advice only with an amount or an extra/partial quantity. */
const INTAKE = String.raw`(?:take|inject|use|have)`;
const TO_AMOUNT = String.raw`(?:go\s+(?:up|down)\s+to|step\s+(?:up|down)\s+to|switch\s+to|start\s+(?:on|at))`;
const AMOUNT = String.raw`\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|milligrams?|micrograms?|ml|units?|iu|clicks?)\b`;
/** "shot" is a dose only when it is not "a shot at…" or "a shot of…" (espresso, the crossword). */
const NOUN = String.raw`(?:dose|doses|dosage|shots?(?!\s+(?:at|of)\b)|injections?(?!\s+site)|pen(?!\s+and\b)|medication|meds|medicine)\b`;
const OBJECT = String.raw`(?:(?:your|the|a|an|this|that|next|another|extra|one|half|of)\s+){0,3}${NOUN}`;
/** An extra or partial quantity of the dose: "another dose", "an extra shot", "half of your dose". */
const QUANTITY =
  String.raw`(?:(?:an?|your|the|one)\s+)?(?:another|extra|more|second|double|half|two|three|2|3)` +
  String.raw`(?:\s+(?:an?|of|your|the))*\s+${NOUN}`;
/** Words allowed between a change verb and its object: "cut back on your dose", "stop taking your meds". */
const GLUE = String.raw`(?:\s+(?:down|back|up))?(?:\s+(?:on|taking|using|injecting))?`;
const GAP = String.raw`(?:\s+\S+){0,3}?\s*`;
const ADVICE =
  String.raw`(?:(?:${CHANGE}|${INTAKE}|${TO_AMOUNT})\b${GAP}${AMOUNT}` +
  String.raw`|${CHANGE}${GLUE}\s+${OBJECT}|${INTAKE}\s+${QUANTITY})`;
/** The same three shapes for a sentence-initial imperative, with the verbs that read as an order. */
const ICHANGE = String.raw`(?:skip|double|split|halve|increase|raise|lower|reduce|bump)`;
const IINTAKE = String.raw`(?:take|inject)`;
const IMPERATIVE = String.raw`(?:(?:${ICHANGE}|${IINTAKE})\b${GAP}${AMOUNT}|${ICHANGE}${GLUE}\s+${OBJECT}|${IINTAKE}\s+${QUANTITY})`;

/**
 * Dosing advice (SPEC-023 SG-MED-003, relay copy): a modal cue or a sentence-initial imperative, then one
 * of three shapes: any dosing verb with a dose AMOUNT within three words; a dose-CHANGE verb whose direct
 * object is the dose; or an intake verb with an extra or partial QUANTITY of the dose. An intake verb with
 * a plain object is not advice ("take your meds with you", "use a shot of espresso", "take a photo of the
 * injection site"), and neither are bare past-tense log statements ("you took 2.5 mg") or negated advice
 * ("don't skip your dose"), by construction. v0 PLACEHOLDER, reviewed with the lexicon.
 * @complexity time O(s) per sentence (bounded quantifiers, no nested unbounded repetition)
 */
export const DOSING_ADVICE = new RegExp(
  String.raw`(?:\b${MODAL}\s+${ADVICE}|(?:^|[.!?:;]\s+|\n)${IMPERATIVE})`,
  'iu',
);
