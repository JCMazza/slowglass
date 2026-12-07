/**
 * AuditLog port: the local "Who has seen my data" log (06 §4.7). Content-free: it records which recipient
 * received which data categories and when, never the data itself.
 */
import type { EpochMs, RecipientId } from '@slowglass/contracts';
import type { Purpose } from '@slowglass/contracts/privacy';
import type { AsyncResult } from '../result';
import type { StorageError } from '../errors/taxonomy';

export interface AuditEntry {
  readonly at: EpochMs;
  readonly recipientId: RecipientId;
  readonly purposes: readonly Purpose[];
  readonly route: string;
}

export interface AuditLog {
  append(e: AuditEntry): AsyncResult<undefined, StorageError>;
  /** Most recent first; bounded page. */
  page(beforeAt: EpochMs | null, limit: number): AsyncResult<readonly AuditEntry[], StorageError>;
}
