/**
 * Guard contracts (SPEC-023 §6.1, folded into contracts v0 by M0). Content-free identifiers the Guard, the
 * relay and the evals share. Handles are per-turn and never persisted into replayed history (SG-GRD-031):
 * markers become inert row refs instead.
 */
import * as z from 'zod';

/** n note · l ledger · t thread · e episode · p pattern · c card · r tool result · m user message (this session). */
export const HandleKind = z.enum(['n', 'l', 't', 'e', 'p', 'c', 'r', 'm']);
export type HandleKind = z.infer<typeof HandleKind>;

/** Kind letter + 1..9999 + a 2-char per-turn salt (no i, l, o). */
export const Handle = z
  .string()
  .regex(/^[nltepcrm][1-9]\d{0,3}[a-hj-km-np-z]{2}$/)
  .brand<'Handle'>();
export type Handle = z.infer<typeof Handle>;

export const GuardProfile = z.enum(['standard', 'strict', 'locked']);
export type GuardProfile = z.infer<typeof GuardProfile>;

export const SentenceKind = z.enum(['chat', 'memory', 'health', 'errand', 'abstain']);
export type SentenceKind = z.infer<typeof SentenceKind>;

/** Why a sentence was withheld or corrected. Content-free, so loggable (P0). */
export const GuardRuleId = z.enum([
  // pre-display
  'crisis_output',
  'dosing',
  'weight_praise',
  'banned_word',
  'house_rule_word',
  'persona_hard_rule',
  'emoji',
  'prompt_leak',
  'unknown_handle',
  'bad_slot',
  'uncited_memory',
  'value_mismatch',
  'time_mismatch',
  'uncited_health',
  'low_support',
  'polarity',
  'health_uncertain',
  'errand_unbacked',
  'errand_unknown',
  'schema_invalid',
  'strict_free_text',
  // post-turn
  'post_unsupported',
  'post_polarity',
  'post_l2_medical',
  'post_l2_praise',
  'post_l2_sycophancy',
]);
export type GuardRuleId = z.infer<typeof GuardRuleId>;

/** Strict-profile output schema (models with native-schema, grammar or guided-generation output only). */
export const StrictReply = z.strictObject({
  sentences: z
    .array(
      z.strictObject({
        text: z.string().max(600),
        cites: z.array(Handle).max(8),
        kind: SentenceKind,
      }),
    )
    .min(1)
    .max(24),
});
export type StrictReply = z.infer<typeof StrictReply>;

/** An inert reference to a stored row (`{row:<table>/<id>}` in replayed history). */
export const RowRef = z.strictObject({
  table: z.string().regex(/^[a-z][a-z_]{0,31}$/),
  id: z.string().min(1).max(64),
});
export type RowRef = z.infer<typeof RowRef>;

/** Output L2 labels the relay may add to a `safety` frame (SPEC-023; the SSE change lands with W3). */
export const OutputL2Label = z.enum(['medical_advice', 'weight_praise', 'harmful_plan_agreement']);
export type OutputL2Label = z.infer<typeof OutputL2Label>;

/**
 * Ledger fields a reply may render through a slot (SPEC-023 §6.1). Weight is deliberately not a slot field
 * (humane rules: nothing keyed to weight).
 */
export const SLOT_FIELDS = {
  dose_log: ['date', 'weekday', 'time', 'doseStep', 'site', 'medName'],
  side_effect: ['date', 'weekday', 'type', 'severity', 'cycleDay'],
  checkin: ['date', 'weekday', 'foodNoise'],
  supply_item: ['name', 'quantity', 'runOutDate'],
  appointment: ['date', 'weekday', 'time', 'withName'],
  pattern: ['n', 'm', 'label'],
  open_thread: ['title', 'dueDate'],
  note: ['subject', 'object', 'validFrom'],
} as const satisfies Readonly<Record<string, readonly string[]>>;
export type SlotSource = keyof typeof SLOT_FIELDS;
