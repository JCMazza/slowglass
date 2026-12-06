/**
 * KeyEscrow port (06 §6.2): the backup key BK in iCloud Keychain (synchronizable) or Android Block Store
 * (only if E2E is available). Local Expo module `key-escrow` (W2-S1; go/no-go Dec 12). If the module misses
 * the native freeze, the composition root wires the `none` adapter and restore needs the Spare Key.
 */
import type { AsyncResult } from '../result';
import type { PlatformError, StorageError } from '../errors/taxonomy';

export interface KeyEscrow {
  readonly kind: 'icloud-keychain' | 'block-store' | 'none';
  /** Whether escrow is end-to-end encrypted on this device; false → never store. */
  isE2EAvailable(): AsyncResult<boolean, PlatformError>;
  store(bk: Uint8Array): AsyncResult<undefined, PlatformError | StorageError>;
  retrieve(): AsyncResult<Uint8Array | null, PlatformError | StorageError>;
  destroy(): AsyncResult<undefined, PlatformError | StorageError>;
}
