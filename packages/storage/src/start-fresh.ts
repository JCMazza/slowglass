/**
 * "Start a new notebook" (STO-02 secondary action, SPEC-009 SG-STORE-020). Only after the user confirmed it,
 * and only for a missing or invalidated key: a wrong key or a corrupt file (STO-03) is never reset, because
 * the key in hand may still be the right one for a repairable file. Owner: W2.
 *
 * Order matters: the old files are moved aside first (kept, untouched, as the copy promises), and only then
 * is the unusable key removed. If moving fails, nothing has changed.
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
  if (confirmed.reason === 'KeyMissing') {
    // The key store may have recovered since the screen was shown: then just open, never reset.
    const now = await deps.vault.get(DEK);
    if (now.ok && now.value !== null) return bootstrapDb(deps);
  }
  const closed = await deps.driver.close();
  if (!closed.ok) return closed;
  const aside = await deps.files.setAside();
  if (!aside.ok) return aside;
  const gone = await deps.vault.destroy(DEK);
  if (!gone.ok) return gone;
  return bootstrapDb(deps);
}
