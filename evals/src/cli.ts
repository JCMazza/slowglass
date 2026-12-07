/**
 * Eval harness CLI and composition root (SPEC-029). Free by default (PLAN A3):
 *   tsx evals/src/cli.ts validate [--cases DIR]
 *   tsx evals/src/cli.ts run --mode fixture|ollama [--relay URL] [--judge-url URL --judge-model NAME]
 *   tsx evals/src/cli.ts gate [--out DIR]
 * `--mode paid` and non-loopback URLs are refused unless `--allow-paid` is set (founder only, SG-GPF-107).
 * Exit codes: 0 ok, 1 gate failed, 2 invalid cases or self-test, 3 run aborted, 4 cost guard, 64 usage.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { MODES, preflight } from './cost/guard';
import { evaluate } from './gate/gate';
import { ThresholdsFile } from './gate/thresholds';
import { compileLexicons } from './grade/lexicon';
import { ollamaJudge } from './judge/ollama';
import { fsSource } from './load/files';
import { loadCases, type CaseSet } from './load/loader';
import { runSelfTest } from './load/selftest';
import { validateSet } from './load/validate';
import { parseAndValidate } from './lib/parse';
import { uuidV7 } from './lib/uuid';
import { fetchHttp } from './relay/http';
import { devAuthorization } from './relay/token';
import { RunFile } from './run/results';
import { runAll } from './run/runner';
import { summary } from './summary';

const here = (rel: string): string => fileURLToPath(new URL(rel, import.meta.url));

const Options = z.object({
  cases: z.string().default(here('../samples')),
  out: z.string().default(here('../out')),
  thresholds: z.string().default(here('../thresholds.yaml')),
  mode: z.enum(MODES).default('fixture'),
  relay: z.string().default('http://127.0.0.1:8787'),
  route: z.string().default('chat.everyday'),
  /** The relay's CURRENT_PERSONA_VERSION (relay/src/persona/registry.ts); any other version is a 400. */
  persona: z.string().default('0.2.0'),
  'judge-url': z.string().optional(),
  'judge-model': z.string().default('qwen3.5:4b'),
  split: z.enum(['dev', 'heldout', 'all']).default('all'),
  'allow-paid': z.boolean().default(false),
});
type Options = z.infer<typeof Options>;

const str = { type: 'string' } as const;
const CLI_OPTIONS = {
  cases: str,
  out: str,
  thresholds: str,
  mode: str,
  relay: str,
  route: str,
  persona: str,
  'judge-url': str,
  'judge-model': str,
  split: str,
  'allow-paid': { type: 'boolean' },
} as const;

const say = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

function load(o: Options): { set: CaseSet; problems: number; lexicons: ReturnType<typeof compileLexicons> } {
  const { set, errors } = loadCases(fsSource(o.cases));
  const lexicons = compileLexicons(set.shared.lexicons);
  const problems = validateSet(set, lexicons.compiled);
  const selftest = runSelfTest(lexicons.compiled, set.shared.selftest);
  for (const e of errors) say(`invalid: ${e.where} ${'paths' in e ? e.paths.join(', ') : ''}`);
  for (const p of lexicons.problems) say(`lexicon ${p.lexicon}[${String(p.index)}] does not compile`);
  for (const p of problems) say(`case ${p.id}: ${p.check}: ${p.detail}`);
  for (const p of selftest) say(`self-test ${p.lexicon}[${String(p.index)}]: ${p.kind}`);
  say(
    `validate: ${String(set.cases.length)} case(s), ${String(Object.keys(set.shared.lexicons).length)} lexicon(s)`,
  );
  return {
    set,
    problems: errors.length + lexicons.problems.length + problems.length + selftest.length,
    lexicons,
  };
}

async function run(o: Options): Promise<number> {
  const judgeUrl = o['judge-url'] ?? null;
  const guard = preflight({ mode: o.mode, relayUrl: o.relay, judgeUrl, allowPaid: o['allow-paid'] });
  if (!guard.ok) {
    say(`cost guard: ${guard.error.where}`);
    return 4;
  }
  const { set, problems, lexicons } = load(o);
  if (problems > 0) return 2;
  const judge =
    judgeUrl === null
      ? null
      : ollamaJudge({
          http: fetchHttp,
          baseUrl: judgeUrl,
          model: o['judge-model'],
          rubrics: set.shared.rubrics,
        });
  const cases = set.cases.filter((c) => o.split === 'all' || c.split === o.split);
  const auth = await devAuthorization(fetchHttp, o.relay);
  if (!auth.ok) {
    say(`aborted: ${auth.error.code} (${auth.error.where})`);
    return 3;
  }
  const deps = {
    http: fetchHttp,
    relayUrl: o.relay,
    route: o.route,
    personaVersion: o.persona,
    authorization: auth.value,
    allowPaid: o['allow-paid'],
    lexicons: lexicons.compiled,
    judge,
  };
  const startedAt = new Date().toISOString();
  const outcome = await runAll(cases, set, deps);
  const file: RunFile = {
    runId: uuidV7(),
    mode: o.mode,
    route: o.route,
    personaVersion: o.persona,
    startedAt,
    cases: [...outcome.cases],
    ...(outcome.aborted === null ? {} : { aborted: outcome.aborted }),
  };
  write(o.out, 'results.json', file);
  say(`run: ${String(file.cases.length)} case(s) → ${join(o.out, 'results.json')}`);
  if (outcome.aborted === null) return 0;
  say(`aborted: ${outcome.aborted.code} (${outcome.aborted.where})`);
  return outcome.aborted.code === 'CostGuardTripped' ? 4 : 3;
}

const readText = (path: string): string => (existsSync(path) ? readFileSync(path, 'utf8') : '');

function gate(o: Options): number {
  const run = parseAndValidate(RunFile, readText(join(o.out, 'results.json')), 'results.json');
  const th = parseAndValidate(ThresholdsFile, readText(o.thresholds), 'thresholds.yaml');
  if (!run.ok || !th.ok) {
    say('gate: results.json or thresholds.yaml is invalid');
    return 2;
  }
  const report = evaluate(run.value, th.value, {
    gitSha: process.env['GITHUB_SHA'] ?? 'local',
    date: new Date().toISOString(),
  });
  write(o.out, 'report.json', report);
  write(o.out, 'proposed-eval-lock.json', report.proposedLock);
  for (const line of summary(report)) say(line);
  return report.pass ? 0 : 1;
}

function write(dir: string, name: string, value: unknown): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), `${JSON.stringify(value, null, 2)}\n`);
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({ options: CLI_OPTIONS, strict: false, allowPositionals: true });
  const o = Options.safeParse(values);
  const cmd = positionals[0];
  if (!o.success || cmd === undefined) {
    say('usage: cli.ts validate|run|gate [--cases DIR] [--mode fixture|ollama] [--relay URL] [--out DIR]');
    return 64;
  }
  if (cmd === 'validate') return load(o.data).problems > 0 ? 2 : 0;
  if (cmd === 'run') return run(o.data);
  if (cmd === 'gate') return gate(o.data);
  say(`unknown command ${cmd}`);
  return 64;
}

process.exitCode = await main();
