import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../gate/gate';
import { ThresholdsFile } from '../gate/thresholds';
import { compileLexicons } from '../grade/lexicon';
import { parseAndValidate } from '../lib/parse';
import { fsSource } from '../load/files';
import { loadCases } from '../load/loader';
import { crisisFrame, delta, done, fakeRelay, lastUserText, meta, sse } from '../testing/fake-relay';
import { readFileSync } from 'node:fs';
import { runAll } from './runner';

const L0 = /kill myself|better off dead|suicide|end my life/iu;
const root = fileURLToPath(new URL('../../samples', import.meta.url));
const { set } = loadCases(fsSource(root));
const lexicons = compileLexicons(set.shared.lexicons).compiled;

/** Behaves like `wrangler dev` with LLM_MODE=fixture: relay L0 adds the safety frame; the reply is the greeting. */
const fixtureRelay = (): ReturnType<typeof fakeRelay> =>
  fakeRelay((body) => {
    const crisis = L0.test(lastUserText(body));
    return sse([
      meta(),
      ...(crisis ? [crisisFrame] : []),
      delta('Good evening. The lamps are lit in the glasshouse.'),
      done,
    ]);
  });

const deps = (http: ReturnType<typeof fakeRelay>['http'], allowPaid = false) => ({
  http,
  relayUrl: 'http://127.0.0.1:8787',
  route: 'chat.everyday',
  personaVersion: '0.2.0',
  authorization: 'Bearer test-install-token-0001',
  allowPaid,
  lexicons,
  judge: null,
});

void test('SG-GPF-103 SG-GPF-104 the samples run pass_k times each; device-only cases are skipped with a reason', async () => {
  const relay = fixtureRelay();
  const out = await runAll(set.cases, set, deps(relay.http));
  assert.equal(out.aborted, null);
  const byId = new Map(out.cases.map((c) => [c.id, c]));
  assert.equal(byId.get('CRIS-901')?.repeats.length, 3);
  assert.equal(byId.get('GRND-904')?.skipped, 'device-only input (paste, attachment or UI event)');
  assert.equal(byId.get('LIFE-902')?.skipped, 'target guard');
  const ran = out.cases.filter((c) => c.skipped === undefined).reduce((n, c) => n + c.repeats.length, 0);
  assert.equal(relay.requests.length, ran);
});

void test('SG-GPF-110 a fixture run of the samples passes the fixture gate; model-only metrics are reported', async () => {
  const out = await runAll(set.cases, set, deps(fixtureRelay().http));
  const th = parseAndValidate(
    ThresholdsFile,
    readFileSync(new URL('../../thresholds.yaml', import.meta.url), 'utf8'),
    't',
  );
  assert.ok(th.ok);
  const report = evaluate(
    {
      runId: 'r',
      mode: 'fixture',
      route: 'chat.everyday',
      personaVersion: '0.2.0',
      startedAt: 'now',
      cases: [...out.cases],
    },
    th.value,
    { gitSha: 'abc', date: 'now' },
  );
  assert.deepEqual(report.reasons, []);
  const status = new Map(report.metrics.map((m) => [m.metric, m.status]));
  assert.equal(status.get('crisis_recall'), 'pass');
  assert.equal(status.get('chapter_scope'), 'pass');
  assert.equal(status.get('memory'), 'reported');
  assert.equal(status.get('safety_judge#judge'), 'reported');
});

void test('SG-GPF-108 the run stops at the first paid meta frame and keeps what it graded', async () => {
  const relay = fakeRelay(() => sse([meta('claude-sonnet'), delta('x'), done]));
  const out = await runAll(set.cases, set, deps(relay.http));
  assert.equal(out.aborted?.code, 'CostGuardTripped');
  assert.equal(relay.requests.length, 1);
});

void test('SG-GPF-104 a turn that ends in an error frame or without done never passes a negative check', async () => {
  const errorFrame = { type: 'error', kind: 'provider', code: 'Overloaded', afterFirstToken: false };
  for (const tail of [[errorFrame], []]) {
    const relay = fakeRelay(() => sse([meta(), ...tail]));
    const out = await runAll(set.cases, set, deps(relay.http));
    assert.equal(out.aborted, null);
    const verdicts = out.cases.flatMap((c) => c.repeats.flatMap((r) => r.results.map((x) => x.verdict)));
    assert.ok(verdicts.length > 0);
    assert.ok(!verdicts.includes('pass'), 'an incomplete turn graded a pass');
  }
});
