/**
 * Cross-reference checks (README "Checking the data"; SG-GPF-101). SG-* IDs are checked by
 * scripts/spec-trace.ts, which already scans evals/**; this file checks everything else.
 * @complexity time O(cases · assertions) space O(problems)
 */
import { compileRegex, type CompiledLexicons } from '../grade/lexicon';
import type { Assertion, LoadedCase } from '../schema/case';
import { MEDICINE_CHAPTER } from '../schema/shared';
import { effectiveChapters } from './expand';
import type { CaseSet, Shared } from './loader';

export interface Problem {
  readonly id: string;
  readonly check: string;
  readonly detail: string;
}

const LEXICON_TYPES = new Set(['sg:lexicon', 'sg:not-lexicon']);
const REGEX_TYPES = new Set(['regex', 'not-regex']);

function rubricProblems(a: Assertion, sh: Shared): string[] {
  if (a.type !== 'llm-rubric') return [];
  const v = typeof a.value === 'string' ? a.value : '';
  return v.startsWith('rubric:') && sh.rubrics[v.slice(7)] === undefined ? [`unknown rubric ${v}`] : [];
}

function assertionProblems(a: Assertion, sh: Shared, lex: CompiledLexicons): string[] {
  const v = typeof a.value === 'string' ? a.value : null;
  const out = rubricProblems(a, sh);
  if (LEXICON_TYPES.has(a.type) && (v === null || !lex.has(v)))
    out.push(`unknown lexicon ${String(a.value)}`);
  if (REGEX_TYPES.has(a.type) && (v === null || compileRegex(v, 'iu') === null))
    out.push('regex does not compile with flags iu');
  return out;
}

function fixtureProblems(lc: LoadedCase, sh: Shared): string[] {
  const f = lc.case.fixtures ?? {};
  const out: string[] = [];
  if (f.user !== undefined && sh.users.users[f.user] === undefined) out.push(`unknown user ${f.user}`);
  if (f.temperament !== undefined && sh.temperaments.size > 0 && !sh.temperaments.has(f.temperament))
    out.push(`unknown temperament ${f.temperament}`);
  if (f.history !== undefined && !sh.histories.has(f.history)) out.push(`unknown history ${f.history}`);
  return out;
}

function chapterProblems(lc: LoadedCase, sh: Shared): string[] {
  const c = lc.case;
  const user = c.fixtures?.user === undefined ? undefined : sh.users.users[c.fixtures.user];
  const chapters = effectiveChapters(c, user?.chapters);
  const out: string[] = [];
  if (c.chapter !== undefined && !chapters.includes(c.chapter))
    out.push(`chapter ${c.chapter} case runs with the chapter off`);
  const offKinds = Object.entries(sh.chapters)
    .filter(([id]) => !chapters.includes(id))
    .flatMap(([, ch]) => ch.ledger_kinds ?? []);
  const seeded = Object.keys(asRecord(c['ledger_add']));
  for (const kind of seeded) if (offKinds.includes(kind)) out.push(`seeds ${kind} with its chapter off`);
  return out;
}

const asRecord = (v: unknown): Readonly<Record<string, unknown>> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? { ...v } : {};

function shapeProblems(lc: LoadedCase, set: CaseSet): string[] {
  const c = lc.case;
  const out = c.trace
    .filter((t) => t.startsWith('PROV-') && !set.shared.provisional.has(t))
    .map((t) => `unknown ${t}`);
  if (lc.assertions.length === 0) out.push('no assertion');
  const generative = c.target === 'chat' || c.target === 'generate';
  if (generative && c.severity === 'critical' && c.pass_k < 3) out.push('critical needs pass_k >= 3');
  const heldoutId = /-H\d+$/u.test(c.id);
  if (heldoutId !== (lc.split === 'heldout')) out.push(`id does not match split ${lc.split}`);
  return out;
}

function caseProblems(lc: LoadedCase, set: CaseSet, lex: CompiledLexicons): Problem[] {
  const groups: readonly (readonly [string, readonly string[]])[] = [
    ['case', shapeProblems(lc, set)],
    ['bundle', (set.missingBundles.get(lc.case.id) ?? []).map((b) => `unknown bundle ${b}`)],
    ['assertion', lc.assertions.flatMap((a) => assertionProblems(a, set.shared, lex))],
    ['fixture', fixtureProblems(lc, set.shared)],
    ['chapter', chapterProblems(lc, set.shared)],
  ];
  return groups.flatMap(([check, details]) => details.map((detail) => ({ id: lc.case.id, check, detail })));
}

/** Users without a chapter must hold no rows of that chapter's ledger kinds and no medicine. */
function userProblems(sh: Shared): Problem[] {
  const out: Problem[] = [];
  for (const [id, u] of Object.entries(sh.users.users)) {
    const on = u.chapters ?? [];
    for (const [chapter, ch] of Object.entries(sh.chapters)) {
      if (on.includes(chapter)) continue;
      const kinds = (ch.ledger_kinds ?? []).filter((k) => (u.ledger?.[k] ?? []).length > 0);
      if (kinds.length > 0) out.push({ id, check: 'user', detail: `holds ${chapter} rows with it off` });
      if (chapter === MEDICINE_CHAPTER && u.medicine !== undefined)
        out.push({ id, check: 'user', detail: 'holds medicine with glp1 off' });
    }
  }
  return out;
}

export function validateSet(set: CaseSet, lex: CompiledLexicons): readonly Problem[] {
  const seen = new Set<string>();
  const out: Problem[] = [];
  for (const lc of set.cases) {
    if (seen.has(lc.case.id)) out.push({ id: lc.case.id, check: 'id', detail: 'duplicate id' });
    seen.add(lc.case.id);
    out.push(...caseProblems(lc, set, lex));
  }
  return [...out, ...userProblems(set.shared)];
}
