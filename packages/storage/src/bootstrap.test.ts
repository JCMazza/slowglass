/**
 * Bootstrap order, the key/file decision and migrations, run against real SQLite (node:sqlite) behind fake
 * ports. SQLCipher itself runs on the device (dev drill, apps/mobile/src/platform/sqlite/dev-drill.ts); the
 * fake driver models its outcomes: keyed OK, cipher missing, wrong key.
 */
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, test } from 'vitest';
import { bootstrapDb, DEK } from './bootstrap';
import { isSchemaTooNew } from './errors';
import { LATEST_SCHEMA_VERSION, MIGRATIONS, type Migration } from './migrations/index';
import { startFreshNotebook } from './start-fresh';
import {
  createFakeDisk,
  createFakeDriver,
  createFakeFiles,
  createFakeVault,
  type FakeDisk,
} from './testing/index';

function rig(opts: { probe?: boolean } = {}) {
  const disk = createFakeDisk(() => new DatabaseSync(':memory:'));
  const vault = createFakeVault();
  const driver = createFakeDriver(disk);
  const files = createFakeFiles(disk);
  const deps = opts.probe === false ? { vault, driver } : { vault, driver, files };
  return { disk, vault, driver, files, deps };
}

const userVersion = (disk: FakeDisk) => disk.db?.prepare('PRAGMA user_version').get();
const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? null : r.error?.code);

describe('bootstrapDb: first run and warm start', () => {
  test('SG-STORE-001 SG-STORE-022 first run creates the DEK, keys the DB, applies every migration and records min_compatible', async () => {
    const { disk, vault, driver, deps } = rig();
    const res = await bootstrapDb(deps);
    expect(res).toEqual({
      ok: true,
      value: {
        cipherVersion: '4.x-fake',
        schemaVersion: LATEST_SCHEMA_VERSION,
        applied: LATEST_SCHEMA_VERSION,
        origin: 'first-run',
        newerThanBuild: false,
      },
    });
    expect(vault.created).toBe(1);
    expect(driver.keyedWith).toEqual([32]);
    expect(userVersion(disk)).toEqual({ user_version: LATEST_SCHEMA_VERSION });
    expect(disk.db?.prepare("SELECT value FROM meta WHERE key = 'min_compatible_version'").get()).toEqual({
      value: '1',
    });
  });

  test('SG-STORE-011 SG-STORE-002 warm start reuses the key and applies nothing', async () => {
    const { vault, deps } = rig();
    await bootstrapDb(deps);
    const again = await bootstrapDb(deps);
    expect(again.ok && again.value).toMatchObject({ applied: 0, origin: 'existing' });
    expect(vault.created).toBe(1);
  });

  test('SG-STORE-011 a v1 database from M0 migrates forward to the latest schema', async () => {
    const { disk, deps } = rig();
    await bootstrapDb({ ...deps, migrations: MIGRATIONS.slice(0, 1) });
    const res = await bootstrapDb(deps);
    expect(res.ok && res.value).toMatchObject({ applied: LATEST_SCHEMA_VERSION - 1, origin: 'existing' });
    expect(userVersion(disk)).toEqual({ user_version: LATEST_SCHEMA_VERSION });
  });
});

describe('bootstrapDb: cipher and key failures never write or delete', () => {
  test('SG-STORE-006 missing SQLCipher fails closed with CipherUnavailable and writes nothing', async () => {
    const { disk, deps } = rig();
    disk.noCipher = true;
    const res = await bootstrapDb(deps);
    expect(code(res)).toBe('CipherUnavailable');
    expect(disk.db).toBeNull();
  });

  test('SG-STORE-007 wrong key surfaces WrongKeyOrCorrupt and never migrates or deletes', async () => {
    const { disk, vault, deps } = rig();
    await bootstrapDb(deps);
    vault.keys.set(DEK, new Uint8Array(32).fill(0xee));
    const res = await bootstrapDb(deps);
    expect(code(res)).toBe('WrongKeyOrCorrupt');
    expect(disk.db).not.toBeNull();
    expect(disk.asideCount).toBe(0);
  });

  test('SG-STORE-014 DB exists but the key is missing: KeyMissing, no new key, the file untouched', async () => {
    const { disk, vault, driver, deps } = rig();
    await bootstrapDb(deps);
    vault.keys.delete(DEK);
    const before = driver.keyedWith.length;
    const res = await bootstrapDb(deps);
    expect(code(res)).toBe('KeyMissing');
    expect(vault.keys.has(DEK)).toBe(false);
    expect(driver.keyedWith.length).toBe(before); // never even tried to open
    expect(disk.db).not.toBeNull();
    expect(disk.asideCount).toBe(0);
  });

  test('SG-STORE-019 without a file probe, a missing key over an existing DB is detected by opening and the trial key is undone', async () => {
    const { disk, vault, deps } = rig({ probe: false });
    await bootstrapDb(deps);
    vault.keys.delete(DEK);
    const res = await bootstrapDb(deps);
    expect(code(res)).toBe('KeyMissing');
    expect(vault.keys.has(DEK)).toBe(false);
    expect(disk.db).not.toBeNull();
  });

  test('SG-STORE-003 a malformed key over an existing DB is KeyInvalidated and is not replaced', async () => {
    const { vault, deps } = rig();
    await bootstrapDb(deps);
    vault.keys.set(DEK, 'malformed');
    const res = await bootstrapDb(deps);
    expect(code(res)).toBe('KeyInvalidated');
    expect(vault.keys.get(DEK)).toBe('malformed');
  });

  test('SG-STORE-021 an unavailable key store is reported as-is and never creates a key', async () => {
    const { vault, disk, deps } = rig();
    vault.failWith = { kind: 'storage', code: 'DeviceLocked' };
    const res = await bootstrapDb(deps);
    expect(code(res)).toBe('DeviceLocked');
    expect(vault.created).toBe(0);
    expect(disk.db).toBeNull();
  });
});

describe('bootstrapDb: reinstall', () => {
  test('SG-STORE-013 a surviving DEK with no DB (iOS reinstall) is replaced and reported as a reinstall', async () => {
    const { vault, deps } = rig();
    vault.keys.set(DEK, new Uint8Array(32).fill(0x42));
    const res = await bootstrapDb(deps);
    expect(res.ok && res.value).toMatchObject({ origin: 'reinstall', applied: LATEST_SCHEMA_VERSION });
    expect(vault.keys.get(DEK)).not.toEqual(new Uint8Array(32).fill(0x42));
  });

  test('SG-STORE-013 a malformed key with no DB is replaced (nothing it could open exists)', async () => {
    const { vault, deps } = rig();
    vault.keys.set(DEK, 'malformed');
    const res = await bootstrapDb(deps);
    expect(res.ok && res.value.origin).toBe('reinstall');
  });
});

describe('bootstrapDb: schema gate (OTA rollback)', () => {
  test('SG-STORE-018 a newer DB whose min_compatible this build meets opens without migrating', async () => {
    const { disk, deps } = rig();
    await bootstrapDb(deps); // the "newer build" wrote the latest schema
    const older = MIGRATIONS.slice(0, 3); // the rolled-back bundle knows only v3
    const res = await bootstrapDb({ ...deps, migrations: older });
    expect(res.ok && res.value).toMatchObject({
      schemaVersion: LATEST_SCHEMA_VERSION,
      applied: 0,
      newerThanBuild: true,
    });
    expect(userVersion(disk)).toEqual({ user_version: LATEST_SCHEMA_VERSION });
  });

  test('SG-STORE-012 a newer DB that raised min_compatible past this build is refused, not downgraded', async () => {
    const { disk, deps } = rig();
    await bootstrapDb(deps);
    disk.db?.exec("UPDATE meta SET value = '99' WHERE key = 'min_compatible_version'");
    disk.db?.exec('PRAGMA user_version = 100');
    const res = await bootstrapDb(deps);
    expect(res.ok).toBe(false);
    expect(!res.ok && isSchemaTooNew(res.error)).toBe(true);
    expect(!res.ok && res.error).toMatchObject({ from: 100, to: LATEST_SCHEMA_VERSION });
    expect(userVersion(disk)).toEqual({ user_version: 100 });
  });

  test('SG-STORE-012 a newer DB with no readable min_compatible is treated as too new', async () => {
    const { disk, deps } = rig();
    await bootstrapDb(deps);
    disk.db?.exec("DELETE FROM meta WHERE key = 'min_compatible_version'");
    disk.db?.exec('PRAGMA user_version = 100');
    const res = await bootstrapDb(deps);
    expect(!res.ok && isSchemaTooNew(res.error)).toBe(true);
  });

  test('SG-STORE-009 a failing migration rolls back its own transaction and keeps earlier ones', async () => {
    const { disk, deps } = rig();
    const broken: Migration = {
      version: LATEST_SCHEMA_VERSION + 1,
      name: 'broken',
      minCompatible: 1,
      statements: ['CREATE TABLE x (a INTEGER) STRICT', 'INSERT INTO nope VALUES (1)'],
    };
    const res = await bootstrapDb({ ...deps, migrations: [...MIGRATIONS, broken] });
    expect(!res.ok && res.error).toMatchObject({
      code: 'MigrationFailed',
      from: LATEST_SCHEMA_VERSION,
      to: LATEST_SCHEMA_VERSION + 1,
    });
    expect(userVersion(disk)).toEqual({ user_version: LATEST_SCHEMA_VERSION });
    expect(disk.db?.prepare("SELECT name FROM sqlite_master WHERE name = 'x'").get()).toBeUndefined();
  });

  test('SG-STORE-010 SG-STORE-024 a journal that breaks the rules is refused before touching the key', async () => {
    const { vault, deps } = rig();
    const gap: Migration = { version: 9, name: 'gap', minCompatible: 1, statements: [] };
    const res = await bootstrapDb({ ...deps, migrations: [...MIGRATIONS, gap] });
    expect(code(res)).toBe('MigrationFailed');
    expect(vault.created).toBe(0);
  });
});

describe('startFreshNotebook', () => {
  test('SG-STORE-020 after a confirmed start-fresh the old file is set aside (kept), the key replaced, a new DB made', async () => {
    const { disk, vault, deps, files } = rig();
    await bootstrapDb(deps);
    vault.keys.delete(DEK);
    expect(code(await bootstrapDb(deps))).toBe('KeyMissing');
    const res = await startFreshNotebook({ ...deps, files }, { userConfirmed: true, reason: 'KeyMissing' });
    expect(res.ok && res.value).toMatchObject({ origin: 'first-run', applied: LATEST_SCHEMA_VERSION });
    expect(disk.asideCount).toBe(1);
  });

  test('SG-STORE-020 if the key came back before the user confirmed, start-fresh just opens the old notebook', async () => {
    const { disk, vault, deps, files } = rig();
    await bootstrapDb(deps);
    const res = await startFreshNotebook({ ...deps, files }, { userConfirmed: true, reason: 'KeyMissing' });
    expect(res.ok && res.value.origin).toBe('existing');
    expect(disk.asideCount).toBe(0);
    expect(vault.created).toBe(1);
  });

  test('SG-STORE-020 a readable key is never reset, even when the screen reported KeyInvalidated', async () => {
    const { disk, vault, deps, files } = rig();
    await bootstrapDb(deps);
    const res = await startFreshNotebook(
      { ...deps, files },
      { userConfirmed: true, reason: 'KeyInvalidated' },
    );
    expect(res.ok && res.value.origin).toBe('existing');
    expect(disk.asideCount).toBe(0);
    expect(vault.created).toBe(1);
  });

  test.each(['KeyMissing', 'KeyInvalidated'] as const)(
    'SG-STORE-020 SG-STORE-021 a key-store failure during start-fresh (%s) moves no file and removes no key',
    async (reason) => {
      const { disk, vault, deps, files } = rig();
      await bootstrapDb(deps);
      vault.failWith = { kind: 'storage', code: 'DeviceLocked' };
      const res = await startFreshNotebook({ ...deps, files }, { userConfirmed: true, reason });
      expect(code(res)).toBe('DeviceLocked');
      expect(disk.asideCount).toBe(0);
      expect(disk.db).not.toBeNull();
      vault.failWith = null;
      expect(vault.keys.has(DEK)).toBe(true);
      const again = await bootstrapDb(deps);
      expect(again.ok && again.value.origin).toBe('existing');
    },
  );

  test('SG-STORE-020 a confirmation given for another situation resets nothing and reports the current one', async () => {
    const { disk, vault, deps, files } = rig();
    await bootstrapDb(deps);
    vault.keys.delete(DEK);
    const res = await startFreshNotebook(
      { ...deps, files },
      { userConfirmed: true, reason: 'KeyInvalidated' },
    );
    expect(code(res)).toBe('KeyMissing');
    expect(disk.asideCount).toBe(0);
    expect(vault.created).toBe(1);
  });

  test('SG-STORE-020 if setting the old file aside fails, the key is left alone', async () => {
    const { vault, deps, driver } = rig();
    await bootstrapDb(deps);
    vault.keys.set(DEK, 'malformed');
    const failing = {
      exists: async () => ({ ok: true as const, value: true }),
      setAside: async () => ({
        ok: false as const,
        error: { kind: 'storage' as const, code: 'DiskFull' as const },
      }),
    };
    const res = await startFreshNotebook(
      { vault, driver, files: failing },
      { userConfirmed: true, reason: 'KeyInvalidated' },
    );
    expect(code(res)).toBe('DiskFull');
    expect(vault.keys.get(DEK)).toBe('malformed');
  });
});
