/**
 * The /v1/turn admission gate (06 §5.3 steps 1 and 3; SPEC-006; owner W5). W5-S1a stub:
 *   every step:  install-token verify (HMAC, audience, expiry), O(token), 0 DO calls;
 *   step 1:      InstallDO.admit on the DO named by the VERIFIED install id (never a client value); it always
 *                admits, dedupes (turnId, step) and writes one row; the gate returns the grant and a signed lease;
 *   step n:      lease check bound to that install, 0 DO calls.
 * A token failure returns before any DO call or model call, so the route opens no stream (SPEC-006/P10).
 * Crisis turns are always admitted: if the DO is unreachable they get a degraded lease (seq 0) instead of
 * an error (SG-LIMIT-022). Buckets, receipts, settlement and session grace are W5-S1b.
 */
import { err, fromPromise, ok, type AppError, type Result, type ValidationError } from '@slowglass/core';
import type { RelayConfig } from '../core/env';
import type { AdmitRequest, AdmitResult } from '../do/install';
import { checkLease, mintNextLease, type LeaseGrant } from './lease/index';
import { verifyInstallToken, type InstallTier } from './token/index';

export interface AdmissionDeps {
  readonly cfg: Pick<RelayConfig, 'environment' | 'hmacKey'>;
  /** One RPC to the InstallDO named `installName` (composition root: `env.INSTALL.getByName(name).admit`). */
  readonly admit: (installName: string, req: AdmitRequest) => Promise<AdmitResult>;
}

export interface StepInput {
  /** The raw `Authorization` header value, or null when absent. */
  readonly authorization: string | null;
  readonly turnId: string;
  readonly sessionId: string;
  readonly step: number;
  /** Required when step > 1 (the request contract already enforces it). */
  readonly lease?: string | undefined;
  /** Relay L0 fired on the current user message (relay evidence only, never a device label). */
  readonly crisisEvidence: boolean;
  /** Steps one admit reserves for the tool loop (W3's MAX_STEPS). */
  readonly maxSteps: number;
  readonly nowMs: number;
}

export interface StepGrant {
  /** What the route signs into each `meta` lease (same shape as before W5-S1a). */
  readonly grant: LeaseGrant;
  /** Signed lease for the next step (SG-LIMIT-002). */
  readonly nextLease: string;
  readonly tier: InstallTier;
  /** Relay evidence: L0 on this message, or the install's live `crisisUntil` (SG-LIMIT-023). */
  readonly crisis: boolean;
  /** Admitted without the InstallDO (crisis turn while the DO was unreachable). */
  readonly degraded: boolean;
}

const duplicate: ValidationError = {
  kind: 'validation',
  code: 'SchemaMismatch',
  boundary: 'worker-request',
  paths: ['clientTurnId'],
};
const leaseMissing: ValidationError = {
  kind: 'validation',
  code: 'SchemaMismatch',
  boundary: 'worker-request',
  paths: ['lease'],
};
const installUnavailable: AppError = { kind: 'network', code: 'HttpStatus', status: 503 };

/** Step 1: the turn's only DO call. @complexity time O(K = 8 ring slots) space O(1) */
async function admitFirst(
  deps: AdmissionDeps,
  input: StepInput,
  install: { readonly iid: string; readonly tier: InstallTier },
): Promise<Result<StepGrant, AppError>> {
  const { iid, tier } = install;
  const a = await fromPromise(
    () =>
      deps.admit(iid, {
        turnId: input.turnId,
        step: 1,
        sessionId: input.sessionId,
        crisisEvidence: input.crisisEvidence,
        nowMs: input.nowMs,
      }),
    () => installUnavailable,
  );
  const base = { v: 1 as const, iid, turnId: input.turnId, sessionId: input.sessionId };
  const stepsLeft = Math.max(0, input.maxSteps - 1);
  if (!a.ok && !input.crisisEvidence) return a;
  // A crisis turn is never refused for the DO's state; a replay is still a replay (SG-RELAY-016).
  if (a.ok && !a.value.ok) return err(duplicate);
  // Degraded crisis admit (DO unreachable): seq 0, no crisisUntil (SG-LIMIT-022).
  const row = a.ok && a.value.ok ? a.value : { seq: 0, crisisUntil: 0 };
  const seq = row.seq;
  const crisis = input.crisisEvidence || row.crisisUntil > input.nowMs;
  // The lease carries the evidence so steps 2..n (no DO call) stay crisis-evidenced (SG-LIMIT-023).
  const grant: LeaseGrant = { ...base, seq, stepsLeft, ...(crisis ? { crisis: true as const } : {}) };
  return ok({
    grant,
    nextLease: await mintNextLease(deps.cfg.hmacKey, grant, { step: 1, nowMs: input.nowMs }),
    tier,
    crisis,
    degraded: !a.ok,
  });
}

/**
 * Admits one /v1/turn step. Errors are taxonomy values the route returns with `errorResponse` (no stream).
 * @complexity time O(token + K) space O(token); DO calls: 1 on step 1, 0 on later steps
 */
export async function admitStep(deps: AdmissionDeps, input: StepInput): Promise<Result<StepGrant, AppError>> {
  const install = await verifyInstallToken(deps.cfg, input.authorization, input.nowMs);
  if (!install.ok) return install;
  if (input.step === 1) return admitFirst(deps, input, install.value);
  if (input.lease === undefined) return err(leaseMissing);
  const r = await checkLease(deps.cfg.hmacKey, input.lease, {
    turnId: input.turnId,
    sessionId: input.sessionId,
    step: input.step,
    nowMs: input.nowMs,
    iid: install.value.iid,
  });
  if (!r.ok) return r;
  const p = r.value;
  // Evidence from admission (signed into the lease) or from L0 on this step (SG-LIMIT-023).
  const crisis = input.crisisEvidence || p.crisis === true;
  const grant: LeaseGrant = {
    v: p.v,
    iid: p.iid,
    turnId: p.turnId,
    sessionId: p.sessionId,
    stepsLeft: p.stepsLeft,
    seq: p.seq,
    ...(crisis ? { crisis: true as const } : {}),
  };
  return ok({
    grant,
    nextLease: await mintNextLease(deps.cfg.hmacKey, grant, { step: input.step, nowMs: input.nowMs }),
    tier: install.value.tier,
    crisis,
    degraded: false,
  });
}
