/**
 * SqlDriver open order and failure modes with expo-sqlite mocked at the Jest boundary. The real
 * SQLCipher path runs on the emulator (dev gallery "Encrypted DB", spike 2).
 */
import { openDatabaseAsync } from 'expo-sqlite';
import { createExpoSqliteDriver } from './expo-sqlite-driver';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

type Behaviour = { cipher?: string | null; wrongKey?: boolean };

function fakeDb({ cipher = '4.6.1 community', wrongKey = false }: Behaviour = {}) {
  const exec: string[] = [];
  const db = {
    exec,
    execAsync: jest.fn(async (sql: string) => {
      exec.push(sql);
    }),
    getFirstAsync: jest.fn(async (sql: string) => {
      if (sql === 'PRAGMA cipher_version') return cipher === null ? null : { cipher_version: cipher };
      if (sql.startsWith('SELECT count(*)') && wrongKey) throw new Error('file is not a database');
      return { n: 0 };
    }),
    runAsync: jest.fn(async () => ({ changes: 1, lastInsertRowId: 7 })),
    getAllAsync: jest.fn(async () => []),
    closeAsync: jest.fn(async () => undefined),
  };
  jest.mocked(openDatabaseAsync).mockResolvedValue(db as never);
  return db;
}

const DEK = new Uint8Array(32).fill(0xab);

test('SG-STORE-005 SPEC-009/P1 keys the connection with the raw hex key before anything else, then sets pragmas', async () => {
  const db = fakeDb();
  const res = await createExpoSqliteDriver('t.db').open(DEK);
  expect(res).toEqual({ ok: true, value: { cipherVersion: '4.6.1 community' } });
  expect(db.exec[0]).toBe(`PRAGMA key = "x'${'ab'.repeat(32)}'"`);
  expect(db.exec[1]).toContain('PRAGMA secure_delete = ON');
});

test('SG-STORE-006 SPEC-009/P1 no SQLCipher (cipher_version empty) fails closed: CipherUnavailable, connection closed', async () => {
  const db = fakeDb({ cipher: null });
  const res = await createExpoSqliteDriver('t.db').open(DEK);
  expect(res.ok ? null : res.error.code).toBe('CipherUnavailable');
  expect(db.closeAsync).toHaveBeenCalled();
  expect(db.runAsync).not.toHaveBeenCalled();
});

test('SG-STORE-007 wrong key surfaces WrongKeyOrCorrupt and closes', async () => {
  const db = fakeDb({ wrongKey: true });
  const res = await createExpoSqliteDriver('t.db').open(DEK);
  expect(res.ok ? null : res.error.code).toBe('WrongKeyOrCorrupt');
  expect(db.closeAsync).toHaveBeenCalled();
});

test('SG-STORE-008 a key of the wrong length is refused before reaching SQLite', async () => {
  const db = fakeDb();
  const res = await createExpoSqliteDriver('t.db').open(new Uint8Array(16));
  expect(res.ok ? null : res.error.code).toBe('KeyInvalidated');
  expect(db.exec).toEqual([]);
});

test('queries before open return an error instead of throwing', async () => {
  const res = await createExpoSqliteDriver('t.db').run('SELECT 1');
  expect(res.ok).toBe(false);
});

test('transaction commits on Ok and rolls back on Err', async () => {
  const db = fakeDb();
  const driver = createExpoSqliteDriver('t.db');
  await driver.open(DEK);
  await driver.transaction(async (tx) => tx.run('INSERT 1'));
  await driver.transaction(async () => ({ ok: false, error: { kind: 'storage', code: 'Constraint' } }));
  expect(db.exec.slice(2)).toEqual(['BEGIN IMMEDIATE', 'COMMIT', 'BEGIN IMMEDIATE', 'ROLLBACK']);
});

test('a failed COMMIT is rolled back so the connection is usable again', async () => {
  const db = fakeDb();
  const driver = createExpoSqliteDriver('t.db');
  await driver.open(DEK);
  db.execAsync.mockImplementationOnce(async (sql: string) => {
    db.exec.push(sql);
  });
  db.execAsync.mockImplementationOnce(async (sql: string) => {
    db.exec.push(sql);
    throw new Error('SQLITE_BUSY: database is locked');
  });
  const res = await driver.transaction(async (tx) => tx.run('INSERT 1'));
  expect(res.ok ? null : res.error.code).toBe('Busy');
  expect(db.exec.slice(2)).toEqual(['BEGIN IMMEDIATE', 'COMMIT', 'ROLLBACK']);
});

test('re-opening closes the previous connection', async () => {
  const first = fakeDb();
  const driver = createExpoSqliteDriver('t.db');
  await driver.open(DEK);
  fakeDb();
  await driver.open(DEK);
  expect(first.closeAsync).toHaveBeenCalledTimes(1);
});
