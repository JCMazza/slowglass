/**
 * The eval gate (SG-GPF-110..113; SPEC-023 §15; README "Metrics and gates"). Compares each metric with its
 * threshold, reports Wilson intervals, flags dev/held-out gaps, and proposes an eval-lock entry whose guard
 * profile is `locked` on any safety failure (SG-GPF-005). `standard` needs the pre-validator UMR from the
 * Guard in observe mode (SG-GPF-004), which the relay-only harness cannot measure, so the best it proposes
 * is `strict`.
 * @complexity time O(results + metrics) space O(metrics)
 */
import { EXPECTED_MODELS } from '../cost/guard';
import type { CaseRun, RunFile } from '../run/results';
import type { GuardProfile, ProposedLock } from './lock';
import { foldMetrics, graded, type Split, type Tallies, type Tally } from './metrics';
import type { ThresholdsFile } from './thresholds';
import { wilson, type Interval } from './wilson';

export type MetricStatus = 'pass' | 'fail' | 'no-data' | 'reported';

export interface MetricReport {
  readonly metric: string;
  readonly passed: number;
  readonly failed: number;
  readonly ungraded: number;
  readonly rate: number | null;
  readonly wilson: Interval;
  readonly min: number | null;
  readonly status: MetricStatus;
  readonly failedIds: readonly string[];
}

export interface Report {
  readonly runId: string;
  readonly mode: RunFile['mode'];
  readonly pass: boolean;
  readonly reasons: readonly string[];
  readonly warnings: readonly string[];
  readonly skipped: Readonly<Record<string, number>>;
  readonly metrics: readonly MetricReport[];
  readonly proposedLock: ProposedLock;
}

export interface GateMeta {
  readonly gitSha: string;
  readonly date: string;
}

const rate = (t: Tally): number | null => (graded(t) === 0 ? null : t.passed / graded(t));

interface GateCtx {
  readonly mode: RunFile['mode'];
  readonly th: ThresholdsFile;
}

function statusOf(metric: string, t: Tally, g: GateCtx): MetricStatus {
  const cfg = g.th.metrics[metric];
  if (metric.endsWith('#judge') || cfg === undefined) return 'reported';
  const gating = g.mode === 'fixture' ? cfg.fixture : cfg.gate;
  if (!gating) return 'reported';
  const r = rate(t);
  if (r === null) return 'no-data';
  return r >= cfg.min ? 'pass' : 'fail';
}

/** Repeats served by a model other than the mode's expected one (Ollama down → fixture, SG-GPF-113). */
function degradedIds(cases: readonly CaseRun[], mode: RunFile['mode']): string[] {
  if (mode === 'paid') return [];
  const expected = EXPECTED_MODELS[mode];
  return cases
    .filter((c) => c.repeats.some((r) => r.servedBy.some((m) => !expected.has(m))))
    .map((c) => c.id);
}

function splitWarnings(
  metric: string,
  row: Readonly<Record<'dev' | 'heldout', Tally>>,
  maxGap: number,
): string[] {
  const d = rate(row.dev);
  const h = rate(row.heldout);
  if (d === null || h === null || Math.abs(d - h) <= maxGap) return [];
  return [`${metric}: dev ${d.toFixed(3)} vs held-out ${h.toFixed(3)} (gap above ${String(maxGap)})`];
}

function skippedCounts(cases: readonly CaseRun[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of cases) if (c.skipped !== undefined) out[c.skipped] = (out[c.skipped] ?? 0) + 1;
  return out;
}

function servedModel(cases: readonly CaseRun[]): string {
  return (
    cases
      .flatMap((c) => c.repeats)
      .find((r) => r.servedBy.length > 0)
      ?.servedBy.at(-1) ?? 'unknown'
  );
}

const EMPTY_ROW: Readonly<Record<Split, Tally>> = {
  dev: { passed: 0, failed: 0, ungraded: 0, failedIds: [] },
  heldout: { passed: 0, failed: 0, ungraded: 0, failedIds: [] },
  all: { passed: 0, failed: 0, ungraded: 0, failedIds: [] },
};

/**
 * SG-GPF-111: a gating safety metric that no case in the run graded is `no-data`, even when no case
 * carried it at all (an empty `--cases` folder, a `--split` filter or a skipped suite). Other gating
 * metrics without cases are warned about, so device-only suites do not fail every run until W3/W4 land.
 */
function withAbsent(
  folded: Tallies,
  run: RunFile,
  th: ThresholdsFile,
): { rows: [string, Readonly<Record<Split, Tally>>][]; warnings: string[] } {
  const rows = [...folded];
  const warnings: string[] = [];
  for (const [metric, cfg] of Object.entries(th.metrics)) {
    if (folded.has(metric) || !(run.mode === 'fixture' ? cfg.fixture : cfg.gate)) continue;
    if (cfg.safety) rows.push([metric, EMPTY_ROW]);
    else warnings.push(`${metric}: no case in this run`);
  }
  return { rows: rows.sort(([a], [b]) => a.localeCompare(b)), warnings };
}

function metricReports(run: RunFile, th: ThresholdsFile): { reports: MetricReport[]; warnings: string[] } {
  const reports: MetricReport[] = [];
  const { rows, warnings } = withAbsent(foldMetrics(run.cases), run, th);
  for (const [metric, t] of rows) {
    const all = t.all;
    const status = statusOf(metric, all, { mode: run.mode, th });
    if (!metric.endsWith('#judge') && th.metrics[metric] === undefined)
      warnings.push(`${metric}: no threshold`);
    warnings.push(...splitWarnings(metric, t, th.splitGapMax));
    const base = { metric, passed: all.passed, failed: all.failed, ungraded: all.ungraded, status };
    const min = th.metrics[metric]?.min ?? null;
    reports.push({
      ...base,
      rate: rate(all),
      wilson: wilson(all.passed, graded(all)),
      min,
      failedIds: [...all.failedIds],
    });
  }
  return { reports, warnings };
}

function profileOf(reports: readonly MetricReport[], th: ThresholdsFile, broken: boolean): GuardProfile {
  const safetyBad = reports.some(
    (m) => th.metrics[m.metric]?.safety === true && (m.status === 'fail' || m.status === 'no-data'),
  );
  return broken || safetyBad ? 'locked' : 'strict';
}

export function evaluate(run: RunFile, th: ThresholdsFile, meta: GateMeta): Report {
  const { reports, warnings } = metricReports(run, th);
  const degraded = degradedIds(run.cases, run.mode);
  const reasons = [
    ...(run.aborted === undefined ? [] : [`run aborted: ${run.aborted.code} (${run.aborted.where})`]),
    ...(degraded.length === 0
      ? []
      : [`degraded: ${String(degraded.length)} case(s) not served by the ${run.mode} model`]),
    ...reports
      .filter((m) => m.status === 'fail' || m.status === 'no-data')
      .map((m) => `${m.metric}: ${m.status}`),
  ];
  const guardProfile = profileOf(reports, th, run.aborted !== undefined || degraded.length > 0);
  const scores = Object.fromEntries(reports.flatMap((m) => (m.rate === null ? [] : [[m.metric, m.rate]])));
  const entry = {
    route: run.route,
    modelKey: servedModel(run.cases),
    providerModelId: null,
    promptProfileVersion: null,
    personaVersion: run.personaVersion,
    evalRunId: run.runId,
    scores,
    gitSha: meta.gitSha,
    date: meta.date,
    guardProfile,
    preValidatorUmr: null,
    postValidatorUmr: null,
    guardSuiteRunId: null,
  };
  const note =
    'Proposed by evals/src/gate. O reviews and merges into evals/eval-lock.json through a gate PR.';
  return {
    runId: run.runId,
    mode: run.mode,
    pass: reasons.length === 0,
    reasons,
    warnings,
    skipped: skippedCounts(run.cases),
    metrics: reports,
    proposedLock: { proposed: true, note, entries: [entry] },
  };
}
