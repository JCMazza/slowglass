/**
 * Storage drill (dev builds only; SPEC-009 SG-STORE-027). Runs the real bootstrap (expo-sqlite + SQLCipher,
 * SecureStore, expo-file-system) on a throwaway `drill.db` with its own key slots (`sg.drill.*`), so the
 * user's notebook and DEK are never touched. It is the device half of spike 2 that M0 could not run: wrong
 * key, missing key, malformed key, start fresh, reinstall and an OTA rollback, each through the same code
 * path the app uses. Owner: W2. Wiring (a dev-gallery button, O/W1/W4) is proposed in the W2-S1 PR.
 */
import { defaultDatabaseDirectory, deleteDatabaseAsync } from 'expo-sqlite';
import { Directory, File } from 'expo-file-system';
import { fromPromise, fromThrowable, type Clock, type Result, type StorageError } from '@slowglass/core';
import {
  bootstrapDb,
  isSchemaTooNew,
  LATEST_SCHEMA_VERSION,
  MIGRATIONS,
  startFreshNotebook,
  type DbFiles,
  type DbOpened,
} from '@slowglass/storage';
import type { KeyVault, SqlDriver } from '@slowglass/core';
import type { SpikeReport } from '../../shared/lib/dev-spikes';
import { createDbFiles, databaseDirectoryUri } from './db-files';
import { createExpoSqliteDriver } from './expo-sqlite-driver';

export const DRILL_DB = 'drill.db';

/** Injected by the caller (composition root, dev only): sqlite may not import secure-store (boundaries). */
export interface StorageDrillDeps {
  readonly clock: Clock;
  /** A vault on throwaway slots, e.g. `createSecureStoreKeyVault({ prefix: 'sg.drill.' })`. */
  readonly vault: KeyVault;
  /** Writes a malformed value into that vault's `db.dek` slot (`writeMalformedDrillKey`). */
  readonly corruptKey: () => Promise<void>;
}

type Outcome = Result<DbOpened, StorageError>;
interface Deps {
  readonly vault: KeyVault;
  readonly driver: SqlDriver;
  readonly files: DbFiles;
  readonly corruptKey: () => Promise<void>;
}
interface Step {
  readonly label: string;
  readonly run: () => Promise<Outcome>;
  readonly pass: (r: Outcome) => boolean;
}

export function describeOutcome(r: Outcome): string {
  if (!r.ok) {
    const span = r.error.from === undefined ? '' : ` ${String(r.error.from)}→${String(r.error.to)}`;
    return `${r.error.code}${span}`;
  }
  const v = r.value;
  return `ok ${v.origin} v${String(v.schemaVersion)} +${String(v.applied)}${v.newerThanBuild ? ' newer' : ''}`;
}

const failed = (code: StorageError['code']): Outcome => ({ ok: false, error: { kind: 'storage', code } });
const isCode = (code: StorageError['code']) => (r: Outcome) => !r.ok && r.error.code === code;

/** Removes every drill file (including set-aside copies) and the drill key. Dev only; never the real DB. */
async function wipe(deps: Deps): Promise<void> {
  await deps.driver.close();
  await fromPromise(
    () => deleteDatabaseAsync(DRILL_DB),
    () => null,
  );
  const dir = databaseDirectoryUri(defaultDatabaseDirectory);
  if (dir !== null) {
    const names = fromThrowable(
      () => new Directory(dir).list().map((f) => f.name),
      () => [],
    );
    for (const name of names.ok ? names.value : []) {
      if (!name.startsWith('drill.')) continue;
      fromThrowable(
        () => {
          new File(dir, name).delete();
        },
        () => null,
      );
    }
  }
  await deps.vault.destroy('db.dek');
}

function openSteps(deps: Deps): readonly Step[] {
  const boot = () => bootstrapDb(deps);
  return [
    {
      label: 'first run',
      run: boot,
      pass: (r) => r.ok && r.value.origin === 'first-run' && r.value.applied === LATEST_SCHEMA_VERSION,
    },
    { label: 'warm start', run: boot, pass: (r) => r.ok && r.value.applied === 0 },
    {
      label: 'fts secure-delete on SQLCipher',
      run: async () => {
        const row = await deps.driver.first("SELECT v FROM fts_note_config WHERE k = 'secure-delete'");
        return row.ok && row.value?.['v'] === 1 ? boot() : failed('NotFound');
      },
      pass: (r) => r.ok,
    },
    {
      label: 'OTA rollback: a v3 bundle opens the newer DB',
      run: () => bootstrapDb({ ...deps, migrations: MIGRATIONS.slice(0, 3) }),
      pass: (r) => r.ok && r.value.newerThanBuild,
    },
    {
      label: 'too new: min_compatible above the build',
      run: async () => {
        await deps.driver.run("UPDATE meta SET value = '99' WHERE key = 'min_compatible_version'");
        await deps.driver.run('PRAGMA user_version = 100');
        const r = await boot();
        await deps.driver.run("UPDATE meta SET value = '1' WHERE key = 'min_compatible_version'");
        await deps.driver.run(`PRAGMA user_version = ${String(LATEST_SCHEMA_VERSION)}`);
        return r;
      },
      pass: (r) => !r.ok && isSchemaTooNew(r.error),
    },
  ];
}

function keySteps(deps: Deps): readonly Step[] {
  const boot = () => bootstrapDb(deps);
  return [
    {
      label: 'bad key',
      run: async () => {
        await deps.driver.close();
        await deps.vault.destroy('db.dek');
        await deps.vault.getOrCreate('db.dek'); // a valid, different key: what a wrong DEK looks like
        return boot();
      },
      pass: isCode('WrongKeyOrCorrupt'),
    },
    {
      label: 'key missing, DB present (no key created)',
      run: async () => {
        await deps.vault.destroy('db.dek');
        const r = await boot();
        const after = await deps.vault.get('db.dek');
        return after.ok && after.value === null ? r : failed('Constraint');
      },
      pass: isCode('KeyMissing'),
    },
    {
      label: 'start fresh (old file set aside)',
      run: () => startFreshNotebook(deps, { userConfirmed: true, reason: 'KeyMissing' }),
      pass: (r) => r.ok && r.value.origin === 'first-run',
    },
    {
      label: 'reinstall: key survives, DB gone',
      run: async () => {
        await deps.driver.close();
        await fromPromise(
          () => deleteDatabaseAsync(DRILL_DB),
          () => null,
        );
        return boot();
      },
      pass: (r) => r.ok && r.value.origin === 'reinstall',
    },
    {
      label: 'malformed key, DB present',
      run: async () => {
        await deps.driver.close();
        await deps.corruptKey();
        return boot();
      },
      pass: isCode('KeyInvalidated'),
    },
  ];
}

export async function runStorageDrill(input: StorageDrillDeps): Promise<SpikeReport> {
  const deps: Deps = {
    vault: input.vault,
    driver: createExpoSqliteDriver(DRILL_DB),
    files: createDbFiles(input.clock, DRILL_DB),
    corruptKey: input.corruptKey,
  };
  await wipe(deps);
  const lines: string[] = [];
  let pass = true;
  for (const s of [...openSteps(deps), ...keySteps(deps)]) {
    const r = await s.run();
    const good = s.pass(r);
    pass &&= good;
    lines.push(`${good ? 'PASS' : 'FAIL'} ${s.label}: ${describeOutcome(r)}`);
  }
  await wipe(deps);
  return { id: 'S2-drill', pass, lines };
}
