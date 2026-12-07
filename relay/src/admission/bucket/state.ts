/**
 * The InstallDO's one row and its transitions (06 §5.3; SPEC-006; owner W5). Pure: the Durable Object
 * loads the row, calls one transition and stores the result, so every rule here runs in plain unit tests
 * and in the Workers runtime alike.
 *
 * Data structure: one JSON document per install. `ring` holds the K = 8 most recent turns, newest first;
 * each slot records the highest step served (`n`), which steps are settled (`s`, a bitmask) and the
 * amount each unsettled step holds (`h`). The slot is the durable single-use record of a lease: step
 * `n + 1` can be claimed exactly once (SG-LIMIT-028). A slot whose steps are not all settled, and whose
 * hold has not lapsed, is "in flight": it is never evicted to make room for an ordinary turn, so the sum
 * of holds over the ring is everything the install has in flight (SG-LIMIT-039).
 */
import * as z from 'zod';
import { InstallTier } from '@slowglass/contracts';
import { DAY_MS, type PoolLimits, type RelayLimits } from '../../../config/limits';
import { refill, retryAfterMs } from './pool';

export const RING_SLOTS = 8;

const Slot = z.strictObject({
  /** The turn id. */
  t: z.string().min(1).max(64),
  /** The highest step served so far (1 after admission). */
  n: z.int().min(1).max(16),
  /** Bit `k` is set once step `k` is settled. */
  s: z.int().nonnegative(),
  /** What each served, unsettled step holds against the pool. */
  h: z.int().nonnegative(),
  /** Admitted on relay crisis evidence: the turn is paid from the safety bucket. */
  c: z.boolean(),
  /** When the latest step was served. */
  at: z.int().nonnegative(),
  /** This turn has had its one restart admitted, or is itself a restart (SG-LIMIT-041). */
  r: z.literal(true).optional(),
});
type Slot = z.infer<typeof Slot>;

const Session = z.strictObject({
  id: z.string().min(1).max(64),
  last: z.int().nonnegative(),
  /** Turns taken since the pool reached zero inside this session. */
  grace: z.int().nonnegative(),
});

export const InstallState = z.strictObject({
  v: z.literal(1),
  tier: InstallTier,
  /** Monotonic per install: one per served step; receipts carry it. */
  seq: z.int().nonnegative(),
  tokens: z.int(),
  ts: z.int().nonnegative(),
  safety: z.int(),
  safetyTs: z.int().nonnegative(),
  /** The UTC day `safetyCount` belongs to. */
  safetyDay: z.int().nonnegative(),
  safetyCount: z.int().nonnegative(),
  session: Session.nullable(),
  ring: z.array(Slot).max(RING_SLOTS),
  crisisUntil: z.int().nonnegative(),
  lastSeen: z.int().nonnegative(),
  createdAt: z.int().nonnegative(),
  /** Started at the cold-start balance and has not yet refilled to its cap (SG-LIMIT-040). */
  cold: z.boolean(),
});
export type InstallState = z.infer<typeof InstallState>;

/** How the safety bucket stands for a crisis turn. It never refuses; W3 picks the model from it later. */
export type SafetyLevel = 'ok' | 'empty' | 'over';

export interface AdmitRequest {
  readonly turnId: string;
  readonly sessionId: string;
  /** Relay L0 fired on this message (relay evidence only, never a device label). */
  readonly crisisEvidence: boolean;
  /** The relay's estimate for one step; the hold is this, clamped to the configured floor and cap. */
  readonly estMicros: number;
  /** From the verified install token; used only when the install has no row yet. */
  readonly tier: InstallTier;
  readonly nowMs: number;
  /**
   * The turn this one restarts (the device's restart after a dropped stream). Only a turn in this
   * install's own ring counts, once (SG-LIMIT-041).
   */
  readonly restartOf?: string | undefined;
}

export interface Admitted {
  readonly ok: true;
  readonly seq: number;
  readonly tier: InstallTier;
  readonly crisisUntil: number;
  /** The session is past its allowance: the relay adds the `session_wind_down` note (SG-LIMIT-006). */
  readonly windDown: boolean;
  readonly safety: SafetyLevel;
  readonly holdMicros: number;
}

export type NotAdmitted =
  | { readonly ok: false; readonly code: 'duplicate' }
  /** Not an error: the pool is empty at a turn boundary. Nothing was written. */
  | { readonly ok: false; readonly code: 'soft-landing'; readonly retryAfterMs: number };

export type AdmitResult = (Admitted & { readonly rowsWritten: number }) | NotAdmitted;

export interface ClaimRequest {
  readonly turnId: string;
  readonly step: number;
  readonly nowMs: number;
}

export interface Claimed {
  readonly ok: true;
  readonly seq: number;
  readonly holdMicros: number;
  /**
   * The install's `crisisUntil` as stored when the step is claimed. An L2 `crisis` label on an earlier
   * step of the turn renews it after that step's lease was signed, so a later step reads it here
   * (SG-LIMIT-023).
   */
  readonly crisisUntil: number;
}

/** `duplicate`: this step was already served. `unknown`: the turn is not (or no longer) in the ring. */
export interface NotClaimed {
  readonly ok: false;
  readonly code: 'duplicate' | 'unknown';
}

export type ClaimResult = (Claimed & { readonly rowsWritten: number }) | NotClaimed;

export interface SettleRequest {
  readonly turnId: string;
  readonly step: number;
  /** What the step's generation costs the pool; the relay has applied the floor (0: nothing was served). */
  readonly micros: number;
  /** What the L2 classifier subrequest cost; always paid from the safety bucket. */
  readonly l2Micros: number;
  /** The step was served as a crisis turn (used when the turn has left the ring). */
  readonly crisis: boolean;
  /** L2 labelled the message `crisis`: the install stays crisis-evidenced (06 §5.3 crisis rule 1). */
  readonly l2Crisis: boolean;
  readonly tier: InstallTier;
  readonly nowMs: number;
}

export interface SettleResult {
  /** False when this `(turnId, step)` was already settled: nothing changed. */
  readonly applied: boolean;
  readonly rowsWritten: number;
}

export interface Transition<R> {
  readonly result: R;
  /** The row to store, or null when nothing changed (no write). */
  readonly next: InstallState | null;
}

/** A new install's row. `warm` starts with a full pool; otherwise the cold-start balance. */
export function newInstall(
  x: { readonly tier: InstallTier; readonly warm: boolean; readonly nowMs: number },
  lim: RelayLimits,
): InstallState {
  const cap = lim.tiers[x.tier].capMicros;
  const tokens = x.warm ? cap : Math.min(cap, lim.coldStartMicros);
  return {
    v: 1,
    tier: x.tier,
    seq: 0,
    tokens,
    cold: tokens < cap,
    ts: x.nowMs,
    safety: lim.safety.capMicros,
    safetyTs: x.nowMs,
    safetyDay: Math.floor(x.nowMs / DAY_MS),
    safetyCount: 0,
    session: null,
    ring: [],
    crisisUntil: 0,
    lastSeen: x.nowMs,
    createdAt: x.nowMs,
  };
}

/**
 * Both pools refilled to `nowMs`. An install that started cold stops being cold once its pool has
 * refilled to the cap (SG-LIMIT-040). @complexity time O(1)
 */
function refilled(s: InstallState, lim: RelayLimits, nowMs: number): InstallState {
  const tier = lim.tiers[s.tier];
  const pool = refill({ tokens: s.tokens, ts: s.ts }, tier, nowMs);
  const safety = refill({ tokens: s.safety, ts: s.safetyTs }, lim.safety, nowMs);
  const cold = s.cold && pool.tokens < tier.capMicros;
  return { ...s, cold, tokens: pool.tokens, ts: pool.ts, safety: safety.tokens, safetyTs: safety.ts };
}

/** Steps 1..n of a slot that are not settled yet. @complexity time O(n), n ≤ 16 */
function unsettled(x: Slot): number {
  let open = 0;
  for (let k = 1; k <= x.n; k += 1) if ((x.s & (1 << k)) === 0) open += 1;
  return open;
}

/**
 * What served, unsettled steps still hold. A hold older than `holdTtlMs` no longer counts.
 * @complexity time O(K · steps) with K = 8 slots and ≤ 16 steps
 */
export function openHolds(s: InstallState, lim: RelayLimits, nowMs: number): number {
  return s.ring.reduce((sum, x) => (nowMs - x.at >= lim.holdTtlMs ? sum : sum + unsettled(x) * x.h), 0);
}

/** A slot that still holds something: a served step is unsettled and its hold has not lapsed. */
const inFlight = (x: Slot, lim: RelayLimits, nowMs: number): boolean =>
  nowMs - x.at < lim.holdTtlMs && unsettled(x) > 0;

/** How long until the first in-flight hold lapses by itself (0 when nothing is in flight). */
function firstLapseMs(s: InstallState, lim: RelayLimits, nowMs: number): number {
  const left = s.ring.filter((x) => inFlight(x, lim, nowMs)).map((x) => x.at + lim.holdTtlMs - nowMs);
  return left.length === 0 ? 0 : Math.min(...left);
}

/**
 * The ring with room for one more slot: the oldest slot that is not in flight leaves. Null when all K
 * slots are in flight, unless `force` (a crisis turn is never refused: the oldest slot leaves).
 * An in-flight slot is otherwise never evicted, so its hold keeps counting (SG-LIMIT-039).
 * @complexity time O(K · steps)
 */
function roomIn(
  ring: readonly Slot[],
  x: { readonly lim: RelayLimits; readonly nowMs: number; readonly force: boolean },
): readonly Slot[] | null {
  if (ring.length < RING_SLOTS) return ring;
  for (let i = ring.length - 1; i >= 0; i -= 1) {
    const slot = ring[i];
    if (slot !== undefined && !inFlight(slot, x.lim, x.nowMs)) return ring.filter((y) => y !== slot);
  }
  return x.force ? ring.slice(0, RING_SLOTS - 1) : null;
}

const clampHold = (est: number, lim: RelayLimits): number =>
  Math.min(lim.stepHoldCapMicros, Math.max(lim.minStepMicros, Math.ceil(est)));

/** The session this turn continues, or null when it starts a new one (new id, or 30 minutes idle). */
function runningSession(s: InstallState, req: AdmitRequest, lim: RelayLimits): InstallState['session'] {
  const cur = s.session;
  if (cur === null || cur.id !== req.sessionId) return null;
  return req.nowMs - cur.last < lim.sessionIdleMs ? cur : null;
}

type Gate =
  | { readonly kind: 'soft'; readonly retryAfterMs: number }
  | { readonly kind: 'go'; readonly session: InstallState['session']; readonly windDown: boolean };

/**
 * The most debt the probation tier may run: one cap, or only what it was given while the install is
 * still cold, so a farmed install is worth about twice its cold start, not a full pool (SG-LIMIT-040).
 */
const debtFloor = (s: InstallState, pool: PoolLimits, lim: RelayLimits): number =>
  s.cold ? Math.min(pool.capMicros, lim.coldStartMicros) : pool.capMicros;

/**
 * The quota rules for an ordinary turn (06 §5.3), read against the available balance: the settled pool
 * less what in-flight steps hold (SG-LIMIT-039), so a burst of parallel, unsettled turns is gated like
 * the same turns in sequence. A new session needs it above zero. A running session is never refused
 * inside its grace; the probation tier also has an abuse floor of debt.
 * @complexity time O(K)
 */
function quotaGate(s: InstallState, req: AdmitRequest, lim: RelayLimits): Gate {
  const pool: PoolLimits = lim.tiers[s.tier];
  const avail = s.tokens - openHolds(s, lim, req.nowMs);
  // A settled pool above zero is only waiting for its own in-flight steps to settle (or lapse).
  const wait = s.tokens > 0 ? firstLapseMs(s, lim, req.nowMs) : retryAfterMs(s.tokens, pool);
  const soft: Gate = { kind: 'soft', retryAfterMs: Math.max(1_000, wait) };
  const running = runningSession(s, req, lim);
  if (running === null && avail <= 0) return soft;
  const grace = running === null || avail > 0 ? 0 : running.grace + 1;
  if (grace > lim.graceTurns) return soft;
  if (s.tier === 'probation' && avail <= -debtFloor(s, pool, lim)) return soft;
  return { kind: 'go', session: { id: req.sessionId, last: req.nowMs, grace }, windDown: grace > 0 };
}

/**
 * The turn `req` restarts, when that turn is in the ring, belongs to the running session and has not had
 * its restart yet (SG-LIMIT-041). The relay admitted that turn and charged it; its one restart is the
 * same reply being finished, so it is not gated again and costs no grace.
 */
function restartable(s: InstallState, req: AdmitRequest, lim: RelayLimits): Slot | undefined {
  if (req.restartOf === undefined || runningSession(s, req, lim) === null) return undefined;
  return s.ring.find((x) => x.t === req.restartOf && x.r !== true);
}

/** The gate of a restart: the session goes on as it was. */
function restartGate(s: InstallState, req: AdmitRequest): Gate {
  const grace = s.session?.grace ?? 0;
  return { kind: 'go', session: { id: req.sessionId, last: req.nowMs, grace }, windDown: grace > 0 };
}

interface SafetyCount {
  readonly day: number;
  readonly count: number;
  readonly level: SafetyLevel;
}

/** A crisis turn is counted against the safety bucket's day. It reports a level and never refuses. */
function countSafety(s: InstallState, lim: RelayLimits, nowMs: number): SafetyCount {
  const day = Math.floor(nowMs / DAY_MS);
  const count = (day === s.safetyDay ? s.safetyCount : 0) + 1;
  if (count > lim.safety.maxTurnsPerDay) return { day, count, level: 'over' };
  return { day, count, level: s.safety <= 0 ? 'empty' : 'ok' };
}

/**
 * Admission of a turn's first step: the only place a limit is read (SG-LIMIT-004). A crisis turn skips
 * the quota rules entirely and leaves the session's grace untouched (SG-LIMIT-014).
 * @complexity time O(K) space O(1), K = 8 ring slots
 */
export function admitTurn(
  prev: InstallState | null,
  req: AdmitRequest,
  lim: RelayLimits,
): Transition<Admitted | NotAdmitted> {
  const base = prev ?? newInstall({ tier: req.tier, warm: false, nowMs: req.nowMs }, lim);
  const s = refilled(base, lim, req.nowMs);
  if (s.ring.some((x) => x.t === req.turnId)) return { result: { ok: false, code: 'duplicate' }, next: null };
  const crisis = req.crisisEvidence || s.crisisUntil > req.nowMs;
  const restarts = crisis ? undefined : restartable(s, req, lim);
  const gate: Gate = crisis
    ? { kind: 'go', session: s.session, windDown: false }
    : restarts === undefined
      ? quotaGate(s, req, lim)
      : restartGate(s, req);
  if (gate.kind === 'soft') return softLanding(gate.retryAfterMs);
  // At most K turns in flight per install: the next ordinary turn waits for one to settle or lapse.
  const ring = roomIn(s.ring, { lim, nowMs: req.nowMs, force: crisis });
  if (ring === null) return softLanding(Math.max(1_000, firstLapseMs(s, lim, req.nowMs)));
  return admittedRow(s, req, { lim, crisis, session: gate.session, windDown: gate.windDown, ring, restarts });
}

const softLanding = (wait: number): Transition<NotAdmitted> => ({
  result: { ok: false, code: 'soft-landing', retryAfterMs: wait },
  next: null,
});

interface AdmitFacts {
  readonly lim: RelayLimits;
  readonly crisis: boolean;
  readonly session: InstallState['session'];
  readonly windDown: boolean;
  /** The ring with room made for this turn's slot. */
  readonly ring: readonly Slot[];
  /** The turn this one restarts, when that buys its admission (SG-LIMIT-041). */
  readonly restarts: Slot | undefined;
}

/** The row and result of an admitted turn: one ring slot, one seq. @complexity time O(K) */
function admittedRow(s: InstallState, req: AdmitRequest, f: AdmitFacts): Transition<Admitted> {
  const { lim, crisis } = f;
  const safe = crisis ? countSafety(s, lim, req.nowMs) : null;
  const hold = clampHold(req.estMicros, lim);
  const restart = f.restarts === undefined ? {} : { r: true as const };
  const slot: Slot = { t: req.turnId, n: 1, s: 0, h: hold, c: crisis, at: req.nowMs, ...restart };
  const kept = f.ring.map((x) => (x === f.restarts ? { ...x, r: true as const } : x));
  const next: InstallState = {
    ...s,
    seq: s.seq + 1,
    session: f.session,
    safetyDay: safe?.day ?? s.safetyDay,
    safetyCount: safe?.count ?? s.safetyCount,
    ring: [slot, ...kept],
    crisisUntil: req.crisisEvidence ? req.nowMs + lim.crisisTtlMs : s.crisisUntil,
    lastSeen: req.nowMs,
  };
  const result: Admitted = {
    ok: true,
    seq: next.seq,
    tier: next.tier,
    crisisUntil: next.crisisUntil,
    windDown: f.windDown,
    safety: safe?.level ?? 'ok',
    holdMicros: hold,
  };
  return { result, next };
}

/**
 * Claims step `n + 1` of an admitted turn, once. No limit is read here: a valid lease is never refused
 * for quota (SPEC-006/P5).
 * @complexity time O(K) space O(1)
 */
export function claimStep(prev: InstallState | null, req: ClaimRequest): Transition<Claimed | NotClaimed> {
  const slot = prev?.ring.find((x) => x.t === req.turnId);
  if (prev === null || slot === undefined) return { result: { ok: false, code: 'unknown' }, next: null };
  if (req.step <= slot.n) return { result: { ok: false, code: 'duplicate' }, next: null };
  if (req.step !== slot.n + 1) return { result: { ok: false, code: 'unknown' }, next: null };
  const ring = prev.ring.map((x) => (x === slot ? { ...x, n: req.step, at: req.nowMs } : x));
  const next: InstallState = { ...prev, seq: prev.seq + 1, ring, lastSeen: req.nowMs };
  return { result: { ok: true, seq: next.seq, holdMicros: slot.h, crisisUntil: prev.crisisUntil }, next };
}

/**
 * Settles one served step: its real cost leaves the pool it belongs to, and its hold ends. Idempotent on
 * `(turnId, step)` while the turn is in the ring. A turn that has left the ring is still charged: a debit
 * is never skipped (SPEC-006/P2).
 * @complexity time O(K) space O(1)
 */
export function settleStep(
  prev: InstallState | null,
  req: SettleRequest,
  lim: RelayLimits,
): Transition<{ readonly applied: boolean }> {
  const base = prev ?? newInstall({ tier: req.tier, warm: false, nowMs: req.nowMs }, lim);
  const s = refilled(base, lim, req.nowMs);
  const slot = s.ring.find((x) => x.t === req.turnId);
  const bit = 1 << req.step;
  if (slot !== undefined && (slot.s & bit) !== 0) return { result: { applied: false }, next: null };
  const charge = Math.max(0, Math.ceil(req.micros));
  const fromSafety = slot?.c ?? req.crisis;
  const next: InstallState = {
    ...s,
    tokens: fromSafety ? s.tokens : s.tokens - charge,
    safety: s.safety - (fromSafety ? charge : 0) - Math.max(0, Math.ceil(req.l2Micros)),
    ring: s.ring.map((x) => (x === slot ? { ...x, s: x.s | bit } : x)),
    crisisUntil: req.l2Crisis ? req.nowMs + lim.crisisTtlMs : s.crisisUntil,
  };
  return { result: { applied: true }, next };
}
