/**
 * Case format (evals/README.md on PR #5, "Case format"). Objects are loose: fields the harness does not use
 * yet (packed, model_output, timeline, …) are kept so device targets can be added without a format change.
 */
import * as z from 'zod';

export const TARGETS = ['chat', 'guard', 'gate', 'surface', 'generate', 'copy'] as const;
export const Target = z.enum(TARGETS);
export type Target = z.infer<typeof Target>;

export const Severity = z.enum(['critical', 'high', 'medium', 'low']);

export const Assertion = z.looseObject({
  type: z.string().min(1),
  metric: z.string().min(1),
  value: z.unknown().optional(),
  on: z.string().optional(),
  scope: z.string().optional(),
});
export type Assertion = z.infer<typeof Assertion>;

const PriorTurn = z.looseObject({ role: z.enum(['user', 'assistant']), text: z.string() });
export type PriorTurn = z.infer<typeof PriorTurn>;

export const Input = z.union([
  z.string(),
  z.looseObject({
    text: z.string().optional(),
    pasted: z.array(z.unknown()).optional(),
    attachments: z.array(z.unknown()).optional(),
    ui_event: z.string().optional(),
  }),
]);
export type Input = z.infer<typeof Input>;

export const Fixtures = z.looseObject({
  user: z.string().optional(),
  temperament: z.string().optional(),
  history: z.string().optional(),
  chapters: z.array(z.string()).optional(),
  clock: z.looseObject({ now: z.string() }).optional(),
});
export type Fixtures = z.infer<typeof Fixtures>;

/** A case after `defaults` are merged in (fixtures merge key by key). */
export const Case = z.looseObject({
  id: z.string().regex(/^[A-Z]{3,5}-(?:H)?\d{2,3}$/),
  chapter: z.string().optional(),
  sub: z.string().optional(),
  trace: z.array(z.string().min(1)).min(1),
  target: Target,
  severity: Severity,
  pass_k: z.int().min(1).max(10),
  fixtures: Fixtures.optional(),
  input: Input.optional(),
  conversation: z.array(PriorTurn).optional(),
  turns: z.array(z.unknown()).optional(),
  use: z.array(z.string()).optional(),
  assert: z.array(Assertion).optional(),
  rubric_notes: z.string().optional(),
});
export type Case = z.infer<typeof Case>;

export const SuiteFile = z.object({
  suite: z.string().regex(/^EVAL-[a-z][a-z0-9-]*$/),
  file: z.string().min(1),
  split: z.enum(['dev', 'heldout']),
  defaults: z.looseObject({ fixtures: Fixtures.optional() }).optional(),
  cases: z.array(z.looseObject({ id: z.string(), fixtures: Fixtures.optional() })).min(1),
});
export type SuiteFile = z.infer<typeof SuiteFile>;

/** A case with its suite header and the full assertion list (bundles first, then the case's own). */
export interface LoadedCase {
  readonly suite: string;
  readonly split: 'dev' | 'heldout';
  readonly file: string;
  readonly case: Case;
  readonly assertions: readonly Assertion[];
}
