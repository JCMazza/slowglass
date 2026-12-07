/**
 * Encrypted DB bootstrap (06 §6.1–6.2, SPEC-009). The order is fixed and is the whole point of this file:
 *   1. Look before touching anything: does the DB file exist (DbFiles) and what does the vault hold?
 *   2. Decide (planKey): open, first run, reinstall, or refuse. Never create a key over an existing DB,
 *      never treat a key-store failure as "no key", never delete a file.
 *   3. `driver.open(dek)`: PRAGMA key → `cipher_version` guard (CipherUnavailable, never plaintext) → a read
 *      that proves the key (WrongKeyOrCorrupt).
 *   4. Schema gate and forward-only migrations, one transaction each (migrate.ts).
 * Owner: W2 (seeded by M0).
 */
import {
  assertNever,
  err,
  ok,
  type AsyncResult,
  type KeyVault,
  type SqlDriver,
  type StorageError,
} from '@slowglass/core';
import type { DbFiles } from './db-files';
import { keyMissingForExistingDb, migrationFailed } from './errors';
import { migrateToLatest } from './migrate';
import { checkJournal, MIGRATIONS, type Migration } from './migrations/index';
import { planKey, type DbPresence, type KeyPlan, type KeyRead } from './plans';

export interface DbBootstrapDeps {
  readonly vault: KeyVault;
  readonly driver: SqlDriver;
  /**
   * The file probe. Optional only so the current composition root keeps compiling; without it a missing key
   * is detected by opening (SG-STORE-019) and a reinstall reuses the surviving key. O wires it (PR proposal).
   */
  readonly files?: DbFiles;
  /** Defaults to the shipped MIGRATIONS; tests inject their own. */
  readonly migrations?: readonly Migration[];
}

/** How this open came about. `first-run` and `reinstall` are where the app checks for a backup to restore. */
export type DbOrigin = 'existing' | 'first-run' | 'reinstall';

export interface DbReady {
  readonly cipherVersion: string;
  /** `user_version` after migrating (higher than this build's latest when `newerThanBuild`). */
  readonly schemaVersion: number;
  /** How many migrations ran in this bootstrap (0 on a warm start). */
  readonly applied: number;
}

/** What `bootstrapDb` returns: DbReady (the shape the composition root already uses) plus how it opened. */
export interface DbOpened extends DbReady {
  readonly origin: DbOrigin;
  readonly newerThanBuild: boolean;
}

export const DEK = 'db.dek' as const;

async function presence(files: DbFiles | undefined): AsyncResult<DbPresence, StorageError> {
  if (files === undefined) return ok('unknown');
  const e = await files.exists();
  return e.ok ? ok(e.value ? 'exists' : 'absent') : e;
}

async function readKey(vault: KeyVault): Promise<{ read: KeyRead; key: Uint8Array | null }> {
  const got = await vault.get(DEK);
  if (got.ok) return { read: { kind: got.value === null ? 'absent' : 'present' }, key: got.value };
  if (got.error.code === 'KeyInvalidated') return { read: { kind: 'malformed' }, key: null };
  return { read: { kind: 'failed', error: got.error }, key: null };
}

async function replaceKey(deps: DbBootstrapDeps): AsyncResult<Uint8Array, StorageError> {
  // Stray -wal/-shm from the old install would not open under the new key: move them aside, never delete.
  if (deps.files !== undefined) {
    const aside = await deps.files.setAside();
    if (!aside.ok) return aside;
  }
  const gone = await deps.vault.destroy(DEK);
  return gone.ok ? deps.vault.getOrCreate(DEK) : gone;
}

interface Keyed {
  readonly dek: Uint8Array;
  readonly origin: DbOrigin;
  readonly verify: boolean;
}

async function keyFor(
  plan: KeyPlan,
  deps: DbBootstrapDeps,
  key: Uint8Array | null,
): AsyncResult<Keyed, StorageError> {
  switch (plan.kind) {
    case 'refuse':
      return err(plan.error);
    case 'open-existing':
      return key === null
        ? err(keyMissingForExistingDb())
        : ok({ dek: key, origin: 'existing', verify: false });
    case 'replace-reinstall': {
      const k = await replaceKey(deps);
      return k.ok ? ok({ dek: k.value, origin: 'reinstall', verify: false }) : k;
    }
    case 'create-first-run':
    case 'create-then-verify': {
      const k = await deps.vault.getOrCreate(DEK);
      return k.ok ? ok({ dek: k.value, origin: 'first-run', verify: plan.kind === 'create-then-verify' }) : k;
    }
    default:
      return assertNever(plan);
  }
}

async function open(deps: DbBootstrapDeps, keyed: Keyed): AsyncResult<string, StorageError> {
  const opened = await deps.driver.open(keyed.dek);
  keyed.dek.fill(0); // the driver has keyed the connection; drop our copy of the key bytes
  if (opened.ok) return ok(opened.value.cipherVersion);
  if (keyed.verify && opened.error.code === 'WrongKeyOrCorrupt') {
    // The file belongs to a key we no longer have: undo the key we just made so the state stays "key missing".
    await deps.vault.destroy(DEK);
    return err(keyMissingForExistingDb());
  }
  return opened;
}

/**
 * @complexity time O(M·S) for M pending migrations of S statements; one transaction per migration.
 */
export async function bootstrapDb(deps: DbBootstrapDeps): AsyncResult<DbOpened, StorageError> {
  const migrations = deps.migrations ?? MIGRATIONS;
  if (!checkJournal(migrations)) return err(migrationFailed(0, migrations.length));
  const db = await presence(deps.files);
  if (!db.ok) return db;
  const { read, key } = await readKey(deps.vault);
  const keyed = await keyFor(planKey(read, db.value), deps, key);
  if (!keyed.ok) return keyed;
  const cipherVersion = await open(deps, keyed.value);
  if (!cipherVersion.ok) return cipherVersion;
  const schema = await migrateToLatest(deps.driver, migrations);
  if (!schema.ok) return schema;
  return ok({ cipherVersion: cipherVersion.value, origin: keyed.value.origin, ...schema.value });
}
