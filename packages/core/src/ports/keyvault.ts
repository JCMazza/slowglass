/**
 * KeyVault port (06 §6.2): Keychain / Keystore via expo-secure-store (W2). Keys never leave the device
 * except the backup key BK through KeyEscrow, and never appear in logs.
 */
import type { AsyncResult } from '../result';
import type { StorageError } from '../errors/taxonomy';

export type KeyName = 'db.dek' | 'backup.bk' | 'relay.install-key';

export interface KeyVault {
  /** Returns the existing key or creates a random 32-byte key. DeviceLocked when unavailable while locked. */
  getOrCreate(name: KeyName): AsyncResult<Uint8Array, StorageError>;
  get(name: KeyName): AsyncResult<Uint8Array | null, StorageError>;
  /** Erase everything destroys keys first (crypto-shredding). */
  destroy(name: KeyName): AsyncResult<undefined, StorageError>;
}
