/**
 * BackupTarget port (06 §6.5): user-owned E2E backup of `.sgk` snapshots. Targets only ever see ciphertext.
 * Default targets: Keepsake file (share sheet) and opt-in Android Auto Backup (`files/backup/`).
 */
import type { AsyncResult } from '../result';
import type { ConsentError, PlatformError, StorageError } from '../errors/taxonomy';

export type BackupTargetId = 'keepsake-file' | 'android-auto-backup' | 'icloud-drive';

export interface BackupTarget {
  readonly id: BackupTargetId;
  /** Writes ciphertext only; `backup.os` consent is checked by the caller. */
  write(snapshot: Uint8Array): AsyncResult<undefined, StorageError | PlatformError | ConsentError>;
  read(): AsyncResult<Uint8Array | null, StorageError | PlatformError>;
  /** On withdrawal or Erase: delete the file and leave the folder empty. */
  clear(): AsyncResult<undefined, StorageError | PlatformError>;
}
