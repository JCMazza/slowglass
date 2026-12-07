/**
 * M0 spike S2 (dev only): SQLCipher on the device with a throwaway DB file, never the user's DB.
 *   1. open with key A, write a row, close;
 *   2. open with key B → must fail WrongKeyOrCorrupt (the driver closes the handle; the file is untouched);
 *   3. open the same file with NO key → must fail to read: this is exactly what a build without SQLCipher
 *      (expo-sqlite treats PRAGMA key as a no-op) would see, and the driver's cipher_version guard turns that
 *      case into CipherUnavailable before any read (unit-tested in expo-sqlite-driver.test.ts);
 *   4. open with key A again → the row is back.
 * The keys are fixed, non-secret test bytes. Owner: O (M0 spike); W2 keeps or deletes it.
 */
import { deleteDatabaseAsync, openDatabaseAsync } from 'expo-sqlite';
import { fromPromise } from '@slowglass/core';
import type { SpikeReport } from '../../shared/lib/dev-spikes';
import { ms } from '../../shared/lib/dev-spikes';
import { createExpoSqliteDriver } from './expo-sqlite-driver';

const SPIKE_DB = 'spike-cipher.db';
const keyOf = (byte: number): Uint8Array => new Uint8Array(32).fill(byte);

async function wipe(): Promise<void> {
  await fromPromise(
    () => deleteDatabaseAsync(SPIKE_DB),
    () => null,
  );
}

async function writeWithKeyA(): Promise<{ ok: boolean; openMs: number; cipher: string }> {
  const d = createExpoSqliteDriver(SPIKE_DB);
  const t0 = performance.now();
  const opened = await d.open(keyOf(0x11));
  const openMs = performance.now() - t0;
  if (!opened.ok) return { ok: false, openMs, cipher: opened.error.code };
  const made = await d.run('CREATE TABLE t(v TEXT NOT NULL) STRICT');
  const put = await d.run('INSERT INTO t(v) VALUES (?)', ['canary']);
  await d.close();
  return { ok: made.ok && put.ok, openMs, cipher: opened.value.cipherVersion };
}

async function openWith(byte: number): Promise<string> {
  const d = createExpoSqliteDriver(SPIKE_DB);
  const r = await d.open(keyOf(byte));
  if (!r.ok) return r.error.code;
  const row = await d.first('SELECT v FROM t');
  await d.close();
  return row.ok ? `read:${String(row.value?.['v'])}` : row.error.code;
}

/** Un-keyed open: what a plaintext-only SQLite build sees. Returns 'unreadable' or 'READABLE'. */
async function openWithoutKey(): Promise<string> {
  const db = await fromPromise(
    () => openDatabaseAsync(SPIKE_DB),
    () => null,
  );
  if (!db.ok) return 'open-failed';
  const read = await fromPromise(
    () => db.value.getFirstAsync('SELECT count(*) AS n FROM sqlite_master'),
    () => null,
  );
  await fromPromise(
    () => db.value.closeAsync(),
    () => null,
  );
  return read.ok ? 'READABLE' : 'unreadable';
}

export async function runSqlCipherSpike(): Promise<SpikeReport> {
  await wipe();
  const a = await writeWithKeyA();
  const wrong = await openWith(0x22);
  const bare = await openWithoutKey();
  const again = await openWith(0x11);
  await wipe();
  const pass = a.ok && wrong === 'WrongKeyOrCorrupt' && bare === 'unreadable' && again === 'read:canary';
  return {
    id: 'S2',
    pass,
    lines: [
      `key A: ${a.ok ? 'ok' : 'FAILED'} · SQLCipher ${a.cipher} · open ${ms(a.openMs)}`,
      `wrong key B: ${wrong}`,
      `no key (plaintext build view): ${bare}`,
      `key A again: ${again}`,
    ],
  };
}
