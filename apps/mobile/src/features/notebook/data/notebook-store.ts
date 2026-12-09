/**
 * Notebook read model (SPEC-030 SG-MEM-001/002; SPEC-035 SG-MEM-020/029/032). Current Field Notes (pressed
 * first, then newest first), the crossed-out ones, and the onboarding reading answers. Read only: no write
 * statement exists in this file (writes are in notebook-actions.ts). Rows are zod-parsed (boundary `db`).
 * @complexity time O(N_current log N_current) for the sort over current rows, space O(200) per list
 */
import * as z from 'zod';
import {
  err,
  ok,
  parseAt,
  parseJsonAt,
  type AsyncResult,
  type SqlDriver,
  type StorageError,
} from '@slowglass/core';
import { READING_LINES, READING_ORDER } from '../model/notebook-copy';

export const NOTES_PAGE = 200;

const NoteRow = z.object({
  uid: z.string(),
  text: z.string(),
  ink: z.enum(['pencil', 'ink']),
  provenance: z.enum(['typed', 'pasted', 'ocr', 'tool']),
  recorded_at: z.number(),
  pressed: z.union([z.literal(0), z.literal(1)]).transform((p) => p === 1),
});
export type NoteView = z.infer<typeof NoteRow>;

async function readNotes(sql: SqlDriver, query: string): AsyncResult<readonly NoteView[], StorageError> {
  const rows = await sql.all(query, [NOTES_PAGE]);
  if (!rows.ok) return rows;
  const out: NoteView[] = [];
  for (const raw of rows.value) {
    const r = parseAt(NoteRow, raw, 'db');
    if (!r.ok) return err({ kind: 'storage', code: 'Constraint', cause: r.error });
    out.push(r.value);
  }
  return ok(out);
}

const COLUMNS = 'uid, text, ink, provenance, recorded_at, pressed';

/** Active, not superseded notes: pressed first, then newest first (SG-MEM-001, SG-MEM-020). */
export function listCurrentNotes(sql: SqlDriver): AsyncResult<readonly NoteView[], StorageError> {
  return readNotes(
    sql,
    `SELECT ${COLUMNS} FROM field_note
     WHERE status = 'active' AND superseded_at IS NULL
     ORDER BY pressed DESC, recorded_at DESC, id DESC LIMIT ?`,
  );
}

/** The latest version of each struck lineage, most recently struck first (SG-MEM-032). */
export function listStruckNotes(sql: SqlDriver): AsyncResult<readonly NoteView[], StorageError> {
  return readNotes(
    sql,
    `SELECT ${COLUMNS} FROM field_note
     WHERE status = 'struck' AND superseded_at IS NULL
     ORDER BY updated_at DESC, id DESC LIMIT ?`,
  );
}

const Reading = z.object({ answers: z.record(z.string(), z.string()) });

/**
 * The reading answers as notebook lines, in question order (SG-MEM-029). Reads `setting['reading']`, which
 * the onboarding feature owns (SPEC-031); unknown question or answer ids are dropped. No row → [].
 * @complexity time O(6) space O(6)
 */
export async function loadReadingLines(sql: SqlDriver): AsyncResult<readonly string[], StorageError> {
  const row = await sql.first("SELECT value_json AS v FROM setting WHERE key = 'reading'");
  if (!row.ok) return row;
  if (row.value === null) return ok([]);
  const v = row.value['v'];
  // A malformed row reads as no reading; the onboarding feature owns and rewrites it.
  const r = typeof v === 'string' ? parseJsonAt(Reading, v, 'db') : null;
  if (r === null || !r.ok) return ok([]);
  const lines: string[] = [];
  for (const q of READING_ORDER) {
    const id = r.value.answers[q];
    const line = id === undefined ? undefined : READING_LINES[q]?.[id];
    if (line !== undefined) lines.push(line);
  }
  return ok(lines);
}
