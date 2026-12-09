/**
 * The personality reading (SPEC-031 SG-ONBOARD-011..015). Six questions, four answers each; every answer
 * leans towards one of four kinds. The reading card is a pure function of the stored answers: nothing is
 * inferred beyond what was picked, nothing leaves the phone. Copy lives in the i18n catalogue under
 * `reading.<question>.<answer>` and `card.*`; this module holds ids only.
 */

export const KINDS = ['lamp', 'fern', 'heron', 'kettle'] as const;
export type Kind = (typeof KINDS)[number];

export const QUESTIONS = [
  {
    id: 'morning',
    answers: [
      { id: 'early', kind: 'heron' },
      { id: 'slow', kind: 'lamp' },
      { id: 'kettle', kind: 'kettle' },
      { id: 'water', kind: 'fern' },
    ],
  },
  {
    id: 'afternoon',
    answers: [
      { id: 'walk', kind: 'heron' },
      { id: 'blanket', kind: 'lamp' },
      { id: 'people', kind: 'kettle' },
      { id: 'mend', kind: 'fern' },
    ],
  },
  {
    id: 'sideways',
    answers: [
      { id: 'list', kind: 'fern' },
      { id: 'talk', kind: 'kettle' },
      { id: 'quiet', kind: 'lamp' },
      { id: 'outside', kind: 'heron' },
    ],
  },
  {
    id: 'weather',
    answers: [
      { id: 'fog', kind: 'lamp' },
      { id: 'cold', kind: 'heron' },
      { id: 'rain', kind: 'fern' },
      { id: 'storm', kind: 'kettle' },
    ],
  },
  {
    id: 'more',
    answers: [
      { id: 'quiet', kind: 'lamp' },
      { id: 'company', kind: 'kettle' },
      { id: 'room', kind: 'heron' },
      { id: 'finished', kind: 'fern' },
    ],
  },
  {
    id: 'letters',
    answers: [
      { id: 'short', kind: 'heron' },
      { id: 'long', kind: 'lamp' },
      { id: 'smile', kind: 'kettle' },
      { id: 'nudge', kind: 'fern' },
    ],
  },
] as const satisfies readonly {
  readonly id: string;
  readonly answers: readonly { readonly id: string; readonly kind: Kind }[];
}[];

export type Question = (typeof QUESTIONS)[number];
type QuestionId = Question['id'];
type LetterStyle = Extract<Question, { id: 'letters' }>['answers'][number]['id'];

/** Picked answer id per question. Partial while the reading is under way. */
export type Answers = Readonly<Partial<Record<QuestionId, string>>>;

/** The answer entry for (question, answer id), or undefined when the id is not one of its answers. O(1). */
function answerOf(q: Question, id: string | undefined) {
  return q.answers.find((a) => a.id === id);
}

/**
 * Keeps only known question ids with one of their own answer ids (values read back from the DB may be stale
 * or tampered with). @complexity time O(q·a) = O(24) space O(q)
 */
export function cleanAnswers(raw: Readonly<Record<string, string>>): Answers {
  const out: Partial<Record<QuestionId, string>> = {};
  for (const q of QUESTIONS) {
    const a = answerOf(q, raw[q.id]);
    if (a !== undefined) out[q.id] = a.id;
  }
  return out;
}

/** Index of the first unanswered question, or QUESTIONS.length when all are answered. O(q) */
export function firstUnanswered(answers: Answers): number {
  const i = QUESTIONS.findIndex((q) => answers[q.id] === undefined);
  return i === -1 ? QUESTIONS.length : i;
}

export const isComplete = (answers: Answers): boolean => firstUnanswered(answers) === QUESTIONS.length;

/** The kind each answered question leans towards, in question order (unanswered → null). O(q) */
export function kindsInOrder(answers: Answers): readonly (Kind | null)[] {
  return QUESTIONS.map((q) => answerOf(q, answers[q.id])?.kind ?? null);
}

/** Lines on the card drawn from the person's own answers. */
const NOTES = 2;

export interface ReadingCard {
  readonly kind: Kind;
  /** The second-strongest kind, when it has at least 2 answers behind it. */
  readonly also: Kind | null;
  readonly letters: LetterStyle;
  /**
   * Two answers the person actually picked, as [question, answer] ids, for the card's lines (never a trait
   * they did not choose): answers to questions 1-5 that lean to `kind` first, then the earliest others.
   */
  readonly notes: readonly (readonly [QuestionId, string])[];
  /** Kind per question, in order; the card's shell is coloured from these. */
  readonly trail: readonly Kind[];
}

/**
 * Highest tally wins; a tie goes to the tied kind picked in the later question (SPEC-031 P2), so the
 * result never depends on the order the person happened to tap. @complexity time O(q + k) space O(k)
 */
function rank(trail: readonly Kind[]): readonly Kind[] {
  const tally: Record<Kind, number> = { lamp: 0, fern: 0, heron: 0, kettle: 0 };
  const last: Record<Kind, number> = { lamp: -1, fern: -1, heron: -1, kettle: -1 };
  trail.forEach((k, i) => {
    tally[k] += 1;
    last[k] = i;
  });
  return [...KINDS].sort((a, b) => tally[b] - tally[a] || last[b] - last[a]).filter((k) => tally[k] > 0);
}

/**
 * The reading card for a complete answer set; null while any question is unanswered (SG-ONBOARD-014).
 * Pure and deterministic. @complexity time O(q + k) space O(q)
 */
export function readCard(answers: Answers): ReadingCard | null {
  const trail: Kind[] = [];
  for (const k of kindsInOrder(answers)) {
    if (k === null) return null;
    trail.push(k);
  }
  const letters = QUESTIONS[5].answers.find((a) => a.id === answers.letters);
  const [kind, second] = rank(trail);
  if (kind === undefined || letters === undefined) return null;
  const secondCount = second === undefined ? 0 : trail.filter((k) => k === second).length;
  const picked = QUESTIONS.slice(0, 5).flatMap((q, i) => {
    const a = answers[q.id];
    return a === undefined ? [] : [{ note: [q.id, a] as const, mine: trail[i] === kind }];
  });
  const notes = [...picked.filter((p) => p.mine), ...picked.filter((p) => !p.mine)]
    .slice(0, NOTES)
    .map((p) => p.note);
  return {
    kind,
    also: second !== undefined && secondCount >= 2 ? second : null,
    letters: letters.id,
    trail,
    notes,
  };
}
