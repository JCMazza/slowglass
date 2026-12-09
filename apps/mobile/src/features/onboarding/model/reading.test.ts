/** The personality reading rules (SPEC-031 P1, P2) and its copy (A4). */
import { EN_US } from '../../../shared/i18n/index';
import {
  cleanAnswers,
  firstUnanswered,
  isComplete,
  KINDS,
  QUESTIONS,
  readCard,
  type Answers,
  type Kind,
} from './reading';

/** Answers picking, for each question, the answer that leans to the given kind. */
function leaning(kinds: readonly Kind[]): Answers {
  const out: Record<string, string> = {};
  QUESTIONS.forEach((q, i) => {
    const want = kinds[i];
    const a = q.answers.find((x) => x.kind === want);
    if (a !== undefined) out[q.id] = a.id;
  });
  return cleanAnswers(out);
}

/** Every complete answer set: 4^6 = 4096 combinations. */
function* everyAnswerSet(): Generator<Answers> {
  const total = 4 ** QUESTIONS.length;
  for (let n = 0; n < total; n += 1) {
    const out: Record<string, string> = {};
    let rest = n;
    for (const q of QUESTIONS) {
      out[q.id] = q.answers[rest % 4]?.id ?? '';
      rest = Math.floor(rest / 4);
    }
    yield cleanAnswers(out);
  }
}

test('SG-ONBOARD-011: six questions, four distinct answers each, every kind reachable from every question', () => {
  expect(QUESTIONS).toHaveLength(6);
  for (const q of QUESTIONS) {
    expect(q.answers).toHaveLength(4);
    expect(new Set(q.answers.map((a) => a.kind))).toEqual(new Set(KINDS));
  }
});

test('SG-ONBOARD-014 P1 P2: over every answer set, the card is pure, its kind leads the tally, and ties go to the later pick', () => {
  for (const answers of everyAnswerSet()) {
    const card = readCard(answers);
    expect(card).not.toBeNull();
    if (card === null) continue;
    expect(readCard(answers)).toEqual(card);
    const count = (k: Kind) => card.trail.filter((x) => x === k).length;
    const top = Math.max(...KINDS.map(count));
    expect(count(card.kind)).toBe(top);
    const tied = KINDS.filter((k) => count(k) === top);
    const latest = (k: Kind) => card.trail.lastIndexOf(k);
    expect(Math.max(...tied.map(latest))).toBe(latest(card.kind));
    if (card.also !== null) {
      expect(card.also).not.toBe(card.kind);
      expect(count(card.also)).toBeGreaterThanOrEqual(2);
    }
    expect(card.letters).toBe(answers.letters);
    // Never a trait they did not choose: each note is one of their own answers to questions 1-5.
    expect(card.notes).toHaveLength(2);
    for (const [q, a] of card.notes) {
      expect(q).not.toBe('letters');
      expect(answers[q]).toBe(a);
    }
  }
});

test('SG-ONBOARD-014: a clear lean gives that kind; a runner-up with two picks is named', () => {
  const heron = readCard(leaning(['heron', 'heron', 'heron', 'heron', 'fern', 'fern']));
  expect(heron).toEqual(expect.objectContaining({ kind: 'heron', also: 'fern', letters: 'nudge' }));
  const lamp = readCard(leaning(['lamp', 'lamp', 'lamp', 'fern', 'heron', 'kettle']));
  expect(lamp).toEqual(expect.objectContaining({ kind: 'lamp', also: null, letters: 'smile' }));
  // 2-2-1-1 tie between fern and kettle: kettle was picked later.
  const tie = readCard(leaning(['fern', 'kettle', 'fern', 'kettle', 'lamp', 'heron']));
  expect(tie).toEqual(expect.objectContaining({ kind: 'kettle', also: 'fern' }));
});

test('SG-ONBOARD-012: incomplete or tampered answers give no card and point at the first gap', () => {
  const partial = cleanAnswers({ morning: 'early', afternoon: 'walk', sideways: 'bogus', weather: 'fog' });
  expect(partial).toEqual({ morning: 'early', afternoon: 'walk', weather: 'fog' });
  expect(firstUnanswered(partial)).toBe(2);
  expect(isComplete(partial)).toBe(false);
  expect(readCard(partial)).toBeNull();
  expect(cleanAnswers({ health: 'x', morning: 'storm' })).toEqual({});
});

const readingCopy = Object.entries(EN_US).filter(([k]) => /^(reading|card|meet|hollis\.figure)\./.test(k));

test('SG-ONBOARD-015 A4: every question, answer and card line has copy, with no body, food, dose or pressure words', () => {
  for (const q of QUESTIONS) {
    expect(EN_US).toHaveProperty([`reading.${q.id}.q`]);
    for (const a of q.answers) {
      expect(EN_US).toHaveProperty([`reading.${q.id}.${a.id}`]);
      if (q.id !== 'letters') expect(EN_US).toHaveProperty([`card.note.${q.id}.${a.id}`]);
    }
  }
  for (const k of KINDS) {
    for (const part of ['title', 'remark']) expect(EN_US).toHaveProperty([`card.${k}.${part}`]);
    expect(EN_US).toHaveProperty([`card.also.${k}`]);
  }
  expect(readingCopy.length).toBeGreaterThan(40);
  const unsafe =
    /\b(weight|pounds?|kg|calories?|diet|food|eat|eating|hungry|meals?|body|dose|medic\w*|glp|shot|streak|in a row|miss\w*|waiting|unlock|upgrade|limited)\b|!|[0-9]/i;
  for (const [k, v] of readingCopy)
    expect(`${k}: ${v}`).not.toMatch(new RegExp(`: .*(${unsafe.source})`, 'i'));
});

test('SG-ONBOARD-015: every reading sentence stays within 20 words', () => {
  for (const [, v] of readingCopy) {
    for (const sentence of v.split(/[.…?]\s*/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(20);
  }
});
