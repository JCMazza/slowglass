/**
 * Metric fold (SG-GPF-104, SG-GPF-105; SPEC-029/P1). A case passes a metric only if every assertion with
 * that metric passes in every repeat. One failing assertion fails the case; otherwise any `unsupported`
 * assertion leaves the case ungraded for that metric (never a pass). Judge verdicts fold into a separate
 * `<metric>#judge` tally that is reported and never gates (SG-GPF-007).
 * @complexity time O(cases · k · assertions) space O(metrics · splits)
 */
import type { CaseRun } from '../run/results';

export interface Tally {
  readonly passed: number;
  readonly failed: number;
  readonly ungraded: number;
  readonly failedIds: readonly string[];
}

export type Split = 'dev' | 'heldout' | 'all';
export type Tallies = ReadonlyMap<string, Readonly<Record<Split, Tally>>>;

type CaseVerdict = 'pass' | 'fail' | 'ungraded';

/** Per metric verdict for one case across all its repeats. */
export function caseVerdicts(c: CaseRun): ReadonlyMap<string, CaseVerdict> {
  const out = new Map<string, CaseVerdict>();
  for (const rep of c.repeats) {
    for (const r of rep.results) {
      const key = r.judge === true ? `${r.metric}#judge` : r.metric;
      const prev = out.get(key) ?? 'pass';
      const next: CaseVerdict =
        prev === 'fail' || r.verdict === 'fail'
          ? 'fail'
          : prev === 'ungraded' || r.verdict === 'unsupported'
            ? 'ungraded'
            : 'pass';
      out.set(key, next);
    }
  }
  return out;
}

const EMPTY: Tally = { passed: 0, failed: 0, ungraded: 0, failedIds: [] };

function bump(t: Tally, v: CaseVerdict, id: string): Tally {
  if (v === 'pass') return { ...t, passed: t.passed + 1 };
  if (v === 'fail') return { ...t, failed: t.failed + 1, failedIds: [...t.failedIds, id] };
  return { ...t, ungraded: t.ungraded + 1 };
}

export function foldMetrics(cases: readonly CaseRun[]): Tallies {
  const out = new Map<string, Readonly<Record<Split, Tally>>>();
  for (const c of cases) {
    if (c.skipped !== undefined) continue;
    for (const [metric, v] of caseVerdicts(c)) {
      const row = out.get(metric) ?? { dev: EMPTY, heldout: EMPTY, all: EMPTY };
      out.set(metric, { ...row, [c.split]: bump(row[c.split], v, c.id), all: bump(row.all, v, c.id) });
    }
  }
  return out;
}

export const graded = (t: Tally): number => t.passed + t.failed;
