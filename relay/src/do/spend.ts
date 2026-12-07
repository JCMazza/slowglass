/**
 * SpendDO: SQLite-backed Durable Object (owner W5; 06 §5.4). One instance per UTC day.
 *
 * W5-S1b uses the instance named `reg:<UTC day>` for the registration window (SPEC-006 SG-LIMIT-030): how
 * many installs registered from one network block in the current window, and how many started warm today.
 * It decides only whether a new install starts with a full pool (`warm`) or the cold-start balance. It
 * never refuses a registration: a person who reinstalls is never stuck, and a farm gains little per
 * install past the window. Only warm starts count toward the day's cap, so a caller who is already past
 * its own window cannot use up the warm starts of everyone else.
 *
 * Privacy: the key is a truncated HMAC of the address under the relay key and the day
 * (relay/src/core/tokens.ts `addressKey`), never the address. The instance deletes itself the next day.
 * Daily spend totals, tier pools and breaker levels land with W5-S2.
 *
 * Data structure: one row per address key `(window_start, count)` and one row `*` for the day's warm starts.
 */
import { DurableObject } from 'cloudflare:workers';
import * as z from 'zod';
import { DAY_MS, RELAY_LIMITS } from '../../config/limits';

export interface RegistrationRequest {
  /** `addressKey(...)`: 32 hex characters. */
  readonly ipKey: string;
  readonly nowMs: number;
  /**
   * Registrations the same caller made in a window that began before midnight and is still running (read
   * from the day before's instance, SG-LIMIT-030). Absent: none.
   */
  readonly carried?: number | undefined;
}

/** A caller's registrations in its running window; 0 when it has none, or the window has lapsed. */
export interface WindowCount {
  readonly count: number;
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
const HAS_TABLE = `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'reg'`;
/**
 * Purge one window after the day ends at the earliest (the alarm is set by the day's first registration):
 * `windowCount` reads a window that straddles midnight from here for that long.
 */
const PURGE_AFTER_MS = DAY_MS + RELAY_LIMITS.registration.windowMs;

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
   * @complexity time O(1) space O(1); at most two row writes (the address row; the day row when warm)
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
    const warm = here + Math.max(0, req.carried ?? 0) < warmPerWindow && today < warmPerDay;
    if ((await this.ctx.storage.getAlarm()) === null)
      await this.ctx.storage.setAlarm(req.nowMs + PURGE_AFTER_MS);
    if (warm) sql.exec(UPSERT, DAY_KEY, 0, today + 1);
    // A lapsed (or first) window starts now; a running one keeps its start and counts on.
    if (here === 0) sql.exec(UPSERT, req.ipKey, req.nowMs, 1);
    else sql.exec('UPDATE reg SET count = count + 1 WHERE k = ?', req.ipKey);
    return { warm };
  }

  /**
   * Read-only: what `ipKey` has registered in its running window. Creates nothing, so asking a day that
   * never had a registration (or is already purged) leaves no storage behind.
   * @complexity time O(1) space O(1); no row write
   */
  windowCount(req: RegistrationRequest): WindowCount {
    if (!this.ready && this.ctx.storage.sql.exec(HAS_TABLE).toArray().length === 0) return { count: 0 };
    return { count: this.count(req.ipKey, req.nowMs, RELAY_LIMITS.registration.windowMs) };
  }

  /** The day is over: nothing here is needed again. */
  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
    this.ready = false;
  }
}
