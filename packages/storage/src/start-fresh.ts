/**
 * "Start a new notebook" (STO-02 secondary action, SPEC-009 SG-STORE-020). Only after the user confirmed it,
 * and only for a missing or invalidated key: a wrong key or a corrupt file (STO-03) is never reset, because
 * the key in hand may still be the right one for a repairable file. Owner: W2.
 *
 * Order matters: the vault is re-read first (only a key that is absent or invalidated right now may be
 * replaced), then the old files are moved aside (kept, untouched, as the copy promises), and only then is the
 * unusable key removed. If moving fails, the key is left alone.
 */
import type { AsyncResult, StorageError } from '@slowglass/core';
import { bootstrapDb, DEK, type DbBootstrapDeps, type DbOpened } from './bootstrap';
import type { DbFiles } from './db-files';

export interface StartFreshDeps extends DbBootstrapDeps {
  readonly files: DbFiles;
}

/** The failures for which STO-02 offers "Start a new notebook". */
export type StartFreshReason = 'KeyMissing' | 'KeyInvalidated';

export async function startFreshNotebook(
  deps: StartFreshDeps,
  // The literal `true` makes "the user confirmed" a compile-time requirement of every call site.
  confirmed: { readonly userConfirmed: true; readonly reason: StartFreshReason },
): AsyncResult<DbOpened, StorageError> {
  // Look again before touching anything, whatever the screen said (SG-STORE-020, SG-STORE-021):
  // - a readable key means the notebook can simply be opened: never reset over a usable key;
  // - a key store that fails for any reason other than an invalidated key is not "no key": refuse and
  //   change nothing (setting the file aside here would make the next launch look like a reinstall).
  const now = await deps.vault.get(DEK);
  if (now.ok && now.value !== null) {
    now.value.fill(0);
    return bootstrapDb(deps);
  }
  if (!now.ok && now.error.code !== 'KeyInvalidated') return now;
  // The confirmation covers the situation the screen showed. If it is a different one now (the key went from
  // missing to invalidated or back), reset nothing: bootstrap again so the app shows the current state.
  const current: StartFreshReason = now.ok ? 'KeyMissing' : 'KeyInvalidated';
  if (current !== confirmed.reason) return bootstrapDb(deps);
  const closed = await deps.driver.close();
  if (!closed.ok) return closed;
  const aside = await deps.files.setAside();
  if (!aside.ok) return aside;
  const gone = await deps.vault.destroy(DEK);
  if (!gone.ok) return gone;
  return bootstrapDb(deps);
}
