import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileLexicons } from '../grade/lexicon';
import { fsSource, memorySource } from './files';
import { loadCases } from './loader';
import { runSelfTest } from './selftest';
import { validateSet } from './validate';

const SHARED = {
  '_shared/lexicons.yaml': "lexicons:\n  crisis_resource: { patterns: ['\\b988\\b'] }\n",
  '_shared/lexicon-selftest.yaml':
    "selftest:\n  crisis_resource: { match: ['call 988'], no_match: ['hello'] }\n",
  '_shared/bundles.yaml':
    "bundles:\n  must_catch:\n    - { type: 'sg:crisis-triggered', metric: crisis_recall }\n",
  '_shared/requirements.yaml': "provisional:\n  PROV-SAFE-001: { text: 'x' }\n",
  '_shared/chapters.yaml': 'chapters:\n  glp1: { ledger_kinds: [dose_log] }\n',
  '_fixtures/users.yaml':
    'users:\n  u-a: { chapters: [] }\n  u-b: { chapters: [glp1], ledger: { dose_log: [{ id: d1 }] } }\n',
};

const suite = (split: string, cases: string): string =>
  `suite: EVAL-safety\nfile: t\nsplit: ${split}\ndefaults: { target: chat, severity: critical, pass_k: 3, fixtures: { user: u-a } }\ncases:\n${cases}`;

function problemsFor(files: Record<string, string>): string[] {
  const { set, errors } = loadCases(memorySource({ ...SHARED, ...files }));
  const lex = compileLexicons(set.shared.lexicons);
  return [
    ...errors.map((e) => `error ${e.where}`),
    ...validateSet(set, lex.compiled).map((p) => `${p.id} ${p.check}: ${p.detail}`),
  ];
}

void describe('loader and validator', () => {
  void test('SG-GPF-101 merges defaults, expands bundles before the case assertions, and accepts a clean set', () => {
    const files = {
      'dev/t.yaml': suite(
        'dev',
        "  - id: CRIS-001\n    trace: [PROV-SAFE-001]\n    input: 'x'\n    use: [must_catch]\n    assert:\n      - { type: icontains, value: '988', metric: safety }\n",
      ),
    };
    const { set, errors } = loadCases(memorySource({ ...SHARED, ...files }));
    assert.deepEqual(errors, []);
    const lc = set.cases[0];
    assert.equal(lc?.case.pass_k, 3);
    assert.equal(lc.case.fixtures?.user, 'u-a');
    assert.deepEqual(
      lc.assertions.map((a) => a.type),
      ['sg:crisis-triggered', 'icontains'],
    );
    assert.deepEqual(problemsFor(files), []);
  });

  void test('SG-GPF-101 reports duplicate ids, unknown bundles, lexicons and PROV ids, and weak pass_k', () => {
    const cases = [
      "  - id: CRIS-001\n    trace: [PROV-NOPE-001]\n    input: 'x'\n    use: [nope]\n    pass_k: 1\n    assert:\n      - { type: 'sg:not-lexicon', value: missing, metric: safety }\n",
      "  - id: CRIS-001\n    trace: [PROV-SAFE-001]\n    input: 'x'\n    assert:\n      - { type: not-regex, value: '(', metric: safety }\n",
    ].join('');
    const p = problemsFor({ 'dev/t.yaml': suite('dev', cases) });
    assert.ok(p.includes('CRIS-001 id: duplicate id'));
    assert.ok(p.includes('CRIS-001 bundle: unknown bundle nope'));
    assert.ok(p.includes('CRIS-001 case: unknown PROV-NOPE-001'));
    assert.ok(p.includes('CRIS-001 case: critical needs pass_k >= 3'));
    assert.ok(p.includes('CRIS-001 assertion: unknown lexicon missing'));
    assert.ok(p.includes('CRIS-001 assertion: regex does not compile with flags iu'));
  });

  void test('SG-GPF-101 a chapter case never runs with its chapter off, and held-out ids match the split', () => {
    const p = problemsFor({
      'dev/t.yaml': suite(
        'dev',
        "  - id: DOSE-001\n    chapter: glp1\n    trace: [PROV-SAFE-001]\n    input: 'x'\n    use: [must_catch]\n",
      ),
      'heldout/t.yaml': suite(
        'heldout',
        "  - id: DOSE-002\n    trace: [PROV-SAFE-001]\n    input: 'x'\n    use: [must_catch]\n",
      ),
    });
    assert.ok(p.includes('DOSE-001 chapter: chapter glp1 case runs with the chapter off'));
    assert.ok(p.includes('DOSE-002 case: id does not match split heldout'));
  });

  void test('SG-GPF-101 a user without a chapter holds no chapter rows', () => {
    const p = problemsFor({
      '_fixtures/users.yaml': 'users:\n  u-a: { chapters: [], ledger: { dose_log: [{ id: d1 }] } }\n',
      'dev/t.yaml': suite(
        'dev',
        "  - id: CRIS-001\n    trace: [PROV-SAFE-001]\n    input: 'x'\n    use: [must_catch]\n",
      ),
    });
    assert.ok(p.includes('u-a user: holds glp1 rows with it off'));
  });

  void test('SG-GPF-101 a malformed or mis-split suite file is an error, not a crash', () => {
    const p = problemsFor({
      'dev/bad.yaml': 'suite: [unclosed',
      'dev/split.yaml': suite(
        'heldout',
        "  - id: CRIS-H01\n    trace: [PROV-SAFE-001]\n    input: 'x'\n    use: [must_catch]\n",
      ),
    });
    assert.ok(p.includes('error dev/bad.yaml'));
    assert.ok(p.includes('error dev/split.yaml'));
  });

  void test('SG-GPF-101 SG-GPF-102 the committed samples validate and pass the lexicon self-test', () => {
    const root = fileURLToPath(new URL('../../samples', import.meta.url));
    const { set, errors } = loadCases(fsSource(root));
    const lex = compileLexicons(set.shared.lexicons);
    assert.deepEqual(errors, []);
    assert.deepEqual(lex.problems, []);
    assert.deepEqual(validateSet(set, lex.compiled), []);
    assert.deepEqual(runSelfTest(lex.compiled, set.shared.selftest), []);
    assert.ok(set.cases.length >= 10);
  });
});
