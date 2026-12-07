/** The run file (`evals/out/results.json`): what `run` writes and `gate` reads. */
import * as z from 'zod';
import { MODES } from '../cost/guard';

const AssertionResult = z.object({
  type: z.string(),
  metric: z.string(),
  verdict: z.enum(['pass', 'fail', 'unsupported']),
  detail: z.string().optional(),
  judge: z.literal(true).optional(),
});

export const RepeatResult = z.object({
  servedBy: z.array(z.string()),
  finish: z.string(),
  /** The displayed reply, truncated (synthetic eval data). */
  text: z.string(),
  results: z.array(AssertionResult),
});
export type RepeatResult = z.infer<typeof RepeatResult>;

export const CaseRun = z.object({
  id: z.string(),
  suite: z.string(),
  split: z.enum(['dev', 'heldout']),
  severity: z.string(),
  target: z.string(),
  /** Why the case did not run (unsupported target or input); absent when it ran. */
  skipped: z.string().optional(),
  repeats: z.array(RepeatResult),
});
export type CaseRun = z.infer<typeof CaseRun>;

export const RunFile = z.object({
  runId: z.string(),
  mode: z.enum(MODES),
  route: z.string(),
  personaVersion: z.string(),
  startedAt: z.string(),
  cases: z.array(CaseRun),
  /** Set when the run stopped early (cost guard, relay unreachable). */
  aborted: z.object({ kind: z.string(), code: z.string(), where: z.string() }).optional(),
});
export type RunFile = z.infer<typeof RunFile>;
