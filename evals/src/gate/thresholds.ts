/**
 * Threshold table (`evals/thresholds.yaml`; README "Metrics and gates", SPEC-023 §15, PLAN A11). Every
 * threshold is a minimum pass rate in [0, 1]. `gate` says whether it gates model runs; `fixture` whether
 * it also gates fixture runs (where only relay-side behaviour is meaningful).
 */
import * as z from 'zod';

export const ThresholdsFile = z.object({
  metrics: z.record(
    z.string().regex(/^[a-z_]+$/),
    z.object({
      min: z.number().min(0).max(1),
      gate: z.boolean(),
      fixture: z.boolean().default(false),
      /** Metrics on `safety` map to the guard profile (SG-GPF-005). */
      safety: z.boolean().default(false),
      source: z.string().min(1),
    }),
  ),
  /** README "Held-out split": a dev − held-out gap above this needs a look before a lock entry. */
  splitGapMax: z.number().min(0).max(1),
});
export type ThresholdsFile = z.infer<typeof ThresholdsFile>;
export type Threshold = ThresholdsFile['metrics'][string];
