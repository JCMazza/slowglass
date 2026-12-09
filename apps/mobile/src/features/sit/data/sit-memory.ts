/**
 * Where a sit and its task text live while the app runs (SPEC-033 SG-RITUAL-202, SG-RITUAL-209).
 * - The sit itself is memory only: leaving the screen and coming back resumes it; killing the app ends it.
 * - The task text is a DraftStore (synchronous by design, SG-ERR-021): a memory cache that writes through to
 *   the encrypted `draft` row `sit` when the DB is open, and is filled from that row before the field mounts.
 *   A failed write leaves the text in memory and in the field; nothing is lost for this run.
 */
import * as z from 'zod';
import {
  ok,
  parseAt,
  parseJsonAt,
  type AsyncResult,
  type SqlDriver,
  type StorageError,
} from '@slowglass/core';
import type { DraftStore } from '../../../shared/ui/index';
import type { Sitting } from '../model/sitting';

export const SIT_DRAFT_KEY = 'sit';

let current: Sitting | null = null;
const drafts = new Map<string, string>();

export const sitMemory = {
  get: (): Sitting | null => current,
  set: (s: Sitting | null): void => {
    current = s;
  },
};

const DraftRow = z.object({ parts_json: z.string() });
const DraftParts = z.array(z.object({ text: z.string() }));

/** Reads the saved task text into the cache, unless this run already has some. O(1) rows. */
export async function loadSitDraft(sql: SqlDriver): AsyncResult<undefined, StorageError> {
  if (drafts.has(SIT_DRAFT_KEY)) return ok(undefined);
  const row = await sql.first('SELECT parts_json FROM draft WHERE conversation_id = ?', [SIT_DRAFT_KEY]);
  if (!row.ok) return row;
  if (row.value === null) return ok(undefined);
  const parsed = parseAt(DraftRow, row.value, 'db');
  if (!parsed.ok) return ok(undefined);
  const parts = parseJsonAt(DraftParts, parsed.value.parts_json, 'db');
  if (parts.ok && !drafts.has(SIT_DRAFT_KEY))
    drafts.set(SIT_DRAFT_KEY, parts.value.map((p) => p.text).join(''));
  return ok(undefined);
}

interface SitDraftDeps {
  readonly now: () => number;
  /** A failed write (the text stays in memory and in the field); log it by kind and code only. */
  readonly onError: (e: StorageError) => void;
}

export function sitDraftStore(sql: SqlDriver | null, deps: SitDraftDeps): DraftStore {
  return {
    load: (key) => drafts.get(key) ?? null,
    save: (key, text) => {
      drafts.set(key, text);
      if (sql === null) return;
      void sql
        .run(
          `INSERT INTO draft (conversation_id, parts_json, updated_at, rev) VALUES (?, ?, ?, 1)
         ON CONFLICT(conversation_id) DO UPDATE SET parts_json = excluded.parts_json,
           updated_at = excluded.updated_at, rev = rev + 1`,
          [key, JSON.stringify([{ kind: 'typed', text }]), deps.now()],
        )
        .then((r) => {
          if (!r.ok) deps.onError(r.error);
        });
    },
  };
}

/** The task text as it stands (for the sitting line). */
export function sitTask(): string {
  return (drafts.get(SIT_DRAFT_KEY) ?? '').trim();
}

/** Test seam: forget everything this module holds. */
export function resetSitMemory(): void {
  current = null;
  drafts.clear();
}
