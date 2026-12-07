/**
 * Turn leases and receipts (06 §5.3; owner W5, M0 stub by O). `admit` reserves for the whole tool loop and
 * the relay returns a lease in the `meta` frame; steps 2..n carry it and skip the DO (0 DO calls).
 * Receipts carry refunds only and are applied by the next admit (W5).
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
 * Verifies a step-n lease: signature, expiry, and binding to (turnId, sessionId, step) and, when given,
 * to the install from the verified token (SG-LIMIT-021).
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
  if (p.exp < expect.nowMs) return leaseRejected('exp');
  if (p.turnId !== expect.turnId || p.sessionId !== expect.sessionId) return leaseRejected('binding');
  if (expect.iid !== undefined && p.iid !== expect.iid) return leaseRejected('binding');
  if (p.step !== expect.step) return leaseRejected('step');
  return r;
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
