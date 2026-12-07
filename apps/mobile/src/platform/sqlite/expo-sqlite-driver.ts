/**
 * SqlDriver over expo-sqlite built with SQLCipher + FTS5 (06 §6.1). Owner: W2 (seeded by M0).
 *
 * open(dek): PRAGMA key (raw 256-bit key, skips PBKDF2) → `PRAGMA cipher_version` must answer, else
 * CipherUnavailable (expo-sqlite treats PRAGMA key as a no-op without SQLCipher: we never write
 * plaintext) → a read of sqlite_master proves the key (WrongKeyOrCorrupt) → connection pragmas.
 *
 * Only one connection is used: `withExclusiveTransactionAsync` opens a second, un-keyed connection, so
 * transactions are explicit BEGIN IMMEDIATE / COMMIT / ROLLBACK on this one.
 */
import { openDatabaseAsync, type SQLiteBindValue, type SQLiteDatabase } from 'expo-sqlite';
import {
  err,
  fromPromise,
  ok,
  type AsyncResult,
  type SqlDriver,
  type SqlParams,
  type SqlRow,
  type SqlTx,
  type StorageCode,
  type StorageError,
} from '@slowglass/core';
import { UNKNOWN_SQLITE_INTERIM } from '@slowglass/storage';
import { toHex } from '../../shared/lib/hex';

export const DB_NAME = 'slowglass.db';
const KEY_HEX = /^[0-9a-f]{64}$/;
const CONNECTION_PRAGMAS = 'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;';

const CODE_BY_PATTERN: readonly (readonly [RegExp, StorageCode])[] = [
  [/not a database|SQLITE_NOTADB|file is encrypted/i, 'WrongKeyOrCorrupt'],
  [/SQLITE_BUSY|SQLITE_LOCKED|database is locked/i, 'Busy'],
  [/SQLITE_FULL|disk is full/i, 'DiskFull'],
  [/constraint/i, 'Constraint'],
];

/**
 * Maps a native SQLite failure to the taxonomy. Unknown failures surface as the interim unknown code
 * (`Constraint`, non-retryable) until O adds `storage/Unknown` (SPEC-001 §7).
 */
export function mapSqliteError(cause: unknown, fallback: StorageCode = UNKNOWN_SQLITE_INTERIM): StorageError {
  const text = cause instanceof Error ? cause.message : '';
  const hit = CODE_BY_PATTERN.find(([re]) => re.test(text));
  return { kind: 'storage', code: hit ? hit[1] : fallback, cause };
}

/** expo-sqlite binds no bigint: values beyond 2^53 must be stored as TEXT by the caller. */
function bindable(params: SqlParams = []): SQLiteBindValue[] {
  return params.map((v) => (typeof v === 'bigint' ? v.toString() : v));
}

function txOn(db: SQLiteDatabase): SqlTx {
  return {
    async run(sql, params) {
      const r = await fromPromise(
        () => db.runAsync(sql, bindable(params)),
        (c) => mapSqliteError(c),
      );
      return r.ok ? ok({ changes: r.value.changes, lastInsertRowId: r.value.lastInsertRowId }) : r;
    },
    all: (sql, params) =>
      fromPromise(
        () => db.getAllAsync<SqlRow>(sql, bindable(params)),
        (c) => mapSqliteError(c),
      ),
    first: (sql, params) =>
      fromPromise(
        () => db.getFirstAsync<SqlRow>(sql, bindable(params)),
        (c) => mapSqliteError(c),
      ),
  };
}

async function keyAndVerify(db: SQLiteDatabase, dek: Uint8Array): AsyncResult<string, StorageError> {
  const hex = toHex(dek);
  if (!KEY_HEX.test(hex)) return err({ kind: 'storage', code: 'KeyInvalidated' });
  // PRAGMA takes no bound parameters; the value is validated hex produced by us, never user input.
  const keyed = await fromPromise(
    () => db.execAsync(`PRAGMA key = "x'${hex}'"`),
    (c) => mapSqliteError(c),
  );
  if (!keyed.ok) return keyed;
  const cipher = await fromPromise(
    () => db.getFirstAsync<{ cipher_version?: string }>('PRAGMA cipher_version'),
    (c) => mapSqliteError(c, 'CipherUnavailable'),
  );
  if (!cipher.ok) return cipher;
  const version = cipher.value?.cipher_version;
  if (version === undefined || version === '') return err({ kind: 'storage', code: 'CipherUnavailable' });
  const probe = await fromPromise(
    () => db.getFirstAsync('SELECT count(*) AS n FROM sqlite_master'),
    (c) => mapSqliteError(c, 'WrongKeyOrCorrupt'),
  );
  if (!probe.ok) return probe;
  const pragmas = await fromPromise(
    () => db.execAsync(CONNECTION_PRAGMAS),
    (c) => mapSqliteError(c),
  );
  return pragmas.ok ? ok(version) : pragmas;
}

/** Best-effort close on a path that already reports a more useful error. */
async function closeQuietly(handle: SQLiteDatabase): Promise<void> {
  await fromPromise(
    () => handle.closeAsync(),
    () => null,
  );
}

export function createExpoSqliteDriver(name: string = DB_NAME): SqlDriver {
  let db: SQLiteDatabase | null = null;
  const notOpen = (): StorageError => ({ kind: 'storage', code: 'NotFound', table: 'connection' });
  const current = (): SqlTx | null => (db === null ? null : txOn(db));

  const exec = async (sql: string): AsyncResult<undefined, StorageError> => {
    if (db === null) return err(notOpen());
    const handle = db;
    const r = await fromPromise(
      () => handle.execAsync(sql),
      (c) => mapSqliteError(c),
    );
    return r.ok ? ok(undefined) : r;
  };

  return {
    async open(dek) {
      // Re-open (a retried bootstrap): release the previous connection instead of leaking it.
      const prev = db;
      db = null;
      if (prev !== null) await closeQuietly(prev);
      const opened = await fromPromise(
        () => openDatabaseAsync(name),
        (c) => mapSqliteError(c, 'WrongKeyOrCorrupt'),
      );
      if (!opened.ok) return opened;
      const verified = await keyAndVerify(opened.value, dek);
      if (!verified.ok) {
        await closeQuietly(opened.value);
        return verified;
      }
      db = opened.value;
      return ok({ cipherVersion: verified.value });
    },
    run: (sql, params) => current()?.run(sql, params) ?? Promise.resolve(err(notOpen())),
    all: (sql, params) => current()?.all(sql, params) ?? Promise.resolve(err(notOpen())),
    first: (sql, params) => current()?.first(sql, params) ?? Promise.resolve(err(notOpen())),
    async transaction(work) {
      const tx = current();
      if (tx === null) return err(notOpen());
      const begun = await exec('BEGIN IMMEDIATE');
      if (!begun.ok) return begun;
      const result = await work(tx);
      const end = await exec(result.ok ? 'COMMIT' : 'ROLLBACK');
      if (end.ok) return result;
      // A failed COMMIT leaves the transaction open on this single connection: roll it back so the next
      // BEGIN IMMEDIATE does not fail with "cannot start a transaction within a transaction".
      if (result.ok) await exec('ROLLBACK');
      return end;
    },
    async close() {
      if (db === null) return ok(undefined);
      const handle = db;
      db = null;
      const r = await fromPromise(
        () => handle.closeAsync(),
        (c) => mapSqliteError(c),
      );
      return r.ok ? ok(undefined) : r;
    },
  };
}
