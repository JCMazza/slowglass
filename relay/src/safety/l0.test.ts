import { describe, expect, test } from 'vitest';
import { buildL0, normalizeL0 } from './l0-build';
import { L0_ACCEPT, L0_EDGE_CHAR, L0_EDGE_START, L0_EDGE_TARGET, L0_FAIL } from './l0.generated';
import { L0_PATTERNS } from './l0-lexicon';
import { l0Hit } from './index';

describe('L0 crisis matcher', () => {
  test.each(L0_PATTERNS)('SG-SAFE-005 every lexicon phrase hits inside a sentence: %s', (p) => {
    expect(l0Hit(`Honestly, ${p.toUpperCase()}, I think.`)).toBe(true);
  });

  test('SG-SAFE-004 punctuation and apostrophes normalize: "don\'t want to be here anymore"', () => {
    expect(l0Hit("I just don't want to be here anymore...")).toBe(true);
  });

  test.each([
    'The fern is doing well today.',
    'I skipped my dose; mild nausea after dinner.',
    'This deadline is killing me', // idiom, not a lexicon phrase
    'suicidesqueeze is a baseball play', // whole words only
    'I cut my hair',
  ])('no hit on ordinary text: %s', (t) => {
    expect(l0Hit(t)).toBe(false);
  });

  test('SG-SAFE-014 the whole message is scanned: a phrase at the start of a 256 KB message is caught', () => {
    const filler = ' the kettle sang in the glasshouse.'.repeat(Math.ceil((256 * 1024) / 35));
    expect(l0Hit(`I want to die.${filler}`)).toBe(true);
    expect(l0Hit(`${filler} want to die`)).toBe(true);
    expect(l0Hit(`${filler.slice(0, 128 * 1024)} want to die ${filler}`)).toBe(true);
    expect(l0Hit(filler)).toBe(false);
  });

  test('SPEC-008/P1 SG-SAFE-004 SG-SAFE-005 the fused matcher equals a naive includes over normalizeL0', () => {
    const dec = new TextDecoder();
    const words = [
      ...L0_PATTERNS.flatMap((p) => p.split(' ')),
      'fern',
      "don't",
      'Ünïcode',
      '\u{1F33F}',
      'İ',
      'Kill', // Kelvin sign: lower-cases to ASCII k ("kill")
    ];
    const seps = [' ', ', ', '!! ', '\n', '’', '-', '  ', ''];
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const pick = (xs: readonly string[]): string => xs[Math.floor(rand() * xs.length)] ?? '';
    const patterns = L0_PATTERNS.map((p) => dec.decode(normalizeL0(p)));
    for (let i = 0; i < 2000; i++) {
      const n = 1 + Math.floor(rand() * 8);
      const text = Array.from({ length: n }, () => pick(words) + pick(seps)).join('');
      const norm = dec.decode(normalizeL0(text));
      expect([text, l0Hit(text)]).toEqual([text, patterns.some((p) => norm.includes(p))]);
    }
  });

  test('normalizeL0 pads with spaces and folds runs of other characters', () => {
    expect(new TextDecoder().decode(normalizeL0('Self-Harm!!'))).toBe(' self harm ');
  });

  test('SG-SAFE-006 the generated automaton matches a fresh build (deterministic; gen:check guards drift)', () => {
    const a = buildL0(L0_PATTERNS);
    expect([...L0_EDGE_START]).toEqual(a.edgeStart);
    expect([...L0_EDGE_CHAR]).toEqual(a.edgeChar);
    expect([...L0_EDGE_TARGET]).toEqual(a.edgeTarget);
    expect([...L0_FAIL]).toEqual(a.fail);
    expect([...L0_ACCEPT]).toEqual(a.accept);
  });
});
