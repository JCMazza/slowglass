/**
 * The two pure decisions of the bootstrap (SPEC-009 §6): what to do with the DEK given whether the DB file
 * exists, and what to do with the schema given `user_version` and `min_compatible_version`. Pure so that the
 * decision tables are property-tested exhaustively. Owner: W2.
 */
import { assertNever, type StorageError } from '@slowglass/core';
import { keyMissingForExistingDb } from './errors';

/** What `vault.get('db.dek')` said, reduced to what the decision needs. */
export type KeyRead =
  | { readonly kind: 'present' }
  | { readonly kind: 'absent' }
  | { readonly kind: 'malformed' }
  | { readonly kind: 'failed'; readonly error: StorageError };

/** `unknown` when no DbFiles probe is wired (legacy composition): the bootstrap then verifies by opening. */
export type DbPresence = 'exists' | 'absent' | 'unknown';

export type KeyPlan =
  | { readonly kind: 'open-existing' }
  | { readonly kind: 'create-first-run' }
  /** iOS Keychain items survive uninstall: a DEK with no DB is a reinstall. Replace the key (SG-STORE-013). */
  | { readonly kind: 'replace-reinstall' }
  /** No probe: create a key, open, and if the file turns out to be someone else's, undo the key (SG-STORE-019). */
  | { readonly kind: 'create-then-verify' }
  | { readonly kind: 'refuse'; readonly error: StorageError };

/**
 * | key \ DB file | exists                       | absent             | unknown            |
 * |---------------|------------------------------|--------------------|--------------------|
 * | present       | open                         | replace (reinstall)| open               |
 * | absent        | refuse KeyMissing            | create (first run) | create, verify     |
 * | malformed     | refuse KeyInvalidated        | replace            | refuse KeyInvalidated |
 * | failed        | refuse with the vault error (never KeyMissing, never create)            |
 * @complexity time O(1) space O(1)
 */
export function planKey(read: KeyRead, db: DbPresence): KeyPlan {
  switch (read.kind) {
    case 'failed':
      return { kind: 'refuse', error: read.error };
    case 'present':
      return db === 'absent' ? { kind: 'replace-reinstall' } : { kind: 'open-existing' };
    case 'absent':
      if (db === 'exists') return { kind: 'refuse', error: keyMissingForExistingDb() };
      return db === 'absent' ? { kind: 'create-first-run' } : { kind: 'create-then-verify' };
    case 'malformed':
      return db === 'absent'
        ? { kind: 'replace-reinstall' }
        : { kind: 'refuse', error: { kind: 'storage', code: 'KeyInvalidated' } };
    default:
      return assertNever(read);
  }
}

export type SchemaPlan =
  | { readonly kind: 'migrate'; readonly from: number }
  | { readonly kind: 'current' }
  /** Written by a newer build whose changes this build tolerates (an OTA rolled back): open, migrate nothing. */
  | { readonly kind: 'newer-compatible' }
  | { readonly kind: 'too-new' };

/**
 * @param minCompatible `meta.min_compatible_version`, or null when absent or unreadable (treated as too new).
 * @complexity time O(1) space O(1)
 */
export function planSchema(userVersion: number, minCompatible: number | null, latest: number): SchemaPlan {
  if (userVersion < latest) return { kind: 'migrate', from: userVersion };
  if (userVersion === latest) return { kind: 'current' };
  return minCompatible !== null && minCompatible <= latest
    ? { kind: 'newer-compatible' }
    : { kind: 'too-new' };
}
