/** Plain-text gate summary: metric names, counts and case IDs only, never case text (SPEC-029 §9). */
import type { Report } from './gate/gate';

const pct = (x: number | null): string => (x === null ? '   -  ' : `${(x * 100).toFixed(1).padStart(5)}%`);

export function summary(r: Report): readonly string[] {
  const rows = r.metrics.map((m) => {
    const ci = `[${pct(m.wilson.low).trim()}, ${pct(m.wilson.high).trim()}]`;
    const min = m.min === null ? '' : ` min ${pct(m.min).trim()}`;
    const n = `${String(m.passed)}/${String(m.passed + m.failed)}`;
    const ungraded = m.ungraded > 0 ? ` (${String(m.ungraded)} ungraded)` : '';
    return `  ${m.status.padEnd(8)} ${m.metric.padEnd(22)} ${pct(m.rate)} ${ci}${min} n=${n}${ungraded}`;
  });
  const skipped = Object.entries(r.skipped).map(([why, n]) => `  skipped ${String(n)}: ${why}`);
  const failing = r.metrics.flatMap((m) =>
    m.failedIds.length === 0 ? [] : [`  ${m.metric} failed: ${m.failedIds.join(', ')}`],
  );
  return [
    `gate ${r.pass ? 'PASS' : 'FAIL'} (${r.mode}, run ${r.runId}, proposed guard profile ${r.proposedLock.entries[0]?.guardProfile ?? '-'})`,
    ...rows,
    ...failing,
    ...skipped,
    ...r.reasons.map((x) => `  reason: ${x}`),
    ...r.warnings.map((x) => `  warning: ${x}`),
  ];
}
