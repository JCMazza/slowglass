/**
 * Paywall repository over the encrypted DB (SPEC-033 §6.1). Rows: `setting['paywall.preview']` =
 * {startedAt} (first start wins, SG-BILL-008), `setting['notify.ask']` = {choice, at}. It also reads the
 * name the person gave Hollis (`setting['hollis.name']`, written by onboarding) so the copy uses it.
 * Values are zod-parsed on read (boundary `db`). Nothing here touches the network (SG-BILL-007).
 * @complexity every call is one keyed row read or write: O(1)
 */
import * as z from 'zod';
import {
  err,
  ok,
  parseAt,
  parseJsonAt,
  type AsyncResult,
  type Clock,
  type SqlDriver,
  type StorageError,
} from '@slowglass/core';

export type NotifyChoice = 'granted' | 'refused' | 'not-now' | 'unavailable';

const DEFAULT_NAME = 'Hollis';
const NameValue = z.strictObject({ name: z.string().min(1).max(24) });
const JsonRow = z.object({ v: z.string() });

export interface PaywallStore {
  /** The name the person gave Hollis, or "Hollis". */
  loadName(): AsyncResult<string, StorageError>;
  /** Stores the preview start time unless a preview was already started. */
  startPreview(): AsyncResult<undefined, StorageError>;
  saveNotifyChoice(choice: NotifyChoice): AsyncResult<undefined, StorageError>;
}

const UPSERT = `INSERT INTO setting (key, value_json, updated_at) VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, rev = rev + 1, updated_at = excluded.updated_at`;
const INSERT_ONCE = `INSERT INTO setting (key, value_json, updated_at) VALUES (?, ?, ?)
  ON CONFLICT(key) DO NOTHING`;

export function createPaywallStore(sql: SqlDriver, clock: Clock): PaywallStore {
  const write = async (q: string, key: string, value: unknown): AsyncResult<undefined, StorageError> => {
    const r = await sql.run(q, [key, JSON.stringify(value), clock.now()]);
    return r.ok ? ok(undefined) : r;
  };
  return {
    async loadName() {
      const row = await sql.first('SELECT value_json AS v FROM setting WHERE key = ?', ['hollis.name']);
      if (!row.ok) return row;
      if (row.value === null) return ok(DEFAULT_NAME);
      const text = parseAt(JsonRow, row.value, 'db');
      const v = text.ok ? parseJsonAt(NameValue, text.value.v, 'db') : text;
      return v.ok ? ok(v.value.name) : err({ kind: 'storage', code: 'Constraint', cause: v.error });
    },
    startPreview: () => write(INSERT_ONCE, 'paywall.preview', { startedAt: clock.now() }),
    saveNotifyChoice: (choice) => write(UPSERT, 'notify.ask', { choice, at: clock.now() }),
  };
}
