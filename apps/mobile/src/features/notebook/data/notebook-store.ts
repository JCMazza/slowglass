/**
 * Notebook read model (SPEC-030 SG-MEM-001/002). Current Field Notes only (active, not superseded), newest
 * first, one page of at most 200, with what the reader needs to see where each came from. Read only: no
 * write statement exists in this file. Rows are zod-parsed (boundary `db`).
 * @complexity time O(N_current log N_current) for the sort over current rows, space O(200)
 */
import * as z from 'zod';
import { err, ok, parseAt, type AsyncResult, type SqlDriver, type StorageError } from '@slowglass/core';

export const NOTES_PAGE = 200;

const NoteRow = z.object({
  uid: z.string(),
  text: z.string(),
  ink: z.enum(['pencil', 'ink']),
  provenance: z.enum(['typed', 'pasted', 'ocr', 'tool']),
  recorded_at: z.number(),
});
export type NoteView = z.infer<typeof NoteRow>;

export async function listCurrentNotes(sql: SqlDriver): AsyncResult<readonly NoteView[], StorageError> {
  const rows = await sql.all(
    `SELECT uid, text, ink, provenance, recorded_at FROM field_note
     WHERE status = 'active' AND superseded_at IS NULL
     ORDER BY recorded_at DESC, id DESC LIMIT ?`,
    [NOTES_PAGE],
  );
  if (!rows.ok) return rows;
  const out: NoteView[] = [];
  for (const raw of rows.value) {
    const r = parseAt(NoteRow, raw, 'db');
    if (!r.ok) return err({ kind: 'storage', code: 'Constraint', cause: r.error });
    out.push(r.value);
  }
  return ok(out);
}
