/** Shared pieces of the Pane repository: constants, row types and the session lookup (SPEC-030 §6.3). */
import * as z from 'zod';
import {
  err,
  ok,
  parseAt,
  type AsyncResult,
  type Clock,
  type SqlDriver,
  type SqlTx,
  type StorageError,
} from '@slowglass/core';

export const CONVERSATION = 'pane';
export const LANE = 'chat';
export const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

export type Priority = 'normal' | 'safety';
export interface PendingRow {
  readonly id: string;
  readonly turnId: string;
  readonly priority: Priority;
}

export interface ChatStoreDeps {
  readonly sql: SqlDriver;
  readonly clock: Clock;
  readonly ids: { uuidv7(): string };
  readonly tz?: string;
}

export const bad = (cause: unknown): StorageError => ({ kind: 'storage', code: 'Constraint', cause });

const SessionRow = z.object({ id: z.number() });

/** The open session of the Pane conversation, created on first use. */
export async function sessionId(tx: SqlTx, d: ChatStoreDeps): AsyncResult<number, StorageError> {
  const found = await tx.first(
    'SELECT id FROM session WHERE conversation_id = ? AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1',
    [CONVERSATION],
  );
  if (!found.ok) return found;
  if (found.value !== null) {
    const row = parseAt(SessionRow, found.value, 'db');
    return row.ok ? ok(row.value.id) : err(bad(row.error));
  }
  const now = d.clock.now();
  const ins = await tx.run(
    'INSERT INTO session (uid, conversation_id, started_at, tz, updated_at) VALUES (?, ?, ?, ?, ?)',
    [d.ids.uuidv7(), CONVERSATION, now, d.tz ?? 'UTC', now],
  );
  return ins.ok ? ok(ins.value.lastInsertRowId) : ins;
}
