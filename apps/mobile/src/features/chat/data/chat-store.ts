/**
 * The Pane's repository over the encrypted DB (SPEC-025 §6.1 tables from SPEC-009 v3; SPEC-030 §6.3).
 * - Send is a commit (SG-NET-001): the letter, its outbox row and the draft clear in ONE transaction, before
 *   any network request. A failed commit changes nothing and the composer keeps the text (SG-NET-002).
 * - The outbox payload holds message ids, never text (H12).
 * - A reply lands with its outbox rows deleted in one transaction (SG-CHAT-003).
 * - Cold start puts every in-flight turn back to `queued` (SG-NET-005; no checkpoints yet).
 * Rows are zod-parsed on read (boundary `db`). Turn-state writes live in chat-turns.ts.
 */
import * as z from 'zod';
import { TURN_STATE_NAMES, type TurnState } from '@slowglass/contracts';
import {
  err,
  ok,
  parseAt,
  parseJsonAt,
  type AsyncResult,
  type SqlTx,
  type StorageError,
} from '@slowglass/core';
import {
  bad,
  CONVERSATION,
  LANE,
  RETENTION_MS,
  sessionId,
  type ChatStoreDeps,
  type PendingRow,
  type Priority,
} from './chat-db';
import { completeTurn, recover, requeueFailed, setTurnState, type Reply } from './chat-turns';

export interface Letter {
  readonly uid: string;
  readonly role: 'user' | 'assistant';
  readonly body: string;
  readonly createdAt: number;
  /** For a user letter still in the outbox: its turn state name; null once acknowledged ("Sent"). */
  readonly turn: TurnState['s'] | null;
  readonly priority: Priority | null;
}

const PriorityCol = z.enum(['normal', 'safety']);
const LetterRow = z.object({
  uid: z.string(),
  role: z.enum(['user', 'assistant']),
  body: z.string(),
  created_at: z.number(),
  turn_state: z.enum(TURN_STATE_NAMES).nullable(),
  priority: PriorityCol.nullable(),
});
const PendingDbRow = z.object({ id: z.string(), client_turn_id: z.string(), priority: PriorityCol });
const DraftRow = z.object({ parts_json: z.string() });
const DraftParts = z.array(z.strictObject({ kind: z.enum(['typed', 'pasted']), text: z.string() }));

export interface CommitInput {
  readonly text: string;
  readonly priority: Priority;
}

const typedParts = (text: string): string => JSON.stringify([{ kind: 'typed', text }]);

/** One transaction: user letter + outbox row + draft clear (SG-NET-001). */
async function commitTx(tx: SqlTx, d: ChatStoreDeps, input: CommitInput) {
  const sid = await sessionId(tx, d);
  if (!sid.ok) return sid;
  const now = d.clock.now();
  const uid = d.ids.uuidv7();
  const turnId = d.ids.uuidv7();
  const msg = await tx.run(
    `INSERT INTO message (uid, session_id, role, body, parts_json, client_msg_id, client_turn_id,
       created_at, expires_at, updated_at)
     VALUES (?, ?, 'user', ?, ?, ?, ?, ?, ?, ?)`,
    [uid, sid.value, input.text, typedParts(input.text), uid, turnId, now, now + RETENTION_MS, now],
  );
  if (!msg.ok) return msg;
  const payload = new TextEncoder().encode(JSON.stringify({ msgUids: [uid] }));
  const box = await tx.run(
    `INSERT INTO outbox (id, lane, kind, payload, state, next_at, conversation_id, client_turn_id,
       turn_state, state_json, priority, created_at)
     VALUES (?, ?, 'turn', ?, 'pending', ?, ?, ?, 'queued', '{"s":"queued"}', ?, ?)`,
    [d.ids.uuidv7(), LANE, payload, now, CONVERSATION, turnId, input.priority, now],
  );
  if (!box.ok) return box;
  const draft = await tx.run('DELETE FROM draft WHERE conversation_id = ?', [CONVERSATION]);
  return draft.ok ? ok({ uid, turnId }) : draft;
}

async function listLetters(d: ChatStoreDeps, limit: number): AsyncResult<readonly Letter[], StorageError> {
  const rows = await d.sql.all(
    `SELECT m.uid, m.role, m.body, m.created_at, o.turn_state, o.priority
     FROM message m JOIN session s ON s.id = m.session_id
     LEFT JOIN outbox o ON m.role = 'user' AND o.client_turn_id = m.client_turn_id
     WHERE s.conversation_id = ? ORDER BY m.created_at DESC, m.id DESC LIMIT ?`,
    [CONVERSATION, limit],
  );
  if (!rows.ok) return rows;
  const out: Letter[] = [];
  for (const raw of rows.value) {
    const r = parseAt(LetterRow, raw, 'db');
    if (!r.ok) return err(bad(r.error));
    const v = r.value;
    out.push({
      uid: v.uid,
      role: v.role,
      body: v.body,
      createdAt: v.created_at,
      turn: v.turn_state,
      priority: v.priority,
    });
  }
  return ok(out.reverse());
}

async function pending(d: ChatStoreDeps): AsyncResult<readonly PendingRow[], StorageError> {
  const rows = await d.sql.all(
    `SELECT id, client_turn_id, priority FROM outbox WHERE lane = ? AND state = 'pending' AND turn_state <> 'failed'
     ORDER BY CASE priority WHEN 'safety' THEN 0 ELSE 1 END, seq`,
    [LANE],
  );
  if (!rows.ok) return rows;
  const out: PendingRow[] = [];
  for (const raw of rows.value) {
    const r = parseAt(PendingDbRow, raw, 'db');
    if (!r.ok) return err(bad(r.error));
    out.push({ id: r.value.id, turnId: r.value.client_turn_id, priority: r.value.priority });
  }
  return ok(out);
}

async function loadDraft(d: ChatStoreDeps): AsyncResult<string | null, StorageError> {
  const row = await d.sql.first('SELECT parts_json FROM draft WHERE conversation_id = ?', [CONVERSATION]);
  if (!row.ok) return row;
  if (row.value === null) return ok(null);
  const parsed = parseAt(DraftRow, row.value, 'db');
  if (!parsed.ok) return err(bad(parsed.error));
  // Pasted-text chips are joined in order until the chip UI lands.
  const parts = parseJsonAt(DraftParts, parsed.value.parts_json, 'db');
  return parts.ok ? ok(parts.value.map((p) => p.text).join('')) : err(bad(parts.error));
}

async function saveDraft(d: ChatStoreDeps, text: string): AsyncResult<undefined, StorageError> {
  const r = await d.sql.run(
    `INSERT INTO draft (conversation_id, parts_json, updated_at, rev) VALUES (?, ?, ?, 1)
     ON CONFLICT(conversation_id) DO UPDATE SET parts_json = excluded.parts_json,
       updated_at = excluded.updated_at, rev = rev + 1`,
    [CONVERSATION, typedParts(text), d.clock.now()],
  );
  return r.ok ? ok(undefined) : r;
}

export function createChatStore(d: ChatStoreDeps) {
  return {
    commitLetter: (input: CommitInput) => d.sql.transaction((tx) => commitTx(tx, d, input)),
    /** The latest `limit` letters, oldest first. @complexity O(log N + limit) via message_page */
    listLetters: (limit = 50) => listLetters(d, limit),
    /** Unsent chat turns: safety letters first, then in written order (SG-NET-011, SG-CHAT-004). */
    pending: () => pending(d),
    setTurnState: (rows: readonly PendingRow[], state: TurnState) => setTurnState(d, rows, state),
    completeTurn: (rows: readonly PendingRow[], reply: Reply) => completeTurn(d, rows, reply),
    recover: () => recover(d),
    requeueFailed: () => requeueFailed(d),
    loadDraft: () => loadDraft(d),
    saveDraft: (text: string) => saveDraft(d, text),
  };
}
export type ChatStore = ReturnType<typeof createChatStore>;
export type { ChatStoreDeps, PendingRow } from './chat-db';
export type { Reply } from './chat-turns';
