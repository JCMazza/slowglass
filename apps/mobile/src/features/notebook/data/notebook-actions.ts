/**
 * Notebook writes (SPEC-035; memory-contracts lifecycle). Each action is one transaction:
 * - Amend (SG-MEM-021): supersede the current version (transaction time), insert a new version in the same
 *   lineage with the person's text, `ink`, `user_locked = 1`, provenance `typed`. Never an in-place edit.
 * - Press (SG-MEM-023): set `pressed` on the current version only.
 * - Strike (SG-MEM-024): every version of the lineage becomes `struck`; one strike tombstone per distinct
 *   canonical fact.
 * - Forget (SG-MEM-025): hard-delete every version (the FTS trigger removes the index rows, secure-delete
 *   on), null the payload of audit rows naming those versions (the hash stays), one forget tombstone per
 *   distinct canonical fact; then a WAL checkpoint (TRUNCATE).
 * Tombstones hold a 32-byte keyed HMAC only (SG-MEM-026). Logs carry codes, never note text.
 * @complexity amend/press O(log N); strike/forget O(v·log N) with v ≤ 10 versions per lineage; space O(v)
 */
import * as z from 'zod';
import {
  err,
  ok,
  parseAt,
  type AsyncResult,
  type Clock,
  type DomainError,
  type SqlDriver,
  type SqlTx,
  type StorageError,
} from '@slowglass/core';
import { canonical, type TombstoneHasher } from '../model/tombstone-key';

export const NOTE_MAX = 200;

export type NoteActionError = StorageError | DomainError<'NoteNotFound'>;

const notFound: DomainError<'NoteNotFound'> = { kind: 'domain', code: 'NoteNotFound' };
const constraint = (cause: unknown): StorageError => ({ kind: 'storage', code: 'Constraint', cause });

/** Why an amended text can't be saved, or null when it can (SG-MEM-022). O(len). */
export function amendProblem(text: string): 'empty' | 'long' | null {
  const t = text.trim();
  if (t.length === 0) return 'empty';
  if (t.length > NOTE_MAX) return 'long';
  return null;
}

const Current = z.object({
  id: z.number(),
  lineage_uid: z.string(),
  text: z.string(),
});

/** The current version of `uid`, or null when it is gone (the caller maps null to NoteNotFound). */
async function currentByUid(
  tx: SqlTx,
  uid: string,
): AsyncResult<z.infer<typeof Current> | null, StorageError> {
  const row = await tx.first(
    `SELECT id, lineage_uid, text FROM field_note
     WHERE uid = ? AND status = 'active' AND superseded_at IS NULL`,
    [uid],
  );
  if (!row.ok) return row;
  if (row.value === null) return ok(null);
  const r = parseAt(Current, row.value, 'db');
  return r.ok ? ok(r.value) : err(constraint(r.error));
}

export interface AmendDeps {
  readonly sql: SqlDriver;
  readonly clock: Clock;
  readonly newUid: () => string;
}

/** Amend: a new ink, user-locked version in the same lineage. Returns the new version's uid. */
export async function amendNote(
  d: AmendDeps,
  uid: string,
  text: string,
): AsyncResult<string, NoteActionError> {
  const body = text.trim();
  if (amendProblem(body) !== null) return err(constraint('amend text out of bounds'));
  // The transaction's error type is StorageError (the port); "gone" travels as ok(null) and maps after.
  const done = await d.sql.transaction<string | null>(async (tx) => {
    const cur = await currentByUid(tx, uid);
    if (!cur.ok) return cur;
    if (cur.value === null) return ok(null);
    if (cur.value.text === body) return ok(uid);
    const now = d.clock.now();
    const closed = await tx.run(
      'UPDATE field_note SET superseded_at = ?, rev = rev + 1, updated_at = ? WHERE id = ?',
      [now, now, cur.value.id],
    );
    if (!closed.ok) return closed;
    const next = d.newUid();
    const added = await tx.run(
      `INSERT INTO field_note (uid, lineage_uid, subject_entity_id, predicate, cardinality, object_text,
         object_entity_id, text, kind, sensitivity, ink, pressed, user_locked, provenance, source_kind,
         source_ref, confidence, importance, valid_from, valid_to, recorded_at, status, updated_at)
       SELECT ?, lineage_uid, subject_entity_id, predicate, cardinality, NULL, NULL, ?, kind, sensitivity,
         'ink', pressed, 1, 'typed', 'user', NULL, 1.0, importance, valid_from, valid_to, ?, 'active', ?
       FROM field_note WHERE id = ?`,
      [next, body, now, now, cur.value.id],
    );
    if (!added.ok) return added;
    const linked = await tx.run('UPDATE field_note SET superseded_by = ? WHERE id = ?', [
      added.value.lastInsertRowId,
      cur.value.id,
    ]);
    return linked.ok ? ok(next) : linked;
  });
  if (!done.ok) return done;
  return done.value === null ? err(notFound) : ok(done.value);
}

/** Press or unpress the current version. */
export async function setPressed(
  d: { readonly sql: SqlDriver; readonly clock: Clock },
  uid: string,
  pressed: boolean,
): AsyncResult<undefined, NoteActionError> {
  const r = await d.sql.run(
    `UPDATE field_note SET pressed = ?, rev = rev + 1, updated_at = ?
     WHERE uid = ? AND status = 'active' AND superseded_at IS NULL`,
    [pressed ? 1 : 0, d.clock.now(), uid],
  );
  if (!r.ok) return r;
  return r.value.changes === 1 ? ok(undefined) : err(notFound);
}

const Version = z.object({
  uid: z.string(),
  subject: z.string(),
  predicate: z.string(),
  object_text: z.string().nullable(),
  text: z.string(),
});

interface Lineage {
  readonly lineage: string;
  readonly uids: readonly string[];
  readonly keys: readonly Uint8Array[];
}

/** Every version of `uid`'s lineage and one tombstone key per distinct canonical fact. O(v). */
async function lineageOf(
  sql: SqlDriver,
  hash: TombstoneHasher,
  uid: string,
): AsyncResult<Lineage, NoteActionError> {
  const head = await sql.first('SELECT lineage_uid FROM field_note WHERE uid = ?', [uid]);
  if (!head.ok) return head;
  const lineage = head.value?.['lineage_uid'];
  if (typeof lineage !== 'string') return err(notFound);
  const rows = await sql.all(
    `SELECT f.uid, e.uid AS subject, f.predicate, f.object_text, f.text
     FROM field_note f JOIN entity e ON e.id = f.subject_entity_id WHERE f.lineage_uid = ?`,
    [lineage],
  );
  if (!rows.ok) return rows;
  const uids: string[] = [];
  const facts = new Set<string>();
  for (const raw of rows.value) {
    const v = parseAt(Version, raw, 'db');
    if (!v.ok) return err(constraint(v.error));
    uids.push(v.value.uid);
    facts.add(
      canonical({
        subject: v.value.subject,
        predicate: v.value.predicate,
        object: v.value.object_text ?? v.value.text,
      }),
    );
  }
  const keys: Uint8Array[] = [];
  for (const f of facts) {
    const k = await hash(f);
    if (!k.ok) return k;
    keys.push(k.value);
  }
  return ok({ lineage, uids, keys });
}

interface TombstoneWrite {
  readonly keys: readonly Uint8Array[];
  readonly reason: 'strike' | 'forget';
  readonly now: number;
}

async function writeTombstones(tx: SqlTx, w: TombstoneWrite): AsyncResult<undefined, StorageError> {
  for (const key of w.keys) {
    // A later Forget upgrades a strike tombstone; a strike never downgrades a forget.
    const r = await tx.run(
      `INSERT INTO tombstone (created_at, scope, key_hmac, reason) VALUES (?, 'note', ?, ?)
       ON CONFLICT(key_hmac, scope) DO UPDATE SET reason = 'forget' WHERE excluded.reason = 'forget'`,
      [w.now, key, w.reason],
    );
    if (!r.ok) return r;
  }
  return ok(undefined);
}

export interface TombstoneDeps {
  readonly sql: SqlDriver;
  readonly clock: Clock;
  readonly hash: TombstoneHasher;
}

/** Strike: every version struck, plus tombstones. Returns how many versions were struck. */
export async function strikeNote(d: TombstoneDeps, uid: string): AsyncResult<number, NoteActionError> {
  const lin = await lineageOf(d.sql, d.hash, uid);
  if (!lin.ok) return lin;
  const now = d.clock.now();
  return d.sql.transaction<number>(async (tx) => {
    const r = await tx.run(
      `UPDATE field_note SET status = 'struck', pressed = 0, rev = rev + 1, updated_at = ?
       WHERE lineage_uid = ?`,
      [now, lin.value.lineage],
    );
    if (!r.ok) return r;
    const t = await writeTombstones(tx, { keys: lin.value.keys, reason: 'strike', now });
    return t.ok ? ok(r.value.changes) : t;
  });
}

/** Forget: every version deleted everywhere it lives, plus tombstones. Returns how many versions went. */
export async function forgetNote(d: TombstoneDeps, uid: string): AsyncResult<number, NoteActionError> {
  const lin = await lineageOf(d.sql, d.hash, uid);
  if (!lin.ok) return lin;
  const now = d.clock.now();
  const marks = lin.value.uids.map(() => '?').join(', ');
  const done = await d.sql.transaction<number>(async (tx) => {
    const audit = await tx.run(
      `UPDATE audit_log SET payload_json = NULL WHERE entity_type = 'field_note' AND entity_uid IN (${marks})`,
      lin.value.uids,
    );
    if (!audit.ok) return audit;
    // superseded_by is ON DELETE SET NULL, so versions can go in any order; the FTS trigger runs per row.
    const del = await tx.run('DELETE FROM field_note WHERE lineage_uid = ?', [lin.value.lineage]);
    if (!del.ok) return del;
    const t = await writeTombstones(tx, { keys: lin.value.keys, reason: 'forget', now });
    return t.ok ? ok(del.value.changes) : t;
  });
  if (!done.ok) return done;
  // Fold the WAL into the main file so deleted pages don't linger in it. A failed checkpoint is not a
  // failed Forget (the rows are gone and secure_delete zeroed them); the next checkpoint folds it in.
  await d.sql.all('PRAGMA wal_checkpoint(TRUNCATE)');
  return done;
}

/**
 * Whether a fact is tombstoned (SG-MEM-027): the Learn path calls this before any insert. O(1) index lookup.
 * The write gate (H22) will keep an in-memory Set of keys instead; this is the SQL form of the same check.
 */
export async function isTombstoned(
  sql: SqlDriver,
  hash: TombstoneHasher,
  spo: Parameters<typeof canonical>[0],
): AsyncResult<boolean, StorageError> {
  const k = await hash(canonical(spo));
  if (!k.ok) return k;
  const row = await sql.first("SELECT 1 AS hit FROM tombstone WHERE key_hmac = ? AND scope = 'note'", [
    k.value,
  ]);
  return row.ok ? ok(row.value !== null) : row;
}
