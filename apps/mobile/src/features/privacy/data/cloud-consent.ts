/**
 * The device-side cloud consent gate, read side (SPEC-014 SG-CNS-001; SPEC-030 SG-CHAT-007). Answers one
 * question from the `consent_event` ledger: is there a current `granted` decision for sending letters to at
 * least one recipient of the chat route? "Current" means the latest `ai.cloud` event for that recipient is
 * `granted` AND was given against the notice shown today (SPEC-014 D3: a changed notice makes it stale).
 * Declined, withdrawn, stale and never-asked all answer false. Interim, like the onboarding consent writer:
 * packages/privacy (W6) owns the ledger and `ConsentLedger.require`, which replaces this at the composition
 * root. Rows are zod-parsed (boundary `db`).
 * @complexity time O(r · log N) via the `consent_latest` index, r = recipients (≤ 4); space O(1)
 */
import * as z from 'zod';
import { err, ok, parseAt, type AsyncResult, type SqlDriver, type StorageError } from '@slowglass/core';

export interface CloudNotice {
  readonly recipientId: string;
  /** The notice version a consent must have been given against to still count. */
  readonly noticeVersion: string;
}

const LatestRow = z.object({
  decision: z.enum(['granted', 'declined', 'withdrawn']),
  notice_version: z.string(),
});

export async function cloudConsentGranted(
  sql: SqlDriver,
  notices: readonly CloudNotice[],
): AsyncResult<boolean, StorageError> {
  for (const n of notices) {
    const row = await sql.first(
      `SELECT decision, notice_version FROM consent_event
       WHERE purpose = 'ai.cloud' AND recipient_id = ? ORDER BY at DESC, id DESC LIMIT 1`,
      [n.recipientId],
    );
    if (!row.ok) return row;
    if (row.value === null) continue;
    const latest = parseAt(LatestRow, row.value, 'db');
    if (!latest.ok) return err({ kind: 'storage', code: 'Constraint', cause: latest.error });
    if (latest.value.decision === 'granted' && latest.value.notice_version === n.noticeVersion)
      return ok(true);
  }
  return ok(false);
}
