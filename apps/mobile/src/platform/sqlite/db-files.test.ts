/** DbFiles over expo-file-system, with the native modules mocked at the Jest boundary (SPEC-009). */
import { File } from 'expo-file-system';
import type { Clock } from '@slowglass/core';
import { EpochMs } from '@slowglass/contracts';
import { createDbFiles, databaseDirectoryUri, setAsideName } from './db-files';

const mockDisk = new Map<string, boolean>();
const mockRenames: [string, string][] = [];

jest.mock('expo-sqlite', () => ({ defaultDatabaseDirectory: '/data/user/0/app/files/SQLite' }));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((dir: string, name: string) => ({
    get exists() {
      return mockDisk.get(`${dir}/${name}`) === true;
    },
    rename: (to: string) => {
      mockRenames.push([name, to]);
      mockDisk.delete(`${dir}/${name}`);
    },
  })),
}));

const clock: Clock = { now: () => EpochMs.parse(1_765_000_000_000), monotonicMs: () => 0 };
const DIR = 'file:///data/user/0/app/files/SQLite';

beforeEach(() => {
  mockDisk.clear();
  mockRenames.length = 0;
});

test('SG-STORE-014 exists() looks only at the main file', async () => {
  mockDisk.set(`${DIR}/slowglass.db-wal`, true);
  expect(await createDbFiles(clock).exists()).toEqual({ ok: true, value: false });
  mockDisk.set(`${DIR}/slowglass.db`, true);
  expect(await createDbFiles(clock).exists()).toEqual({ ok: true, value: true });
  expect(File).toHaveBeenCalledWith(DIR, 'slowglass.db');
});

test('SG-STORE-020 setAside renames the DB and its companions with one timestamp and deletes nothing', async () => {
  mockDisk.set(`${DIR}/slowglass.db`, true);
  mockDisk.set(`${DIR}/slowglass.db-wal`, true);
  const res = await createDbFiles(clock).setAside();
  expect(res).toEqual({ ok: true, value: 2 });
  expect(mockRenames).toEqual([
    ['slowglass.db', 'slowglass.set-aside-1765000000000.db'],
    ['slowglass.db-wal', 'slowglass.set-aside-1765000000000.db-wal'],
  ]);
});

test('SG-STORE-020 setAside with nothing there is a no-op', async () => {
  expect(await createDbFiles(clock).setAside()).toEqual({ ok: true, value: 0 });
});

test('a missing database directory is an error, never "no database"', async () => {
  const res = await createDbFiles(clock, 'slowglass.db', null).exists();
  expect(res.ok).toBe(false);
});

test('path helpers', () => {
  expect(databaseDirectoryUri('/a/b')).toBe('file:///a/b');
  expect(databaseDirectoryUri('file:///a/b')).toBe('file:///a/b');
  expect(databaseDirectoryUri(42)).toBeNull();
  expect(setAsideName('drill.db', '-shm', 5)).toBe('drill.set-aside-5.db-shm');
});
