/**
 * InstallDO: SQLite-backed Durable Object, one row per install (owner W5; 06 §5.3, §5.7; SPEC-006).
 * Named by the install id from the VERIFIED install token (SG-LIMIT-019), never by a client-chosen value,
 * so installs are isolated from each other (SPEC-006/P9).
 *
 * A thin shell: every rule lives in the pure transitions of relay/src/admission/bucket/state.ts. Each
 * method loads the row, runs one transition and stores the result with exactly ONE row write, or none when
 * nothing changed (a duplicate, a soft landing, an already settled step).
 *   register  a new install's row (warm or cold start) and the inactivity alarm;
 *   refresh   whether the install is known, and its tier, for /v1/refresh;
 *   admit     a turn's first step: receipts, pools, session grace, crisis bypass, dedupe;
 *   claim     a later step, once: the durable single-use record of its lease (SG-LIMIT-028);
 *   settle    a served step's real cost, after the stream.
 * The row deletes itself after `installRetentionDays` without use (06 §5.7). The alarm is set once, when
 * the row is created, and re-armed only when it fires, because each `setAlarm` is billed as a row write.
 * Time comes from the caller (`nowMs`) so the rules are deterministic; only the alarm reads the clock.
 */
import { DurableObject } from 'cloudflare:workers';
import type { InstallTier } from '@slowglass/contracts';
import { parseJsonAt } from '@slowglass/core';
import { DAY_MS, RELAY_LIMITS } from '../../config/limits';
import {
  admitTurn,
  claimStep,
  InstallState,
  newInstall,
  settleStep,
  type AdmitRequest,
  type AdmitResult,
  type ClaimRequest,
  type ClaimResult,
  type SettleRequest,
  type SettleResult,
} from '../admission/bucket/index';

export type { AdmitRequest, AdmitResult, ClaimRequest, ClaimResult, SettleRequest, SettleResult };

export interface RegisterRequest {
  readonly tier: InstallTier;
  /** A full pool; false starts at the cold-start balance (SG-LIMIT-030). */
  readonly warm: boolean;
  readonly nowMs: number;
}

export interface RegisterResult {
  /** False when the row already existed: it is left exactly as it was. */
  readonly created: boolean;
  readonly tier: InstallTier;
}

export type RefreshResult = { readonly known: true; readonly tier: InstallTier } | { readonly known: false };

const SCHEMA = `CREATE TABLE IF NOT EXISTS install_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  state TEXT NOT NULL
)`;

const UPSERT = `INSERT INTO install_state (id, state) VALUES (1, ?)
ON CONFLICT (id) DO UPDATE SET state = excluded.state`;

const RETENTION_MS = RELAY_LIMITS.installRetentionDays * DAY_MS;

export class InstallDO extends DurableObject<unknown> {
  private ready = false;

  /** The row, or null for an install the relay has not seen (or whose row failed its schema). */
  private load(): InstallState | null {
    const sql = this.ctx.storage.sql;
    if (!this.ready) {
      sql.exec(SCHEMA);
      this.ready = true;
    }
    const row = sql.exec('SELECT state FROM install_state WHERE id = 1').toArray()[0];
    const text = row?.['state'];
    if (typeof text !== 'string') return null;
    const parsed = parseJsonAt(InstallState, text, 'db');
    return parsed.ok ? parsed.value : null;
  }

  /** One row write. Returns the rows written, for SPEC-006/P8. */
  private save(next: InstallState): number {
    return this.ctx.storage.sql.exec(UPSERT, JSON.stringify(next)).rowsWritten;
  }

  /** Stores a transition's row; a row created here also gets its one inactivity alarm. */
  private async commit(prev: InstallState | null, next: InstallState | null): Promise<number> {
    if (next === null) return 0;
    const written = this.save(next);
    if (prev === null) await this.ctx.storage.setAlarm(next.lastSeen + RETENTION_MS);
    return written;
  }

  /** @complexity time O(1) space O(1); one row write and one alarm when the row is new, else nothing */
  async register(req: RegisterRequest): Promise<RegisterResult> {
    const prev = this.load();
    if (prev !== null) return { created: false, tier: prev.tier };
    await this.commit(null, newInstall(req, RELAY_LIMITS));
    return { created: true, tier: req.tier };
  }

  /**
   * For /v1/refresh. Activity is recorded at most once a day, so a daily refresh is at most one write.
   * @complexity time O(1) space O(1)
   */
  refresh(req: { readonly nowMs: number }): RefreshResult {
    const prev = this.load();
    if (prev === null) return { known: false };
    if (req.nowMs - prev.lastSeen >= DAY_MS) this.save({ ...prev, lastSeen: req.nowMs });
    return { known: true, tier: prev.tier };
  }

  /**
   * The only DO request before a turn's first byte, and the only place a limit is read.
   * @complexity time O(K) space O(1), K = 8 ring slots; one row write when admitted
   */
  async admit(req: AdmitRequest): Promise<AdmitResult> {
    const prev = this.load();
    const { result, next } = admitTurn(prev, req, RELAY_LIMITS);
    const rowsWritten = await this.commit(prev, next);
    return result.ok ? { ...result, rowsWritten } : result;
  }

  /**
   * A later step's lease is served once, whatever isolate or colo the replay lands on (SG-LIMIT-028).
   * @complexity time O(K) space O(1); one row write when claimed
   */
  async claim(req: ClaimRequest): Promise<ClaimResult> {
    const prev = this.load();
    const { result, next } = claimStep(prev, req);
    const rowsWritten = await this.commit(prev, next);
    return result.ok ? { ...result, rowsWritten } : result;
  }

  /** @complexity time O(K) space O(1); one row write unless the step was already settled */
  async settle(req: SettleRequest): Promise<SettleResult> {
    const prev = this.load();
    const { result, next } = settleStep(prev, req, RELAY_LIMITS);
    return { ...result, rowsWritten: await this.commit(prev, next) };
  }

  /** Inactivity purge (06 §5.7): deletes everything once unused for the retention period, else re-arms. */
  override async alarm(): Promise<void> {
    const prev = this.load();
    const due = prev === null ? 0 : prev.lastSeen + RETENTION_MS;
    if (Date.now() < due) {
      await this.ctx.storage.setAlarm(due);
      return;
    }
    await this.ctx.storage.deleteAll();
    this.ready = false;
  }
}
