/**
 * Turn-state writes on the outbox (SPEC-025 §6.2.1 subset; SPEC-030 SG-CHAT-003). Every state is validated
 * with the contracts `TurnState` schema before it is written to `turn_state` + `state_json`.
 */
import { TurnState } from '@slowglass/contracts';
import { err, ok, type AsyncResult, type StorageError } from '@slowglass/core';
import { bad, LANE, RETENTION_MS, sessionId, type ChatStoreDeps, type PendingRow } from './chat-db';

export interface Reply {
  readonly text: string;
  readonly finish: string;
}

export function setTurnState(
  d: ChatStoreDeps,
  rows: readonly PendingRow[],
  state: TurnState,
): AsyncResult<undefined, StorageError> {
  const s = TurnState.safeParse(state);
  if (!s.success) return Promise.resolve(err(bad(s.error)));
  return d.sql.transaction(async (tx): AsyncResult<undefined, StorageError> => {
    for (const row of rows) {
      const r = await tx.run('UPDATE outbox SET turn_state = ?, state_json = ? WHERE id = ?', [
        state.s,
        JSON.stringify(state),
        row.id,
      ]);
      if (!r.ok) return r;
    }
    return ok(undefined);
  });
}

/** Hollis's letter in, the turn's outbox rows out, in one transaction (SG-CHAT-003). */
export function completeTurn(
  d: ChatStoreDeps,
  rows: readonly PendingRow[],
  reply: Reply,
): AsyncResult<undefined, StorageError> {
  return d.sql.transaction(async (tx): AsyncResult<undefined, StorageError> => {
    const sid = await sessionId(tx, d);
    if (!sid.ok) return sid;
    const now = d.clock.now();
    const ins = await tx.run(
      `INSERT INTO message (uid, session_id, role, body, client_turn_id, finish, created_at, expires_at, updated_at)
       VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?, ?)`,
      [
        d.ids.uuidv7(),
        sid.value,
        reply.text,
        rows[0]?.turnId ?? null,
        reply.finish,
        now,
        now + RETENTION_MS,
        now,
      ],
    );
    if (!ins.ok) return ins;
    for (const row of rows) {
      const del = await tx.run('DELETE FROM outbox WHERE id = ?', [row.id]);
      if (!del.ok) return del;
    }
    return ok(undefined);
  });
}

/** "Try again" on a failed turn (CHAT-05): back to queued; the next drain sends it. */
export async function requeueFailed(d: ChatStoreDeps): AsyncResult<number, StorageError> {
  const r = await d.sql.run(
    `UPDATE outbox SET turn_state = 'queued', state_json = '{"s":"queued"}'
     WHERE lane = ? AND turn_state = 'failed'`,
    [LANE],
  );
  return r.ok ? ok(r.value.changes) : r;
}

/** SG-NET-005: in-flight turns come back queued after a kill or crash. */
export async function recover(d: ChatStoreDeps): AsyncResult<number, StorageError> {
  const r = await d.sql.run(
    `UPDATE outbox SET turn_state = 'queued', state_json = '{"s":"queued"}'
     WHERE lane = ? AND turn_state IN ('sending', 'streaming', 'continuing')`,
    [LANE],
  );
  return r.ok ? ok(r.value.changes) : r;
}
