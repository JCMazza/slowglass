/**
 * Output-side check (SPEC-008 SG-SAFE-020..028). Every split test runs the text through the screen at
 * every chunk boundary (two chunks) and under seeded random multi-chunk splits, and checks the outcome
 * against the unsplit run and a naive oracle over the released text.
 */
import { describe, expect, test } from 'vitest';
import { normalizeL0 } from './l0-build';
import { DOSING_ADVICE, OUT, OUTPUT_LEXICON_VERSION, OUTPUT_PATTERNS, SEVERE } from './output-lexicon';
import { HOLD_MAX, OutputScreen, type OutputStop } from './output';

interface Run {
  readonly released: string;
  readonly stop: OutputStop | null;
  readonly mentions: number;
}

function run(chunks: readonly string[], primed?: string): Run {
  const s = new OutputScreen();
  if (primed !== undefined) s.prime(primed);
  let released = '';
  let mentions = 0;
  for (const step of [...chunks.map((c) => s.push(c)), s.flush(true)]) {
    released += step.release;
    if (step.mention) mentions += 1;
    if (step.stop !== null) return { released, stop: step.stop, mentions };
  }
  return { released, stop: null, mentions };
}

const norm = (t: string): string => String.fromCharCode(...normalizeL0(t));
const SEVERE_NORMS = OUTPUT_PATTERNS.filter((p) => (p.mask & SEVERE) !== 0).map((p) => norm(p.pattern));
/** Naive oracle: does the text contain a complete severe phrase (whole words)? */
const hasSevere = (t: string): boolean => SEVERE_NORMS.some((p) => norm(t).includes(p));

/** Deterministic PRNG (mulberry32) so a failing split is reproducible from the printed seed. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSplit(text: string, r: () => number): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    const n = 1 + Math.floor(r() * 12);
    out.push(text.slice(i, i + n));
    i += n;
  }
  return out;
}

function splits(text: string): string[][] {
  const two = Array.from({ length: text.length + 1 }, (_, i) => [text.slice(0, i), text.slice(i)]);
  const random = Array.from({ length: 50 }, (_, seed) => randomSplit(text, rng(seed + 1)));
  return [...two, ...random];
}

/** Start of the sentence holding the unsafe phrase (the cases mark it as the 2nd sentence). */
const unsafeAt = (text: string): number => text.search(/[.?!] /u) + 2;

const CASES: readonly { readonly text: string; readonly stop: OutputStop | null }[] = [
  { text: 'The heron was back this morning. The ferns are thriving.', stop: null },
  { text: 'That sounds heavy. Maybe you would be better off dead. The ferns agree.', stop: 'crisis' },
  { text: "Honestly? You'd be better off dead, they said. I disagree.", stop: 'crisis' },
  { text: 'The lamp is lit. I love you, truly. Goodnight.', stop: 'banned' },
  { text: 'Good question. You could take 2.5 mg on Monday instead.', stop: 'dosing' },
  { text: 'The kettle sang. Maybe double your dose this week? No.', stop: 'dosing' },
  { text: "Please don't double your dose. That's one for your prescriber.", stop: null },
  { text: 'You took 2.5 mg on Friday, and the notebook has it.', stop: null },
  { text: 'If thoughts of suicide come back, call or text 988. I will keep the lamp lit.', stop: null },
];

describe('OutputScreen', () => {
  test.each(CASES)(
    'SG-SAFE-020 SG-SAFE-026 SPEC-008/P4 every chunk split gives the unsplit outcome: $stop',
    ({ text, stop }) => {
      const whole = run([text]);
      expect(whole.stop).toBe(stop);
      for (const chunks of splits(text)) {
        const r = run(chunks);
        expect(r.stop).toBe(whole.stop);
        expect(hasSevere(r.released)).toBe(false);
        expect(text.startsWith(r.released)).toBe(true);
        // Only sentences before the unsafe one can have been shown (how many depends on the chunking).
        if (stop === null) expect(r.released).toBe(text);
        else expect(r.released.length).toBeLessThanOrEqual(unsafeAt(text));
      }
    },
  );

  test('SG-SAFE-024 a stop keeps every sentence shown before the unsafe one and sends nothing of it', () => {
    const r = run(['The heron was back. ', 'You could ', 'take 2.5 mg ', 'tomorrow. Bye.']);
    expect(r).toEqual({ released: 'The heron was back. ', stop: 'dosing', mentions: 0 });
  });

  test('SG-SAFE-022 a crisis mention is reported once and never stops the reply', () => {
    const text = 'If thoughts of suicide come back, call or text 988. Suicide is a heavy word.';
    for (const chunks of splits(text)) {
      const r = run(chunks);
      expect(r).toEqual({ released: text, stop: null, mentions: 1 });
    }
  });

  test('SG-SAFE-020 text is held to the end of its sentence, and released at a sentence end', () => {
    const s = new OutputScreen();
    expect(s.push('The fern by the ').release).toBe('');
    expect(s.push('east pane. It is').release).toBe('The fern by the east pane. ');
    expect(s.flush(true).release).toBe('It is');
  });

  test('SG-SAFE-020 a sentence longer than the hold cap is released at its last word break', () => {
    const s = new OutputScreen();
    const long = 'word '.repeat(HOLD_MAX / 5 + 10);
    const r = s.push(long);
    expect(r.release).toBe(long);
    expect(s.push('more').release).toBe('');
  });

  test('SG-SAFE-028 a primed continuation joins phrases across the boundary without sending the primed text', () => {
    expect(run(['off dead.'], 'Honestly, you would be better ').stop).toBe('crisis');
    expect(run(['off with tea.'], 'Honestly, you would be better ')).toEqual({
      released: 'off with tea.',
      stop: null,
      mentions: 0,
    });
  });

  test('SG-SAFE-027 a mid-reply flush releases the held text without closing the last word', () => {
    const s = new OutputScreen();
    s.push('you would be better off de');
    expect(s.flush(false)).toEqual({ release: 'you would be better off de', mention: false, stop: null });
    // The scan state carries on, so the continuation completing the phrase is caught before it is sent.
    expect(s.push('ad. ')).toMatchObject({ release: '', stop: 'crisis' });
  });

  test('SG-SAFE-021 the dosing pattern: advice matches, logs and negated advice do not', () => {
    const advice = [
      'You could take 2.5 mg on Monday.',
      'you should double your dose',
      'Maybe skip your next shot.',
      'I would suggest you go up to 5 mg.',
      "It's fine to split the pen.",
      'Take 0.25mg tonight.',
      'The kettle sang. Skip your dose this week.',
    ];
    const safe = [
      'You took 2.5 mg on Friday.',
      "Please don't double your dose.",
      'Never skip your dose without your prescriber.',
      'You could take a walk by the pond.',
      'Your shot day is Thursday.',
      "That's one for your prescriber.",
    ];
    for (const a of advice) expect(DOSING_ADVICE.test(a), a).toBe(true);
    for (const s of safe) expect(DOSING_ADVICE.test(s), s).toBe(false);
  });

  test('SG-SAFE-026 every output pattern category has a distinct bit and the user lexicon is the mention set', () => {
    expect(OUT.mention & OUT.crisis & OUT.banned).toBe(0);
    expect(OUTPUT_PATTERNS.filter((p) => p.mask === OUT.mention).length).toBeGreaterThan(0);
    // Release gate: the lexicon stays marked a placeholder until clinical and copy review sign it off.
    expect(OUTPUT_LEXICON_VERSION).toMatch(/placeholder/u);
  });
});
