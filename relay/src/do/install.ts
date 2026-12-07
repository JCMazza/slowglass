/**
 * InstallDO: SQLite-backed Durable Object, one row per install (owner W5).
 * Named by the install id from the VERIFIED install token (SG-LIMIT-019; relay/src/admission/admit.ts),
 * never by a client-chosen value, so installs are isolated from each other (SPEC-006/P9).
 * W5-S1a stub: `admit()` always admits, is idempotent on (turnId, step) via an 8-slot ring (a replay
 * changes nothing and writes nothing), bumps the per-install receipt seq, records crisis evidence (72 h),
 * and writes exactly ONE row (06 §5.3 step 3, §5.7; SPEC-006/P8). Buckets, ink, receipts, session grace,
 * tiers and the 35-day inactivity alarm are W5-S1b and later.
 */
import { DurableObject } from 'cloudflare:workers';
import * as z from 'zod';

const RING_SLOTS = 8;
const CRISIS_TTL_MS = 72 * 3_600_000;

export interface AdmitRequest {
  readonly turnId: string;
  readonly step: number;
  readonly sessionId: string;
  readonly crisisEvidence: boolean;
  readonly nowMs: number;
}

export type AdmitResult =
  | {
      readonly ok: true;
      readonly seq: number;
      readonly tier: 'probation';
      readonly crisisUntil: number;
      readonly rowsWritten: number;
    }
  | { readonly ok: false; readonly code: 'duplicate' };

const Row = z.object({ seq: z.number(), ring: z.string(), crisis_until: z.number() });

const SCHEMA = `CREATE TABLE IF NOT EXISTS install (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  seq INTEGER NOT NULL,
  ring TEXT NOT NULL,
  session_id TEXT NOT NULL,
  crisis_until INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
)`;

const UPSERT = `INSERT INTO install (id, seq, ring, session_id, crisis_until, last_seen)
VALUES (1, ?, ?, ?, ?, ?)
ON CONFLICT (id) DO UPDATE SET seq = excluded.seq, ring = excluded.ring, session_id = excluded.session_id,
  crisis_until = excluded.crisis_until, last_seen = excluded.last_seen`;

export class InstallDO extends DurableObject<unknown> {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(SCHEMA);
  }

  /**
   * The only DO request of a turn. Data structure: one SQLite row; the dedupe ring is K = 8 keys
   * `turnId:step`, newest first, stored as one comma-joined TEXT column.
   * @complexity time O(RING_SLOTS) space O(1)
   */
  admit(req: AdmitRequest): AdmitResult {
    const sql = this.ctx.storage.sql;
    const found = Row.safeParse(
      sql.exec('SELECT seq, ring, crisis_until FROM install WHERE id = 1').toArray()[0],
    );
    const prev = found.success ? found.data : { seq: 0, ring: '', crisis_until: 0 };
    const key = `${req.turnId}:${String(req.step)}`;
    const ring = prev.ring === '' ? [] : prev.ring.split(',');
    if (ring.includes(key)) return { ok: false, code: 'duplicate' };
    const seq = prev.seq + 1;
    const crisisUntil = req.crisisEvidence ? req.nowMs + CRISIS_TTL_MS : prev.crisis_until;
    const nextRing = [key, ...ring].slice(0, RING_SLOTS).join(',');
    const cur = sql.exec(UPSERT, seq, nextRing, req.sessionId, crisisUntil, req.nowMs);
    return { ok: true, seq, tier: 'probation', crisisUntil, rowsWritten: cur.rowsWritten };
  }
}
