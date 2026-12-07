/**
 * KeyVault over expo-secure-store (06 §6.2). Owner: W2 (seeded by M0).
 * - Keys are 32 random bytes from expo-crypto (CSPRNG), stored hex-encoded.
 * - `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: background tasks can open the DB while locked, and the key
 *   never syncs to iCloud Keychain or rides along in a device backup.
 * - No `requireAuthentication`: biometric-bound keys are invalidated when a fingerprint is added, which
 *   would lose the data for good. Biometrics are an optional app-lock screen instead.
 */
import * as SecureStore from 'expo-secure-store';
import { getRandomBytes } from 'expo-crypto';
import {
  err,
  fromPromise,
  ok,
  type AsyncResult,
  type KeyName,
  type KeyVault,
  type StorageError,
} from '@slowglass/core';
import { UNKNOWN_KEYSTORE_INTERIM } from '@slowglass/storage';
import { fromHex, toHex } from '../../shared/lib/hex';

export const KEY_BYTES = 32;

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  requireAuthentication: false,
};

/**
 * Native errors carry no key material; we keep only the class of failure (SG-STORE-004, SG-STORE-021).
 * A missing key is never an error here: SecureStore answers `null` (on Android it also drops an entry whose
 * Keystore key is gone). So an unrecognised failure is NOT `KeyMissing`, which would offer "Start a new
 * notebook"; it maps to the interim unknown code (retried later, no reset) until O adds `storage/Unknown`.
 */
export function mapSecureStoreError(cause: unknown): StorageError {
  const text = cause instanceof Error ? cause.message : '';
  if (/interaction (is )?not allowed|device is locked|-25308/i.test(text))
    return { kind: 'storage', code: 'DeviceLocked', cause };
  if (/invalidat|KeyPermanentlyInvalidated/i.test(text))
    return { kind: 'storage', code: 'KeyInvalidated', cause };
  return { kind: 'storage', code: UNKNOWN_KEYSTORE_INTERIM, cause };
}

export interface KeyVaultOptions {
  /**
   * Slot prefix in the OS store. Versioned so a future format change can live beside the old one. Only the
   * dev drill passes another prefix, so its throwaway keys never touch the real DEK.
   */
  readonly prefix?: 'sg.v1.' | 'sg.drill.';
}

export function createSecureStoreKeyVault(opts: KeyVaultOptions = {}): KeyVault {
  const prefix = opts.prefix ?? 'sg.v1.';
  const slot = (name: KeyName): string => `${prefix}${name}`;
  const get = async (name: KeyName): AsyncResult<Uint8Array | null, StorageError> => {
    const read = await fromPromise(() => SecureStore.getItemAsync(slot(name), OPTIONS), mapSecureStoreError);
    if (!read.ok) return read;
    if (read.value === null) return ok(null);
    const bytes = fromHex(read.value, KEY_BYTES);
    return bytes === null ? err({ kind: 'storage', code: 'KeyInvalidated' }) : ok(bytes);
  };

  return {
    get,
    async getOrCreate(name) {
      const existing = await get(name);
      if (!existing.ok) return existing;
      if (existing.value !== null) return ok(existing.value);
      const fresh = getRandomBytes(KEY_BYTES);
      const saved = await fromPromise(
        () => SecureStore.setItemAsync(slot(name), toHex(fresh), OPTIONS),
        mapSecureStoreError,
      );
      return saved.ok ? ok(fresh) : saved;
    },
    async destroy(name) {
      const gone = await fromPromise(
        () => SecureStore.deleteItemAsync(slot(name), OPTIONS),
        mapSecureStoreError,
      );
      return gone.ok ? ok(undefined) : gone;
    },
  };
}

/** Dev drill only (SG-STORE-027): a malformed value in the drill vault's DEK slot, never the real one. */
export async function writeMalformedDrillKey(): Promise<void> {
  await fromPromise(
    () => SecureStore.setItemAsync('sg.drill.db.dek', 'not-hex', OPTIONS),
    () => null,
  );
}
