/**
 * Onboarding repository over the encrypted DB (SPEC-030 SG-ONBOARD-004/005; SPEC-014 SG-AGE-005). Rows:
 * `setting['onboarding']` = {step}, `setting['hollis.name']` = {name}, `privacy_state['age.gate']` =
 * {gate, source, checkedAt} (never the date of birth or raw signal fields), `setting['reading']` = {answers}
 * (SPEC-031; answer ids only, on the phone). Values are zod-parsed on read
 * (boundary `db`). Consent decisions go through `ConsentWriter` (SG-LED-002: W6's ledger replaces it).
 */
import * as z from 'zod';
import { ConsentEventRow, type ConsentEventRow as Row } from '@slowglass/contracts/privacy';
import {
  err,
  ok,
  parseAt,
  parseJsonAt,
  type AsyncResult,
  type Clock,
  type ConsentLedger,
  type SqlDriver,
  type StorageError,
  type ValidationError,
} from '@slowglass/core';
import type { AgeGateRecord } from '../model/age';
import { resumeStep, savedStep, withReading, type Step } from '../model/flow';
import { cleanAnswers, isComplete, type Answers } from '../model/reading';

const DEFAULT_NAME = 'Hollis';
const NAME_MAX = 24;

const StepValue = z.strictObject({ step: z.string() });
const ReadingValue = z.strictObject({ answers: z.record(z.string(), z.string()) });
const NameValue = z.strictObject({ name: z.string().min(1).max(NAME_MAX) });
const GateValue = z.strictObject({
  gate: z.enum(['adult', 'blocked']),
  source: z.enum(['os', 'dob']),
  checkedAt: z.int().nonnegative(),
});
const JsonRow = z.object({ v: z.string() });

export interface OnboardingSnapshot {
  readonly step: Step;
  readonly name: string;
  readonly ageGate: AgeGateRecord | null;
  /** Personality reading answers so far (SPEC-031 SG-ONBOARD-012). */
  readonly answers: Answers;
}

export type ConsentWriter = Pick<ConsentLedger, 'record'>;

export interface OnboardingStore {
  load(): AsyncResult<OnboardingSnapshot, StorageError>;
  saveStep(step: Step): AsyncResult<undefined, StorageError>;
  saveName(name: string): AsyncResult<undefined, StorageError>;
  saveAgeGate(rec: AgeGateRecord): AsyncResult<undefined, StorageError>;
  saveAnswers(answers: Answers): AsyncResult<undefined, StorageError>;
}

const asStorage = (e: ValidationError): StorageError => ({ kind: 'storage', code: 'Constraint', cause: e });

async function readJson<S extends z.ZodType>(
  sql: SqlDriver,
  q: { readonly sql: string; readonly key: string; readonly schema: S },
): AsyncResult<z.output<S> | null, StorageError> {
  const row = await sql.first(q.sql, [q.key]);
  if (!row.ok) return row;
  if (row.value === null) return ok(null);
  const text = parseAt(JsonRow, row.value, 'db');
  if (!text.ok) return err(asStorage(text.error));
  const v = parseJsonAt(q.schema, text.value.v, 'db');
  return v.ok ? ok(v.value) : err(asStorage(v.error));
}

const SETTING = 'SELECT value_json AS v FROM setting WHERE key = ?';
const PRIVACY = 'SELECT v FROM privacy_state WHERE k = ?';

/** The reading answers, cleaned of unknown ids (SPEC-031 SG-ONBOARD-012). */
async function loadAnswers(sql: SqlDriver): AsyncResult<Answers, StorageError> {
  const reading = await readJson(sql, { sql: SETTING, key: 'reading', schema: ReadingValue });
  return reading.ok ? ok(cleanAnswers(reading.value?.answers ?? {})) : reading;
}

export function createOnboardingStore(sql: SqlDriver, clock: Clock): OnboardingStore {
  const putSetting = async (key: string, value: unknown): AsyncResult<undefined, StorageError> => {
    const r = await sql.run(
      `INSERT INTO setting (key, value_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, rev = rev + 1, updated_at = excluded.updated_at`,
      [key, JSON.stringify(value), clock.now()],
    );
    return r.ok ? ok(undefined) : r;
  };
  return {
    async load() {
      const step = await readJson(sql, { sql: SETTING, key: 'onboarding', schema: StepValue });
      if (!step.ok) return step;
      const name = await readJson(sql, { sql: SETTING, key: 'hollis.name', schema: NameValue });
      if (!name.ok) return name;
      const gate = await readJson(sql, { sql: PRIVACY, key: 'age.gate', schema: GateValue });
      if (!gate.ok) return gate;
      const answers = await loadAnswers(sql);
      if (!answers.ok) return answers;
      // The saved step is only trusted as far as the saved age gate allows (SG-ONBOARD-010), and the card
      // and Meet only as far as the saved answers allow (SPEC-031).
      const resumed = resumeStep(savedStep(step.value?.step), gate.value?.gate ?? null);
      return ok({
        step: withReading(resumed, isComplete(answers.value)),
        name: name.value?.name ?? DEFAULT_NAME,
        ageGate: gate.value,
        answers: answers.value,
      });
    },
    saveStep: (step) => putSetting('onboarding', { step }),
    saveName: (name) => putSetting('hollis.name', { name }),
    saveAnswers: (answers) => putSetting('reading', { answers }),
    async saveAgeGate(rec) {
      const r = await sql.run(
        'INSERT INTO privacy_state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
        ['age.gate', JSON.stringify({ gate: rec.gate, source: rec.source, checkedAt: rec.checkedAt })],
      );
      return r.ok ? ok(undefined) : r;
    },
  };
}

/**
 * Interim consent writer (SPEC-030 §6.1): appends one validated `consent_event` row. Only `record` is
 * implemented; packages/privacy (W6) owns the full ledger and replaces this at the composition root.
 */
export function createSqlConsentWriter(
  sql: SqlDriver,
  deps: { readonly ids: { uuidv7(): string }; readonly clock: Clock },
): ConsentWriter {
  return {
    async record(e) {
      const parsed = parseAt(ConsentEventRow, { ...e, id: deps.ids.uuidv7(), at: deps.clock.now() }, 'db');
      if (!parsed.ok) return err(asStorage(parsed.error));
      const row: Row = parsed.value;
      const r = await sql.run(
        `INSERT INTO consent_event (id, purpose, recipient_id, decision, notice_version, policy_version, surface, at, locale)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id,
          row.purpose,
          row.recipient_id,
          row.decision,
          row.notice_version,
          row.policy_version,
          row.surface,
          row.at,
          row.locale,
        ],
      );
      return r.ok ? ok(undefined) : r;
    },
  };
}
