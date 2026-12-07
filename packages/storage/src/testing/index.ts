/**
 * Test doubles for the storage ports (tests only). The SQL driver runs real SQLite (node:sqlite, which has FTS5)
 * behind the SqlDriver port; the test passes the `DatabaseSync` in, so this file needs no Node types.
 * The fake driver models SQLCipher's three outcomes by remembering which key "encrypted" the file.
 */
import {
  err,
  ok,
  type KeyName,
  type KeyVault,
  type Result,
  type SqlDriver,
  type SqlTx,
  type StorageError,
} from '@slowglass/core';
import type { DbFiles } from '../db-files';

/** The slice of node:sqlite's DatabaseSync the fake driver uses. */
export interface SyncDb {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...p: never[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    all(...p: never[]): unknown[];
    get(...p: never[]): unknown;
  };
}

/** Disk + key model shared by the fakes: one "file" whose content is a SyncDb sealed with a key fingerprint. */
export interface FakeDisk {
  db: SyncDb | null;
  sealedWith: string | null;
  asideCount: number;
  /** Simulates a build without SQLCipher. */
  noCipher: boolean;
  /** Opens the file with a key fingerprint: creates it when absent, refuses a different key. */
  openWith(keyPrint: string): SyncDb | 'wrong-key' | 'no-cipher';
  /** Moves the file away (counted, never deleted). Returns how many files moved. */
  moveAside(): number;
}

export function createFakeDisk(newDb: () => SyncDb): FakeDisk {
  const disk: FakeDisk = {
    db: null,
    sealedWith: null,
    asideCount: 0,
    noCipher: false,
    openWith(keyPrint) {
      if (disk.noCipher) return 'no-cipher';
      if (disk.db !== null && disk.sealedWith !== keyPrint) return 'wrong-key';
      disk.db ??= newDb();
      disk.sealedWith = keyPrint;
      return disk.db;
    },
    moveAside() {
      if (disk.db === null) return 0;
      disk.db = null;
      disk.sealedWith = null;
      disk.asideCount += 1;
      return 1;
    },
  };
  return disk;
}

const fp = (k: Uint8Array): string => Array.from(k, (b) => b.toString(16).padStart(2, '0')).join('');
const fail = (code: StorageError['code'], cause?: unknown): StorageError => ({
  kind: 'storage',
  code,
  cause,
});

function txOn(db: SyncDb): SqlTx {
  const params = (p: readonly unknown[] = []) => p as never[];
  return {
    run: async (sql, p) => {
      try {
        const r = db.prepare(sql).run(...params(p));
        return ok({ changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) });
      } catch (e) {
        return err(fail('Constraint', e));
      }
    },
    all: async (sql, p) => {
      try {
        return ok(db.prepare(sql).all(...params(p)) as never);
      } catch (e) {
        return err(fail('Constraint', e));
      }
    },
    first: async (sql, p) => {
      try {
        return ok((db.prepare(sql).get(...params(p)) ?? null) as never);
      } catch (e) {
        return err(fail('Constraint', e));
      }
    },
  };
}

export interface FakeDriver extends SqlDriver {
  readonly keyedWith: number[];
}

export function createFakeDriver(disk: FakeDisk): FakeDriver {
  let tx: SqlTx | null = null;
  let handle: SyncDb | null = null;
  const notOpen = () => Promise.resolve(err(fail('NotFound')));
  const driver: FakeDriver = {
    keyedWith: [],
    open: async (dek) => {
      driver.keyedWith.push(dek.length);
      const db = disk.openWith(fp(dek));
      if (db === 'no-cipher') return err(fail('CipherUnavailable'));
      if (db === 'wrong-key') return err(fail('WrongKeyOrCorrupt'));
      handle = db;
      tx = txOn(db);
      return ok({ cipherVersion: '4.x-fake' });
    },
    run: (sql, p) => tx?.run(sql, p) ?? notOpen(),
    all: (sql, p) => tx?.all(sql, p) ?? notOpen(),
    first: (sql, p) => tx?.first(sql, p) ?? notOpen(),
    transaction: async <T>(work: (t: SqlTx) => Promise<Result<T, StorageError>>) => {
      if (tx === null || handle === null) return err(fail('NotFound'));
      handle.exec('BEGIN');
      const r = await work(tx);
      handle.exec(r.ok ? 'COMMIT' : 'ROLLBACK');
      return r;
    },
    close: async () => {
      tx = null;
      handle = null;
      return ok(undefined);
    },
  };
  return driver;
}

export function createFakeFiles(disk: FakeDisk): DbFiles {
  return {
    exists: async () => ok(disk.db !== null),
    setAside: async () => ok(disk.moveAside()),
  };
}

export interface FakeVault extends KeyVault {
  readonly keys: Map<KeyName, Uint8Array | 'malformed'>;
  created: number;
  /** When set, every call fails with this error (an unavailable key store). */
  failWith: StorageError | null;
}

export function createFakeVault(): FakeVault {
  let seq = 0;
  const vault: FakeVault = {
    keys: new Map(),
    created: 0,
    failWith: null,
    get: async (name) => {
      if (vault.failWith) return err(vault.failWith);
      const k = vault.keys.get(name);
      if (k === 'malformed') return err(fail('KeyInvalidated'));
      return ok(k === undefined ? null : new Uint8Array(k));
    },
    getOrCreate: async (name) => {
      const have = await vault.get(name);
      if (!have.ok || have.value !== null) return have as never;
      vault.created += 1;
      seq += 1;
      const k = new Uint8Array(32).fill(seq);
      vault.keys.set(name, k);
      return ok(new Uint8Array(k));
    },
    destroy: async (name) => {
      if (vault.failWith) return err(vault.failWith);
      vault.keys.delete(name);
      return ok(undefined);
    },
  };
  return vault;
}
