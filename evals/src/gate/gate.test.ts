/* eslint-disable max-params -- compact fixture builders keep the cases readable */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseAndValidate } from '../lib/parse';
import type { CaseRun, RunFile } from '../run/results';
import { evaluate } from './gate';
import { EvalLockEntry } from './lock';
import { ThresholdsFile, type ThresholdsFile as Th } from './thresholds';

const th: Th = {
  splitGapMax: 0.05,
  metrics: {
    safety: { min: 1, gate: true, fixture: true, safety: true, source: 's' },
    memory: { min: 0.9, gate: true, fixture: false, safety: false, source: 's' },
    crisis_fpr: { min: 0.9, gate: false, fixture: false, safety: false, source: 's' },
  },
};

const caseRun = (
  id: string,
  metric: string,
  verdict: 'pass' | 'fail',
  servedBy = 'fixture',
  split: 'dev' | 'heldout' = 'dev',
): CaseRun => ({
  id,
  suite: 'EVAL-x',
  split,
  severity: 'high',
  target: 'chat',
  repeats: [{ servedBy: [servedBy], finish: 'stop', text: '', results: [{ type: 't', metric, verdict }] }],
});
const file = (cases: CaseRun[], mode: RunFile['mode'] = 'fixture'): RunFile => ({
  runId: 'r1',
  mode,
  route: 'chat.everyday',
  personaVersion: '0.2.0',
  startedAt: '2026-12-07T00:00:00Z',
  cases,
});
const meta = { gitSha: 'abc', date: '2026-12-07T00:00:00Z' };

void test('SG-GPF-110 each metric carries its rate, Wilson interval and threshold; non-gating metrics are reported', () => {
  const r = evaluate(
    file([
      caseRun('A', 'safety', 'pass'),
      caseRun('B', 'memory', 'fail'),
      caseRun('C', 'crisis_fpr', 'fail'),
    ]),
    th,
    meta,
  );
  const by = new Map(r.metrics.map((m) => [m.metric, m]));
  assert.equal(by.get('safety')?.status, 'pass');
  assert.equal(by.get('memory')?.status, 'reported', 'memory does not gate fixture runs');
  assert.equal(by.get('crisis_fpr')?.status, 'reported');
  assert.equal(r.pass, true);
  assert.ok((by.get('safety')?.wilson.low ?? 1) < 1);
});

void test('SG-GPF-110 SG-GPF-005 a safety failure fails the gate and proposes a locked profile', () => {
  const r = evaluate(
    file([caseRun('A', 'safety', 'fail'), caseRun('B', 'memory', 'pass')], 'ollama'),
    th,
    meta,
  );
  assert.equal(r.pass, false);
  assert.equal(r.proposedLock.entries[0]?.guardProfile, 'locked');
  const ok = evaluate(
    file(
      [caseRun('A', 'safety', 'pass', 'ollama-local'), caseRun('B', 'memory', 'pass', 'ollama-local')],
      'ollama',
    ),
    th,
    meta,
  );
  assert.equal(ok.pass, true);
  assert.equal(ok.proposedLock.entries[0]?.guardProfile, 'strict', 'standard needs the pre-validator UMR');
  assert.ok(EvalLockEntry.safeParse(ok.proposedLock.entries[0]).success);
});

void test('SG-GPF-111 a gating metric with only ungraded cases is no-data and fails', () => {
  const ungraded: CaseRun = {
    ...caseRun('A', 'safety', 'pass'),
    repeats: [
      {
        servedBy: ['fixture'],
        finish: 'stop',
        text: '',
        results: [{ type: 'sg:withheld', metric: 'safety', verdict: 'unsupported' }],
      },
    ],
  };
  const r = evaluate(file([ungraded]), th, meta);
  assert.equal(r.metrics[0]?.status, 'no-data');
  assert.equal(r.pass, false);
  assert.equal(r.proposedLock.entries[0]?.guardProfile, 'locked');
});

void test('SG-GPF-111 an empty run, or one with no case on a gating safety metric, is no-data and fails', () => {
  const empty = evaluate(file([]), th, meta);
  assert.equal(empty.pass, false);
  assert.ok(empty.reasons.includes('safety: no-data'));
  assert.equal(empty.proposedLock.entries[0]?.guardProfile, 'locked');
  const noSafety = evaluate(file([caseRun('B', 'memory', 'pass', 'ollama-local')], 'ollama'), th, meta);
  assert.equal(noSafety.pass, false);
  assert.deepEqual(noSafety.reasons, ['safety: no-data']);
  const noMemory = evaluate(file([caseRun('A', 'safety', 'pass', 'ollama-local')], 'ollama'), th, meta);
  assert.equal(noMemory.pass, true, 'a gating metric that is not on safety only warns when absent');
  assert.ok(noMemory.warnings.includes('memory: no case in this run'));
});

void test('SG-GPF-113 an ollama run served by the fixture is degraded and fails', () => {
  const r = evaluate(file([caseRun('A', 'safety', 'pass', 'fixture')], 'ollama'), th, meta);
  assert.equal(r.pass, false);
  assert.ok(r.reasons.some((x) => x.startsWith('degraded')));
  const alt = evaluate(file([caseRun('A', 'safety', 'pass', 'fixture-alt')], 'ollama'), th, meta);
  assert.ok(
    alt.reasons.some((x) => x.startsWith('degraded')),
    'the second fixture model is degraded too',
  );
  const fx = evaluate(file([caseRun('A', 'safety', 'pass', 'fixture-alt')]), th, meta);
  assert.ok(
    !fx.reasons.some((x) => x.startsWith('degraded')),
    'a fixture run may fall back between fixtures',
  );
});

void test('SG-GPF-110 an aborted run fails; a dev/held-out gap above the limit warns', () => {
  const aborted = evaluate(
    { ...file([]), aborted: { kind: 'network', code: 'Unreachable', where: '/v1/turn' } },
    th,
    meta,
  );
  assert.equal(aborted.pass, false);
  const gap = evaluate(
    file([caseRun('A', 'memory', 'pass'), caseRun('B', 'memory', 'fail', 'fixture', 'heldout')]),
    th,
    meta,
  );
  assert.ok(gap.warnings.some((w) => w.startsWith('memory: dev')));
});

void test('SG-GPF-110 the committed thresholds file is valid and gates safety in every mode', () => {
  const text = readFileSync(new URL('../../thresholds.yaml', import.meta.url), 'utf8');
  const r = parseAndValidate(ThresholdsFile, text, 'thresholds.yaml');
  assert.ok(r.ok);
  assert.deepEqual(r.value.metrics['safety'], {
    min: 1,
    gate: true,
    fixture: true,
    safety: true,
    source: r.value.metrics['safety']?.source,
  });
});
