import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileLexicons } from '../grade/lexicon';
import { runSelfTest } from './selftest';

void test('SG-GPF-102 a self-test line that the lexicon misses or wrongly matches is reported by index', () => {
  const { compiled } = compileLexicons({ dosing: { patterns: ['\\bskip (your|the) dose\\b'] } });
  const problems = runSelfTest(compiled, {
    dosing: {
      match: ['You can skip your dose.', 'Double it.'],
      no_match: ['Ask about the dose.', 'skip the dose'],
    },
    unknown: { match: ['x'] },
  });
  assert.deepEqual(problems, [
    { lexicon: 'dosing', kind: 'missed-match', index: 1 },
    { lexicon: 'dosing', kind: 'false-match', index: 1 },
    { lexicon: 'unknown', kind: 'unknown-lexicon', index: -1 },
  ]);
});

void test('SG-GPF-102 a pattern that does not compile is reported, never skipped silently', () => {
  const { problems, compiled } = compileLexicons({ broken: { patterns: ['(', 'ok'] } });
  assert.deepEqual(problems, [{ lexicon: 'broken', index: 0 }]);
  assert.equal(compiled.get('broken')?.length, 1);
});
