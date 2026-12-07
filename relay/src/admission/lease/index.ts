/**
 * Turn leases and receipts (06 §5.3; owner W5, M0 stub by O). `admit` reserves for the whole tool loop and
 * the relay returns a lease in the `meta` frame; steps 2..n carry it and skip every limit. The InstallDO
 * claims each such step once (SG-LIMIT-028). A receipt is the relay's signed statement of what a step
 * held and cost; the relay settles the cost itself and never waits for the device to return it.
 */
import * as z from 'zod';
import { err, type Result, type ValidationError } from '@slowglass/core';
import { mintToken, verifyToken } from '../../core/tokens';

/** Lease lifetime: 120 s (06 §5.3). */
export const LEASE_TTL_MS = 120_000;

export const LeasePayload = z.strictObject({
  v: z.literal(1),
  iid: z.string().min(1).max(80),
  turnId: z.string().min(1).max(64),
  sessionId: z.string().min(1).max(64),
  /** Steps still allowed after the one this lease was issued with. */
  stepsLeft: z.int().min(0).max(16),
  /** The step this lease authorizes. */
  step: z.int().min(1).max(16),
  seq: z.int().nonnegative(),
  exp: z.int().nonnegative(),
  /**
   * Relay crisis evidence found when the turn was admitted (L0 or a live `crisisUntil`), carried to later
   * steps that make no DO call (SG-LIMIT-023). Signed with the lease, so a device cannot set it.
   */
  crisis: z.literal(true).optional(),
  /**
   * The turn was admitted past its session's allowance: every step's model request carries the
   * `session_wind_down` note (SG-LIMIT-006). Signed with the lease, so a device cannot clear it.
   */
  windDown: z.literal(true).optional(),
});
export type LeasePayload = z.infer<typeof LeasePayload>;

export const ReceiptPayload = z.strictObject({
  v: z.literal(1),
  iid: z.string().min(1).max(80),
  turnId: z.string().min(1).max(64),
  seq: z.int().nonnegative(),
  est: z.int().nonnegative(),
  actual: z.int().nonnegative(),
  ts: z.int().nonnegative(),
});
export type ReceiptPayload = z.infer<typeof ReceiptPayload>;

export const mintLease = (key: string, p: LeasePayload): Promise<string> => mintToken(key, 'lease', p);
export const mintReceipt = (key: string, p: ReceiptPayload): Promise<string> => mintToken(key, 'receipt', p);

const leaseRejected = (path: string): Result<never, ValidationError> =>
  err({ kind: 'validation', code: 'SchemaMismatch', boundary: 'worker-request', paths: ['lease', path] });

/**
 * Verifies a step-n lease: signature, then binding to (turnId, sessionId) and, when given, to the install
 * from the verified token (SG-LIMIT-021), then the step, and expiry last. The order is the contract
 * (SG-LIMIT-027): `exp` is reported only for a lease that is otherwise right for this request, because the
 * route turns `exp` into the `LeaseExpired` restart signal and a misbound or wrong-step lease is a broken
 * request, not a turn to restart.
 * @complexity time O(token) space O(token)
 */
export async function checkLease(
  key: string,
  lease: string,
  expect: {
    readonly turnId: string;
    readonly sessionId: string;
    readonly step: number;
    readonly nowMs: number;
    readonly iid?: string;
  },
): Promise<Result<LeasePayload, ValidationError>> {
  const r = await verifyToken({ secret: key, domain: 'lease' }, lease, LeasePayload);
  if (!r.ok) return r;
  const p = r.value;
  if (p.turnId !== expect.turnId || p.sessionId !== expect.sessionId) return leaseRejected('binding');
  if (expect.iid !== undefined && p.iid !== expect.iid) return leaseRejected('binding');
  if (p.step !== expect.step) return leaseRejected('step');
  if (p.exp < expect.nowMs) return leaseRejected('exp');
  return r;
}

/**
 * The steps this isolate has already served on a lease (SG-LIMIT-025). A lease is stateless, so without
 * this a step-n lease could be replayed for its whole 120 s life, each replay a model call and a fresh
 * next-step lease, with no DO call to notice.
 *
 * Scope: one isolate. It is not shared between isolates or colos, so it is not the proof of single use:
 * that is the InstallDO's claim (SG-LIMIT-028). This set refuses a replay the isolate has already seen
 * without a DO call, and it is the only record for a degraded crisis step whose DO is unreachable.
 */
export interface SpentLeases {
  /** Whether `key` is already recorded. Records nothing. */
  has(key: string): boolean;
  /**
   * Records `key` as served. False when it was already recorded: the caller refuses the step. Check and
   * record are one synchronous call, so parallel requests in an isolate cannot both pass.
   */
  spend(key: string): boolean;
}

/** Entries held per isolate. A lease lives 120 s, so this covers 4,096 later steps per 120 s per isolate. */
export const SPENT_LEASES_CAPACITY = 4_096;

/** The key a served step is recorded under: the verified install, the turn and the step. */
export const spentKey = (p: Pick<LeasePayload, 'iid' | 'turnId' | 'step'>): string =>
  `${p.iid}:${p.turnId}:${String(p.step)}`;

/**
 * Data structure: a `Set` in insertion order, used as a bounded FIFO. Every lease has the same lifetime, so
 * the oldest entry is the first to expire and is the one evicted at capacity.
 * @complexity time O(1) per spend; space O(capacity) keys of ≤ 150 chars (≤ ~1.3 MB at the default)
 */
export function createSpentLeases(capacity: number = SPENT_LEASES_CAPACITY): SpentLeases {
  const seen = new Set<string>();
  return {
    has: (key) => seen.has(key),
    spend(key) {
      if (seen.has(key)) return false;
      if (seen.size >= capacity) {
        const oldest = seen.values().next();
        if (oldest.done !== true) seen.delete(oldest.value);
      }
      seen.add(key);
      return true;
    },
  };
}

/** A lease's grant: everything but the step it authorizes and its expiry. */
export type LeaseGrant = Omit<LeasePayload, 'step' | 'exp'>;

/**
 * The lease for the step after `step` (SG-LIMIT-002): one fewer step left, 120 s; an exhausted grant
 * yields a lease that is already expired, so the device re-admits.
 * @complexity time O(1) space O(1)
 */
export function mintNextLease(
  key: string,
  grant: LeaseGrant,
  at: { readonly step: number; readonly nowMs: number },
): Promise<string> {
  const { step, nowMs } = at;
  return mintLease(key, {
    ...grant,
    step: step + 1,
    stepsLeft: Math.max(0, grant.stepsLeft - 1),
    exp: grant.stepsLeft > 0 ? nowMs + LEASE_TTL_MS : 0,
  });
}
