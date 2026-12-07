/**
 * The migration runner and the schema gate (ADR-0005, SPEC-009 SG-STORE-009..012, 018). Owner: W2.
 */
import * as z from 'zod';
import { err, ok, parseAt, type AsyncResult, type SqlDriver, type StorageError } from '@slowglass/core';
import { migrationFailed, schemaTooNew, UNKNOWN_SQLITE_INTERIM } from './errors';
import type { Migration } from './migrations/index';
import { planSchema } from './plans';

export const MIN_COMPATIBLE_KEY = 'min_compatible_version';

export interface SchemaOutcome {
  /** `user_version` after this run. */
  readonly schemaVersion: number;
  readonly applied: number;
  /** The DB was written by a newer, compatible build (an OTA rolled back); nothing was migrated. */
  readonly newerThanBuild: boolean;
}

const UserVersionRow = z.object({ user_version: z.int().min(0) });
const MetaIntRow = z.object({ value: z.string().regex(/^\d{1,9}$/u) });

async function readUserVersion(driver: SqlDriver): AsyncResult<number, StorageError> {
  const row = await driver.first('PRAGMA user_version');
  if (!row.ok) return row;
  const parsed = parseAt(UserVersionRow, row.value, 'db');
  return parsed.ok
    ? ok(parsed.value.user_version)
    : err({ kind: 'storage', code: UNKNOWN_SQLITE_INTERIM, cause: parsed.error });
}

/** `meta.min_compatible_version`, or null when the row (or the meta table) is missing or malformed. */
async function readMinCompatible(driver: SqlDriver): AsyncResult<number | null, StorageError> {
  const row = await driver.first('SELECT value FROM meta WHERE key = ?', [MIN_COMPATIBLE_KEY]);
  if (!row.ok) return ok(null);
  const parsed = parseAt(MetaIntRow, row.value, 'db');
  return ok(parsed.ok ? Number(parsed.value.value) : null);
}

async function applyMigration(driver: SqlDriver, m: Migration): AsyncResult<undefined, StorageError> {
  const res = await driver.transaction(async (tx) => {
    for (const sql of m.statements) {
      const step = await tx.run(sql);
      if (!step.ok) return step;
    }
    const compat = await tx.run(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      [MIN_COMPATIBLE_KEY, String(m.minCompatible)],
    );
    if (!compat.ok) return compat;
    // Integer from our own journal, never user input: safe to inline (PRAGMA takes no bound parameters).
    const bump = await tx.run(`PRAGMA user_version = ${String(m.version)}`);
    return bump.ok ? ok(undefined) : bump;
  });
  return res.ok ? res : err(migrationFailed(m.version - 1, m.version, res.error));
}

/**
 * Reads the schema state and migrates forward, one transaction per migration. Never downgrades: a newer DB
 * opens as-is when this build meets its `min_compatible_version`, and is refused otherwise.
 * @complexity time O(M·S) for M pending migrations of S statements; space O(1)
 */
export async function migrateToLatest(
  driver: SqlDriver,
  migrations: readonly Migration[],
): AsyncResult<SchemaOutcome, StorageError> {
  const current = await readUserVersion(driver);
  if (!current.ok) return current;
  const latest = migrations.length;
  const minCompat = current.value > latest ? await readMinCompatible(driver) : ok(null);
  if (!minCompat.ok) return minCompat;
  const plan = planSchema(current.value, minCompat.value, latest);
  if (plan.kind === 'too-new') return err(schemaTooNew(current.value, latest));
  if (plan.kind === 'newer-compatible')
    return ok({ schemaVersion: current.value, applied: 0, newerThanBuild: true });
  if (plan.kind === 'current') return ok({ schemaVersion: latest, applied: 0, newerThanBuild: false });
  for (const m of migrations.slice(plan.from)) {
    const step = await applyMigration(driver, m);
    if (!step.ok) return step;
  }
  return ok({ schemaVersion: latest, applied: latest - plan.from, newerThanBuild: false });
}
