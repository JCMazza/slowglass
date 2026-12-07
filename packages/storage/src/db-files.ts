/**
 * DbFiles: what the bootstrap needs to know about the database files on disk (SPEC-009 SG-STORE-013/014/018).
 * Device adapter: apps/mobile/src/platform/sqlite/db-files.ts. Owner: W2.
 *
 * Defined here rather than in packages/core/src/ports (frozen) until O adopts it; the W2-S1 PR proposes the
 * move. It deliberately has no delete: storage never deletes a database file. Erase (SPEC-015) crypto-shreds
 * the key first and removes files through its own path.
 */
import type { AsyncResult, StorageError } from '@slowglass/core';

export interface DbFiles {
  /** Whether the main database file exists (the -wal/-shm companions alone do not count). */
  exists(): AsyncResult<boolean, StorageError>;
  /**
   * Moves the database and any -wal/-shm companions aside under a new, timestamped name, untouched. A no-op
   * when nothing is there. Returns how many files were moved.
   */
  setAside(): AsyncResult<number, StorageError>;
}
