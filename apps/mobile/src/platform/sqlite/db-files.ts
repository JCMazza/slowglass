/**
 * DbFiles over expo-file-system (SPEC-009 SG-STORE-013/014/020). Owner: W2.
 *
 * The database lives in expo-sqlite's default directory (Android `files/SQLite`, iOS `Documents/SQLite`,
 * excluded from OS backup by the app's config plugins). Setting aside renames the DB and its -wal/-shm in the
 * same directory to `<name>.set-aside-<epoch ms><suffix>`: never deleted, still excluded from backup, and
 * still ciphertext. No file content is ever read here.
 */
import { File } from 'expo-file-system';
import { defaultDatabaseDirectory } from 'expo-sqlite';
import { err, fromThrowable, ok, type Clock, type StorageError } from '@slowglass/core';
import { UNKNOWN_SQLITE_INTERIM, type DbFiles } from '@slowglass/storage';
import { DB_NAME } from './expo-sqlite-driver';

const SUFFIXES = ['', '-wal', '-shm'] as const;

/** Native code answers a plain path or a file:// URI depending on the platform; File wants a URI. */
export function databaseDirectoryUri(dir: unknown): string | null {
  if (typeof dir !== 'string' || dir.length === 0) return null;
  return dir.startsWith('file://') ? dir : `file://${dir}`;
}

/** `slowglass.db` + `-wal` at t → `slowglass.set-aside-<t>.db-wal`. */
export function setAsideName(name: string, suffix: string, at: number): string {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  return `${stem}.set-aside-${String(at)}${ext}${suffix}`;
}

const ioError = (cause: unknown): StorageError => ({
  kind: 'storage',
  code: UNKNOWN_SQLITE_INTERIM,
  table: 'files',
  cause,
});

export function createDbFiles(
  clock: Clock,
  name: string = DB_NAME,
  dir: unknown = defaultDatabaseDirectory,
): DbFiles {
  const base = databaseDirectoryUri(dir);
  const file = (suffix: string) => (base === null ? null : new File(base, `${name}${suffix}`));
  return {
    exists() {
      const main = file('');
      if (main === null) return Promise.resolve(err(ioError(new Error('no database directory'))));
      return Promise.resolve(fromThrowable(() => main.exists, ioError));
    },
    setAside() {
      const at = clock.now();
      const moved = fromThrowable(() => {
        let n = 0;
        for (const suffix of SUFFIXES) {
          const f = file(suffix);
          if (f?.exists === true) {
            f.rename(setAsideName(name, suffix, at));
            n += 1;
          }
        }
        return n;
      }, ioError);
      return Promise.resolve(moved.ok ? ok(moved.value) : moved);
    },
  };
}
