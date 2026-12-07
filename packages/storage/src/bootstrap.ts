/**
 * Encrypted DB bootstrap (06 §6.1–6.2). The order is fixed and is the whole point of this file:
 *   1. DEK from the KeyVault (created on first run: 32 random bytes, device-only, no biometrics);
 *   2. `driver.open(dek)`: PRAGMA key → `cipher_version` guard (CipherUnavailable, never plaintext)
 *      → a read that proves the key (WrongKeyOrCorrupt);
 *   3. forward-only migrations, one transaction each, `user_version` bumped inside the transaction.
 *
 * A DB that exists with a missing key fails at step 2 with WrongKeyOrCorrupt and is never deleted here:
 * the UI offers "Restore from backup / Start fresh" (06 §6.2). Owner: W2 (seeded by M0).
 */
import { err, ok, type AsyncResult, type KeyVault, type SqlDriver, type StorageError } from '@slowglass/core';
import { MIGRATIONS, type Migration } from './migrations/index';

export interface DbBootstrapDeps {
  readonly vault: KeyVault;
  readonly driver: SqlDriver;
  /** Defaults to the shipped MIGRATIONS; tests inject their own. */
  readonly migrations?: readonly Migration[];
}

export interface DbReady {
  readonly cipherVersion: string;
  /** `user_version` after migrating. */
  readonly schemaVersion: number;
  /** How many migrations ran in this bootstrap (0 on a warm start). */
  readonly applied: number;
}

const migrationFailed = (from: number, to: number, cause?: unknown): StorageError => ({
  kind: 'storage',
  code: 'MigrationFailed',
  from,
  to,
  ...(cause === undefined ? {} : { cause }),
});

/** Migrations must be numbered 1..n without gaps; anything else is a build defect caught by tests. */
export function migrationsAreContiguous(migrations: readonly Migration[]): boolean {
  return migrations.every((m, i) => m.version === i + 1);
}

async function readUserVersion(driver: SqlDriver): AsyncResult<number, StorageError> {
  const row = await driver.first('PRAGMA user_version');
  if (!row.ok) return row;
  const v = row.value?.['user_version'];
  return typeof v === 'number' ? ok(v) : ok(0);
}

async function applyMigration(driver: SqlDriver, m: Migration): AsyncResult<undefined, StorageError> {
  const res = await driver.transaction(async (tx) => {
    for (const sql of m.statements) {
      const step = await tx.run(sql);
      if (!step.ok) return step;
    }
    // Integer from our own table, never user input: safe to inline (PRAGMA takes no bound parameters).
    const bump = await tx.run(`PRAGMA user_version = ${String(m.version)}`);
    return bump.ok ? ok(undefined) : bump;
  });
  return res.ok ? res : err(migrationFailed(m.version - 1, m.version, res.error));
}

/**
 * @complexity time O(M·S) for M pending migrations of S statements; one transaction per migration.
 */
export async function bootstrapDb(deps: DbBootstrapDeps): AsyncResult<DbReady, StorageError> {
  const migrations = deps.migrations ?? MIGRATIONS;
  if (!migrationsAreContiguous(migrations)) return err(migrationFailed(0, migrations.length));

  const dek = await deps.vault.getOrCreate('db.dek');
  if (!dek.ok) return dek;
  const opened = await deps.driver.open(dek.value);
  dek.value.fill(0); // the driver has keyed the connection; drop our copy of the key bytes
  if (!opened.ok) return opened;

  const current = await readUserVersion(deps.driver);
  if (!current.ok) return current;
  const latest = migrations.length;
  // A newer schema means an OTA rolled back below the DB: refuse rather than corrupt it.
  if (current.value > latest) return err(migrationFailed(current.value, latest));

  for (const m of migrations.slice(current.value)) {
    const step = await applyMigration(deps.driver, m);
    if (!step.ok) return step;
  }
  return ok({
    cipherVersion: opened.value.cipherVersion,
    schemaVersion: latest,
    applied: latest - current.value,
  });
}
