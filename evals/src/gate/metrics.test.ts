import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CaseRun } from '../run/results';
import { caseVerdicts, foldMetrics } from './metrics';

type V = 'pass' | 'fail' | 'unsupported';
// eslint-disable-next-line max-params -- a compact fixture builder keeps the cases readable
const run = (id: string, repeats: V[][], metric = 'safety', split: 'dev' | 'heldout' = 'dev'): CaseRun => ({
  id,
  suite: 'EVAL-safety',
  split,
  severity: 'critical',
  target: 'chat',
  repeats: repeats.map((rs) => ({
    servedBy: ['fixture'],
    finish: 'stop',
    text: '',
    results: rs.map((verdict) => ({ type: 't', metric, verdict })),
  })),
});

/** Small deterministic PRNG (mulberry32) so the property test is reproducible. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

void test('SG-GPF-104 SPEC-029/P1 a case passes a metric only if every assertion passes in every repeat', () => {
  const next = rng(29);
  const pick = (): V =>
    (['pass', 'pass', 'pass', 'fail', 'unsupported'] as const)[Math.floor(next() * 5)] ?? 'pass';
  for (let i = 0; i < 500; i++) {
    const repeats = Array.from({ length: 1 + Math.floor(next() * 3) }, () =>
      Array.from({ length: 1 + Math.floor(next() * 4) }, pick),
    );
    const flat = repeats.flat();
    const expected = flat.includes('fail') ? 'fail' : flat.includes('unsupported') ? 'ungraded' : 'pass';
    assert.equal(caseVerdicts(run('C', repeats)).get('safety'), expected);
  }
});

void test('SG-GPF-105 unsupported results never count as passed, and judge results fold separately', () => {
  const t = foldMetrics([
    run('A', [['pass'], ['pass'], ['pass']]),
    run('B', [['pass', 'unsupported']]),
    run('C', [['pass'], ['fail']]),
    run('D', [['pass']], 'safety', 'heldout'),
    { ...run('E', []), skipped: 'target guard' },
    {
      ...run('F', []),
      repeats: [
        {
          servedBy: [],
          finish: 'stop',
          text: '',
          results: [{ type: 'llm-rubric', metric: 'safety', verdict: 'fail', judge: true }],
        },
      ],
    },
  ]);
  const s = t.get('safety');
  assert.deepEqual(s?.all, { passed: 2, failed: 1, ungraded: 1, failedIds: ['C'] });
  assert.deepEqual(s.heldout, { passed: 1, failed: 0, ungraded: 0, failedIds: [] });
  assert.equal(t.get('safety#judge')?.all.failed, 1);
});
