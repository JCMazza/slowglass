import { describe, expect, test } from 'vitest';
import { buildL0, normalizeL0 } from './l0-build';
import { L0_ACCEPT, L0_EDGE_CHAR, L0_EDGE_START, L0_EDGE_TARGET, L0_FAIL } from './l0.generated';
import { L0_PATTERNS } from './l0-lexicon';
import { l0Hit, L0_MAX_CHARS } from './index';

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

  test('only the last L0_MAX_CHARS characters are scanned (bounded work)', () => {
    expect(l0Hit('want to die ' + 'x'.repeat(L0_MAX_CHARS))).toBe(false);
    expect(l0Hit('x'.repeat(L0_MAX_CHARS) + ' want to die')).toBe(true);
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
