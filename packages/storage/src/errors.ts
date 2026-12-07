/**
 * Storage error helpers (SPEC-009 §5). Owner: W2.
 *
 * The core taxonomy (frozen, O-owned) has no generic storage code and no "schema too new" code yet. The PR for
 * W2-S1 proposes `Unknown` and `SchemaTooNew`; until O lands them these helpers pick the closest existing code
 * in one place, so the switch is a one-line change here.
 */
import type { StorageCode, StorageError } from '@slowglass/core';

/**
 * Interim stand-in for the proposed `storage/Unknown`: an unrecognised SQLite failure. `Constraint` is
 * non-retryable and maps to STO-08 → UNK-03 ("a bug if seen"), which is what an unknown failure is.
 */
export const UNKNOWN_SQLITE_INTERIM: StorageCode = 'Constraint';

/**
 * Interim stand-in for the proposed `storage/Unknown` when the OS key store fails for an unknown reason. It must
 * never be `KeyMissing`: that offers "Start a new notebook" (STO-02). `DeviceLocked` is retried later and
 * never offers a reset (STO-05).
 */
export const UNKNOWN_KEYSTORE_INTERIM: StorageCode = 'DeviceLocked';

/**
 * The DB was written by a newer build whose `min_compatible_version` this build does not meet (an OTA rolled
 * back past a destructive migration). Interim encoding: `MigrationFailed` with `from > to`; proposed code
 * `SchemaTooNew` (copy: "update Slowglass", not STO-04's "try again").
 */
export const schemaTooNew = (dbVersion: number, buildVersion: number): StorageError => ({
  kind: 'storage',
  code: 'MigrationFailed',
  from: dbVersion,
  to: buildVersion,
});

export const isSchemaTooNew = (e: StorageError): boolean =>
  e.code === 'MigrationFailed' && e.from !== undefined && e.to !== undefined && e.from > e.to;

export const migrationFailed = (from: number, to: number, cause?: unknown): StorageError => ({
  kind: 'storage',
  code: 'MigrationFailed',
  from,
  to,
  ...(cause === undefined ? {} : { cause }),
});

/** The DB file exists but the vault has no DEK for it: offer restore or a (confirmed) new notebook, never auto-reset. */
export const keyMissingForExistingDb = (): StorageError => ({ kind: 'storage', code: 'KeyMissing' });
