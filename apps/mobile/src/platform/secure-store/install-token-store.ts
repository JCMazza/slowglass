/**
 * The install token's home on the device: one JSON record in the OS secure store (SPEC-006 SG-LIMIT-034,
 * SG-LIMIT-043). Owner: W2 (wired by O).
 * - Slot `sg.v1.install-token`, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: a background task can read it while
 *   the phone is locked, and it never syncs to iCloud Keychain or rides along in a device backup. A restored
 *   or reinstalled phone simply registers again; nobody is asked anything.
 * - What is stored is a random install id and a relay-signed token: no personal data, never logged.
 * - A value that cannot be read as the record (older format, damaged) is "no token", not an error: the
 *   caller registers again. A secure-store failure is a typed `StorageError`.
 *
 * `platform/attest` owns the record's schema and the `InstallTokenStore` port; one platform folder may not
 * import another, so the composition root passes the schema in and the result fits the port structurally.
 * @complexity time O(record) space O(record); one secure-store call per operation
 */
import * as SecureStore from 'expo-secure-store';
import type * as z from 'zod';
import { fromPromise, ok, parseJsonAt, type AsyncResult, type StorageError } from '@slowglass/core';
import { mapSecureStoreError } from './secure-store-key-vault';

export const INSTALL_TOKEN_SLOT = 'sg.v1.install-token';

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  requireAuthentication: false,
};

export interface SecureInstallTokenStore<T> {
  /** The stored record, or null when there is none or it cannot be read as one. */
  load(): AsyncResult<T | null, StorageError>;
  save(record: T): AsyncResult<void, StorageError>;
  clear(): AsyncResult<void, StorageError>;
}

export function createSecureInstallTokenStore<S extends z.ZodType>(
  schema: S,
): SecureInstallTokenStore<z.infer<S>> {
  return {
    async load() {
      const read = await fromPromise(
        () => SecureStore.getItemAsync(INSTALL_TOKEN_SLOT, OPTIONS),
        mapSecureStoreError,
      );
      if (!read.ok) return read;
      if (read.value === null) return ok(null);
      const parsed = parseJsonAt(schema, read.value, 'secure-store');
      return ok(parsed.ok ? parsed.value : null);
    },
    async save(record) {
      const saved = await fromPromise(
        () => SecureStore.setItemAsync(INSTALL_TOKEN_SLOT, JSON.stringify(record), OPTIONS),
        mapSecureStoreError,
      );
      return saved.ok ? ok(undefined) : saved;
    },
    async clear() {
      const gone = await fromPromise(
        () => SecureStore.deleteItemAsync(INSTALL_TOKEN_SLOT, OPTIONS),
        mapSecureStoreError,
      );
      return gone.ok ? ok(undefined) : gone;
    },
  };
}
