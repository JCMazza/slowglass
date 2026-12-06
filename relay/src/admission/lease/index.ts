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
 * Verifies a step-n lease: signature, expiry, and binding to (turnId, sessionId, step).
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
  },
): Promise<Result<LeasePayload, ValidationError>> {
  const r = await verifyToken({ secret: key, domain: 'lease' }, lease, LeasePayload);
  if (!r.ok) return r;
  const p = r.value;
  if (p.exp < expect.nowMs) return leaseRejected('exp');
  if (p.turnId !== expect.turnId || p.sessionId !== expect.sessionId) return leaseRejected('binding');
  if (p.step !== expect.step) return leaseRejected('step');
  return r;
}
