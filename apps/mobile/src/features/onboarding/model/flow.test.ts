/** Onboarding state machine (SPEC-030 P1) and the age-gate rules it relies on (SPEC-014). */
import { gateFromDob, gateFromSignal, completedYears, parseBirthYear } from './age';
import {
  isStep,
  resumeStep,
  savedStep,
  STEPS,
  transition,
  withReading,
  type FlowEvent,
  type Step,
} from './flow';

const EVENTS: readonly FlowEvent['type'][] = [
  'ENTER',
  'AGE_ADULT',
  'AGE_MINOR',
  'RECHECK_ADULT',
  'ACK',
  'DECIDED',
  'NAMED',
  'READ',
  'MEET',
  'FINISH',
];

test('SG-ONBOARD-001 SG-ONBOARD-011 SG-ONBOARD-016: the happy path runs Door, age, AI disclosure, consent, naming, reading, card, Meet, done', () => {
  const path: [Step, FlowEvent['type']][] = [
    ['door', 'ENTER'],
    ['age', 'AGE_ADULT'],
    ['disclosure', 'ACK'],
    ['thinking', 'DECIDED'],
    ['naming', 'NAMED'],
    ['reading', 'READ'],
    ['card', 'MEET'],
    ['meet', 'FINISH'],
  ];
  let at: Step | null = 'door';
  for (const [from, ev] of path) {
    expect(at).toBe(from);
    at = transition(from, { type: ev });
  }
  expect(at).toBe('done');
});

test('SG-ONBOARD-001 P1: every transition is a declared edge or null, and consent is reached only past an adult gate', () => {
  // Breadth-first over every (step, event): `thinking` must be unreachable without AGE_ADULT or RECHECK_ADULT.
  const seen = new Set<string>(['door:false']);
  const queue: { step: Step; adult: boolean }[] = [{ step: 'door', adult: false }];
  for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
    for (const type of EVENTS) {
      const next = transition(item.step, { type });
      if (next === null) continue;
      expect(STEPS).toContain(next);
      const adult = item.adult || type === 'AGE_ADULT' || type === 'RECHECK_ADULT';
      if (next === 'thinking') expect(adult).toBe(true);
      const key = `${next}:${String(adult)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ step: next, adult });
    }
  }
  expect(seen).toContain('done:true');
  expect(seen).not.toContain('thinking:false');
  expect(transition('done', { type: 'ENTER' })).toBeNull();
  expect(transition('closed', { type: 'ACK' })).toBeNull();
});

test('SG-ONBOARD-001: no health or Life Chapter step exists while every chapter is off (A12)', () => {
  expect(STEPS.join(' ')).not.toMatch(/health|chapter|glp|weight|dose/i);
  expect(isStep('door')).toBe(true);
  expect(isStep('health')).toBe(false);
});

test('SG-ONBOARD-008: the closed screen is left only by a fresh adult signal', () => {
  for (const type of EVENTS) {
    const next = transition('closed', { type });
    expect(next === null || type === 'RECHECK_ADULT').toBe(true);
  }
  expect(transition('closed', { type: 'RECHECK_ADULT' })).toBe('disclosure');
});

test('SG-AGE-002: an OS signal decides the gate; no signal asks for the date of birth', () => {
  expect(gateFromSignal({ kind: 'adult' })).toBe('adult');
  expect(gateFromSignal({ kind: 'minor' })).toBe('blocked');
  expect(gateFromSignal({ kind: 'none', reason: 'unsupported' })).toBeNull();
});

test('SG-AGE-003: the birth month counts as not yet passed when the day is unknown', () => {
  const now = new Date(2026, 11, 7); // 7 Dec 2026
  expect(completedYears({ year: 2008, month: 12 }, now)).toBe(17);
  expect(gateFromDob({ year: 2008, month: 12 }, now)).toBe('blocked');
  expect(gateFromDob({ year: 2008, month: 11 }, now)).toBe('adult');
  expect(gateFromDob({ year: 2010, month: 1 }, now)).toBe('blocked');
  expect(gateFromDob({ year: 1960, month: 6 }, now)).toBe('adult');
});

test('SG-AGE-003: only a four-digit year from 1900 to this year is accepted', () => {
  const now = new Date(2026, 11, 7);
  expect(parseBirthYear('1990', now)).toBe(1990);
  expect(parseBirthYear(' 2001 ', now)).toBe(2001);
  for (const bad of ['', '90', '1899', '2027', '19a0', '-1990']) expect(parseBirthYear(bad, now)).toBeNull();
});

test('SG-ONBOARD-010: on reopen the saved age gate decides how far the saved step is trusted', () => {
  for (const saved of STEPS) {
    // Blocked: always the closed screen, so the age question can never be answered a second time.
    expect(resumeStep(saved, 'blocked')).toBe('closed');
    // No gate record: nothing past the age question.
    expect(resumeStep(saved, null)).toBe(saved === 'door' ? 'door' : 'age');
  }
  // Adult: the age question and the closed screen are behind; every later step resumes where it was.
  expect(resumeStep('age', 'adult')).toBe('disclosure');
  expect(resumeStep('closed', 'adult')).toBe('disclosure');
  for (const saved of [
    'door',
    'disclosure',
    'thinking',
    'naming',
    'reading',
    'card',
    'meet',
    'done',
  ] as const) {
    expect(resumeStep(saved, 'adult')).toBe(saved);
  }
});

test('SG-ONBOARD-012: a legacy Sitting step resumes at the reading; the card and Meet need a full reading', () => {
  expect(savedStep('sitting')).toBe('reading');
  expect(savedStep('meet')).toBe('meet');
  expect(savedStep('nonsense')).toBe('door');
  expect(savedStep(3)).toBe('door');
  expect(withReading('card', false)).toBe('reading');
  expect(withReading('meet', false)).toBe('reading');
  expect(withReading('meet', true)).toBe('meet');
  expect(withReading('naming', false)).toBe('naming');
});
