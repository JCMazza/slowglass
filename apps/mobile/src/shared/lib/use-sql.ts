/**
 * The opened encrypted DB for feature repositories (SPEC-030 §6.1). Waits for the memoized `openDb()`, then
 * hands out `deps.sql`. Without `sql` wired by the composition root the result is `failed` with `NotFound`,
 * so screens show the notebook-closed state instead of silently keeping letters in memory.
 */
import type { SqlDriver, StorageCode } from '@slowglass/core';
import { useDeps } from './deps';
import { useDbStatus } from './use-db-status';

export type SqlState =
  | { readonly status: 'opening' }
  | { readonly status: 'ready'; readonly sql: SqlDriver }
  | { readonly status: 'failed'; readonly code: StorageCode };

export function useSql(): SqlState {
  const { sql } = useDeps();
  const db = useDbStatus();
  if (db.status !== 'ready') return db;
  return sql === undefined ? { status: 'failed', code: 'NotFound' } : { status: 'ready', sql };
}
