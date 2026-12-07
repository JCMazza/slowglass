/**
 * SpendDO: SQLite-backed Durable Object (owner W5; 06 §5.4). One instance per UTC day.
 *
 * W5-S1b uses the instance named `reg:<UTC day>` for the registration window (SPEC-006 SG-LIMIT-030): how
 * many installs registered from one network address in the current window, and how many registered today.
 * It decides only whether a new install starts with a full pool (`warm`) or the cold-start balance. It
 * never refuses a registration: a person who reinstalls is never stuck, and a farm gains little per
 * install past the window.
 *
 * Privacy: the key is a truncated HMAC of the address under the relay key and the day
 * (relay/src/core/tokens.ts `addressKey`), never the address. The instance deletes itself the next day.
 * Daily spend totals, tier pools and breaker levels land with W5-S2.
 *
 * Data structure: one row per address key `(window_start, count)` and one row `*` for the day's total.
 */
import { DurableObject } from 'cloudflare:workers';
import * as z from 'zod';
import { DAY_MS, RELAY_LIMITS } from '../../config/limits';

export interface RegistrationRequest {
  /** `addressKey(...)`: 32 hex characters. */
  readonly ipKey: string;
  readonly nowMs: number;
}

export interface RegistrationResult {
  /** Inside the per-address window and the daily cap: the install starts with a full pool. */
  readonly warm: boolean;
}

const SCHEMA = `CREATE TABLE IF NOT EXISTS reg (
  k TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
)`;

const UPSERT = `INSERT INTO reg (k, window_start, count) VALUES (?, ?, ?)
ON CONFLICT (k) DO UPDATE SET window_start = excluded.window_start, count = excluded.count`;

const DAY_KEY = '*';
const Row = z.object({ window_start: z.number(), count: z.number() });
/** Purge an hour after the day ends, so a window that straddles midnight is still read. */
const PURGE_AFTER_MS = DAY_MS + 3_600_000;

export class SpendDO extends DurableObject<unknown> {
  private ready = false;

  private count(key: string, nowMs: number, windowMs: number): number {
    const found = Row.safeParse(
      this.ctx.storage.sql.exec('SELECT window_start, count FROM reg WHERE k = ?', key).toArray()[0],
    );
    if (!found.success) return 0;
    return nowMs - found.data.window_start >= windowMs ? 0 : found.data.count;
  }

  /**
   * Counts one registration and says whether it starts warm.
   * @complexity time O(1) space O(1); two row writes (the address row and the day row)
   */
  async registration(req: RegistrationRequest): Promise<RegistrationResult> {
    const sql = this.ctx.storage.sql;
    const { windowMs, warmPerWindow, warmPerDay } = RELAY_LIMITS.registration;
    if (!this.ready) {
      sql.exec(SCHEMA);
      this.ready = true;
    }
    const today = this.count(DAY_KEY, req.nowMs, Number.POSITIVE_INFINITY);
    const here = this.count(req.ipKey, req.nowMs, windowMs);
    if (today === 0) await this.ctx.storage.setAlarm(req.nowMs + PURGE_AFTER_MS);
    sql.exec(UPSERT, DAY_KEY, 0, today + 1);
    // A lapsed (or first) window starts now; a running one keeps its start and counts on.
    if (here === 0) sql.exec(UPSERT, req.ipKey, req.nowMs, 1);
    else sql.exec('UPDATE reg SET count = count + 1 WHERE k = ?', req.ipKey);
    return { warm: here < warmPerWindow && today < warmPerDay };
  }

  /** The day is over: nothing here is needed again. */
  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
    this.ready = false;
  }
}
