/**
 * Bootstrap order and migrations, run against real SQLite (node:sqlite) behind a fake SqlDriver.
 * SQLCipher itself is exercised on device (dev gallery "DB" panel, spike 2); here the fake models its
 * three outcomes: keyed OK, cipher missing, wrong key.
 */
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { describe, expect, test } from 'vitest';
import {
  err,
  ok,
  type KeyVault,
  type Result,
  type SqlDriver,
  type SqlTx,
  type StorageError,
} from '@slowglass/core';
import { bootstrapDb, migrationsAreContiguous } from './bootstrap';
import { LATEST_SCHEMA_VERSION, MIGRATIONS, type Migration } from './migrations/index';

type Mode = 'ok' | 'no-cipher' | 'wrong-key';

function fakeVault(): KeyVault & { created: number } {
  const keys = new Map<string, Uint8Array>();
  const vault = {
    created: 0,
    getOrCreate: async (name: string) => {
      const have = keys.get(name);
      if (have) return ok(new Uint8Array(have));
      vault.created += 1;
      const k = new Uint8Array(32).fill(7);
      keys.set(name, k);
      return ok(new Uint8Array(k));
    },
    get: async (name: string) => ok(keys.get(name) ?? null),
    destroy: async (name: string) => {
      keys.delete(name);
      return ok(undefined);
    },
  };
  return vault;
}

function fakeDriver(db: DatabaseSync, mode: Mode = 'ok'): SqlDriver & { keyedWith: number[] } {
  const storageErr = (cause: unknown): StorageError => ({ kind: 'storage', code: 'Constraint', cause });
  const params = (p: readonly unknown[] = []) => p as SQLInputValue[];
  const tx: SqlTx = {
    run: async (sql, p) => {
      try {
        const r = db.prepare(sql).run(...params(p));
        return ok({ changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) });
      } catch (e) {
        return err(storageErr(e));
      }
    },
    all: async (sql, p) => ok(db.prepare(sql).all(...params(p)) as never),
    first: async (sql, p) => ok((db.prepare(sql).get(...params(p)) ?? null) as never),
  };
  const driver = {
    ...tx,
    keyedWith: [] as number[],
    open: async (dek: Uint8Array) => {
      driver.keyedWith.push(dek.length);
      if (mode === 'no-cipher') return err<StorageError>({ kind: 'storage', code: 'CipherUnavailable' });
      if (mode === 'wrong-key') return err<StorageError>({ kind: 'storage', code: 'WrongKeyOrCorrupt' });
      return ok({ cipherVersion: '4.x-fake' });
    },
    transaction: async <T>(work: (t: SqlTx) => Promise<Result<T, StorageError>>) => {
      db.exec('BEGIN');
      const r = await work(tx);
      db.exec(r.ok ? 'COMMIT' : 'ROLLBACK');
      return r;
    },
    close: async () => ok(undefined),
  };
  return driver;
}

describe('bootstrapDb', () => {
  test('first run: creates the DEK, keys the DB, applies every migration', async () => {
    const db = new DatabaseSync(':memory:');
    const vault = fakeVault();
    const driver = fakeDriver(db);
    const res = await bootstrapDb({ vault, driver });
    expect(res).toEqual(
      ok({ cipherVersion: '4.x-fake', schemaVersion: LATEST_SCHEMA_VERSION, applied: LATEST_SCHEMA_VERSION }),
    );
    expect(vault.created).toBe(1);
    expect(driver.keyedWith).toEqual([32]);
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: LATEST_SCHEMA_VERSION });
    expect(db.prepare("SELECT value FROM meta WHERE key = 'key_version'").get()).toEqual({ value: '1' });
  });

  test('SG-STORE-011 warm start reuses the key and applies nothing', async () => {
    const db = new DatabaseSync(':memory:');
    const vault = fakeVault();
    await bootstrapDb({ vault, driver: fakeDriver(db) });
    const again = await bootstrapDb({ vault, driver: fakeDriver(db) });
    expect(again.ok && again.value.applied).toBe(0);
    expect(vault.created).toBe(1);
  });

  test('SG-STORE-006 missing SQLCipher fails closed with CipherUnavailable and writes nothing', async () => {
    const db = new DatabaseSync(':memory:');
    const res = await bootstrapDb({ vault: fakeVault(), driver: fakeDriver(db, 'no-cipher') });
    expect(res.ok ? null : res.error.code).toBe('CipherUnavailable');
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 0 });
  });

  test('SG-STORE-007 wrong key surfaces WrongKeyOrCorrupt and never migrates or deletes', async () => {
    const db = new DatabaseSync(':memory:');
    const res = await bootstrapDb({ vault: fakeVault(), driver: fakeDriver(db, 'wrong-key') });
    expect(res.ok ? null : res.error.code).toBe('WrongKeyOrCorrupt');
  });

  test('SG-STORE-012 a DB newer than this build (OTA rollback) is refused, not downgraded', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`PRAGMA user_version = ${String(LATEST_SCHEMA_VERSION + 1)}`);
    const res = await bootstrapDb({ vault: fakeVault(), driver: fakeDriver(db) });
    expect(res.ok ? null : res.error).toMatchObject({
      code: 'MigrationFailed',
      from: LATEST_SCHEMA_VERSION + 1,
    });
  });

  test('SG-STORE-009 a failing migration rolls back its own transaction and keeps earlier ones', async () => {
    const db = new DatabaseSync(':memory:');
    const broken: Migration = { version: 2, name: 'broken', statements: ['CREATE TABLE x (a)', 'NOT SQL'] };
    const res = await bootstrapDb({
      vault: fakeVault(),
      driver: fakeDriver(db),
      migrations: [...MIGRATIONS, broken],
    });
    expect(res.ok ? null : res.error).toMatchObject({ code: 'MigrationFailed', from: 1, to: 2 });
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 1 });
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'x'").get()).toBeUndefined();
  });

  test('SG-STORE-010 migrations are numbered 1..n without gaps', () => {
    expect(migrationsAreContiguous(MIGRATIONS)).toBe(true);
    expect(migrationsAreContiguous([{ version: 2, name: 'gap', statements: [] }])).toBe(false);
  });
});
