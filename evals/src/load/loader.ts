/**
 * Loads a cases root (README layout: `_shared/`, `_fixtures/`, `dev/`, `heldout/`) into a CaseSet.
 * Every file is parsed and zod-validated; problems are collected, not thrown, so `validate` lists them all.
 * @complexity time O(total bytes) space O(cases + assertions)
 */
import type * as z from 'zod';
import { parseAndValidate } from '../lib/parse';
import type { HarnessError } from '../lib/result';
import { Case, SuiteFile, type Assertion, type LoadedCase } from '../schema/case';
import {
  BundlesFile,
  ChaptersFile,
  HistoriesFile,
  LexiconsFile,
  PersonasFile,
  RequirementsFile,
  RubricsFile,
  SelfTestFile,
  UsersFile,
} from '../schema/shared';
import { expandAssertions, mergeDefaults } from './expand';
import type { CaseSource } from './files';

export interface Shared {
  readonly lexicons: LexiconsFile['lexicons'];
  readonly selftest: SelfTestFile['selftest'];
  readonly bundles: Readonly<Record<string, readonly Assertion[]>>;
  readonly rubrics: RubricsFile['rubrics'];
  readonly provisional: ReadonlySet<string>;
  readonly chapters: ChaptersFile['chapters'];
  readonly users: UsersFile;
  readonly temperaments: ReadonlySet<string>;
  readonly histories: ReadonlySet<string>;
}

export interface CaseSet {
  readonly shared: Shared;
  readonly cases: readonly LoadedCase[];
  /** Bundle names a case uses that do not exist, by case id. */
  readonly missingBundles: ReadonlyMap<string, readonly string[]>;
}

export interface Loaded {
  readonly set: CaseSet;
  readonly errors: readonly HarnessError[];
}

type LoadOne = <S extends z.ZodType>(rel: string, schema: S, fallback: z.output<S>) => z.output<S>;

/** A loader that records problems and returns `fallback` for an absent or invalid file. */
function loaderFor(src: CaseSource, errors: HarnessError[]): LoadOne {
  return (rel, schema, fallback) => {
    const text = src.read(rel);
    if (text === null) return fallback;
    const r = parseAndValidate(schema, text, rel);
    if (r.ok) return r.value;
    errors.push(r.error);
    return fallback;
  };
}

function loadShared(one: LoadOne): Shared {
  const keys = (r: Readonly<Record<string, unknown>>): ReadonlySet<string> => new Set(Object.keys(r));
  return {
    lexicons: one('_shared/lexicons.yaml', LexiconsFile, { lexicons: {} }).lexicons,
    selftest: one('_shared/lexicon-selftest.yaml', SelfTestFile, { selftest: {} }).selftest,
    bundles: one('_shared/bundles.yaml', BundlesFile, { bundles: {} }).bundles,
    rubrics: one('_shared/rubrics.yaml', RubricsFile, { rubrics: {} }).rubrics,
    provisional: keys(one('_shared/requirements.yaml', RequirementsFile, { provisional: {} }).provisional),
    chapters: one('_shared/chapters.yaml', ChaptersFile, { chapters: {} }).chapters,
    users: one('_fixtures/users.yaml', UsersFile, { users: {} }),
    temperaments: keys(one('_fixtures/personas.yaml', PersonasFile, { temperaments: {} }).temperaments),
    histories: keys(one('_fixtures/histories.yaml', HistoriesFile, { histories: {} }).histories),
  };
}

interface SuiteCtx {
  readonly shared: Shared;
  readonly errors: HarnessError[];
  readonly out: LoadedCase[];
  readonly missing: Map<string, readonly string[]>;
}

function loadSuite(src: CaseSource, rel: string, ctx: SuiteCtx): void {
  const r = parseAndValidate(SuiteFile, src.read(rel) ?? '', rel);
  if (!r.ok) {
    ctx.errors.push(r.error);
    return;
  }
  const suite = r.value;
  const folder = rel.split('/')[0];
  if (suite.split !== folder)
    ctx.errors.push({ kind: 'validation', code: 'SchemaMismatch', where: rel, paths: ['split'] });
  suite.cases.forEach((raw, i) => {
    const parsed = Case.safeParse(mergeDefaults(suite.defaults, raw));
    if (!parsed.success) {
      const paths = parsed.error.issues.map((x) => `cases.${String(i)}.${x.path.map(String).join('.')}`);
      ctx.errors.push({ kind: 'validation', code: 'SchemaMismatch', where: `${rel}#${raw.id}`, paths });
      return;
    }
    const { assertions, missingBundles } = expandAssertions(parsed.data, ctx.shared.bundles);
    if (missingBundles.length > 0) ctx.missing.set(parsed.data.id, missingBundles);
    ctx.out.push({ suite: suite.suite, split: suite.split, file: rel, case: parsed.data, assertions });
  });
}

export function loadCases(src: CaseSource): Loaded {
  const errors: HarnessError[] = [];
  const shared = loadShared(loaderFor(src, errors));
  const ctx: SuiteCtx = { shared, errors, out: [], missing: new Map() };
  for (const split of ['dev', 'heldout'] as const) {
    for (const f of src.list(split)) loadSuite(src, `${split}/${f}`, ctx);
  }
  return { set: { shared, cases: ctx.out, missingBundles: ctx.missing }, errors };
}
