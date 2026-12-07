/**
 * SqlDriver port (06 §6.1). Default adapter: expo-sqlite with SQLCipher + FTS5 (packages/storage, W2).
 * Bootstrap order is fixed: DEK → PRAGMA key → cipher_version guard → migrations.
 */
import type { AsyncResult } from '../result';
import type { StorageError } from '../errors/taxonomy';

export type SqlValue = string | number | bigint | Uint8Array | null;
export type SqlParams = readonly SqlValue[];
export type SqlRow = Readonly<Record<string, SqlValue>>;

export interface SqlRunResult {
  readonly changes: number;
  readonly lastInsertRowId: number;
}

/** A transaction handle; only valid inside `transaction()`. */
export interface SqlTx {
  run(sql: string, params?: SqlParams): AsyncResult<SqlRunResult, StorageError>;
  all(sql: string, params?: SqlParams): AsyncResult<readonly SqlRow[], StorageError>;
  first(sql: string, params?: SqlParams): AsyncResult<SqlRow | null, StorageError>;
}

export interface SqlDriver extends SqlTx {
  /** Opens with the DEK and verifies `cipher_version` (CipherUnavailable / WrongKeyOrCorrupt). */
  open(dek: Uint8Array): AsyncResult<{ readonly cipherVersion: string }, StorageError>;
  /** Every multi-row operation is one transaction (06 §6.4). */
  transaction<T>(work: (tx: SqlTx) => AsyncResult<T, StorageError>): AsyncResult<T, StorageError>;
  close(): AsyncResult<undefined, StorageError>;
}
