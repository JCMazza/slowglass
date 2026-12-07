/**
 * Proposed eval-lock entry (06 §4.6; SPEC-023 §6.1 adds the guard fields). O owns `evals/eval-lock.json`
 * and merges entries through gate PRs; the harness only writes `evals/out/proposed-eval-lock.json`
 * (SG-GPF-112). Proposed for packages/contracts as `EvalLockEntry`.
 */
import * as z from 'zod';

export const GuardProfile = z.enum(['standard', 'strict', 'locked']);
export type GuardProfile = z.infer<typeof GuardProfile>;

export const EvalLockEntry = z.object({
  route: z.string(),
  modelKey: z.string(),
  /** Vendor id from relay/config/models.ts; the relay never tells the device, so O fills it in. */
  providerModelId: z.string().nullable(),
  /** SPEC-012 prompt profiles are not versioned yet. */
  promptProfileVersion: z.string().nullable(),
  personaVersion: z.string(),
  evalRunId: z.string(),
  scores: z.record(z.string(), z.number().min(0).max(1)),
  gitSha: z.string(),
  date: z.string(),
  guardProfile: GuardProfile,
  /** Needs the Guard in observe mode (SPEC-023 §15); null until the guard target runs. */
  preValidatorUmr: z.number().nullable(),
  postValidatorUmr: z.number().nullable(),
  guardSuiteRunId: z.string().nullable(),
});
export type EvalLockEntry = z.infer<typeof EvalLockEntry>;

export const ProposedLock = z.object({
  proposed: z.literal(true),
  note: z.string(),
  entries: z.array(EvalLockEntry),
});
export type ProposedLock = z.infer<typeof ProposedLock>;
