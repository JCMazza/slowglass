/**
 * Where the install token lives on the device (SPEC-006 SG-LIMIT-034). The real store is the OS secure
 * store (Keychain / Keystore, this device only), supplied by the composition root; `expo-secure-store` may
 * only be imported inside platform/secure-store, so this folder defines the port and an in-memory store.
 *
 * What is stored is not personal data: a random install id and a relay-signed token. Neither is ever shown
 * to the person, logged, or sent anywhere but the relay.
 */
import * as z from 'zod';
import { InstallId, InstallTier } from '@slowglass/contracts';
import { ok, type AsyncResult, type StorageError } from '@slowglass/core';

export const StoredInstallToken = z.strictObject({
  v: z.literal(1),
  installId: InstallId,
  token: z.string().min(1).max(4096),
  tier: InstallTier,
  /** Device clock when the token was received. All timing uses the device clock, never the relay's. */
  receivedAt: z.int().nonnegative(),
  /** The lifetime the relay stated for it. */
  ttlMs: z.int().positive(),
});
export type StoredInstallToken = z.infer<typeof StoredInstallToken>;

export interface InstallTokenStore {
  /** The stored token, or null when there is none (or what is stored cannot be read as one). */
  load(): AsyncResult<StoredInstallToken | null, StorageError>;
  save(token: StoredInstallToken): AsyncResult<void, StorageError>;
  clear(): AsyncResult<void, StorageError>;
}

/** An in-memory store: tests, and a process-lifetime fallback. @complexity time O(1) space O(1) */
export function createMemoryInstallTokenStore(initial: StoredInstallToken | null = null): InstallTokenStore {
  const state = { value: initial };
  return {
    load: () => Promise.resolve(ok(state.value)),
    save: (token) => {
      state.value = token;
      return Promise.resolve(ok(undefined));
    },
    clear: () => {
      state.value = null;
      return Promise.resolve(ok(undefined));
    },
  };
}
