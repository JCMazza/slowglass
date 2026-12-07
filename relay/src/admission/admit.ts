/**
 * The /v1/turn admission gate (06 §5.3 steps 1 and 3; SPEC-006; owner W5). W5-S1a stub:
 *   every step:  install-token verify (HMAC, audience, expiry), O(token), 0 DO calls;
 *                an expired but genuine token is refused with TokenExpired unless the step carries relay
 *                crisis evidence (L0 on this message, or the crisis flag signed into its lease): that step
 *                is admitted with a degraded lease (SG-LIMIT-024). A missing, malformed or forged token is
 *                always refused; the device's bundled crisis card never depends on the relay;
 *   step 1:      InstallDO.admit on the DO named by the VERIFIED install id (never a client value); it always
 *                admits, dedupes (turnId, step) and writes one row; the gate returns the grant and a signed lease;
 *   step n:      lease check bound to that install, 0 DO calls; each (install, turn, step) is served once
 *                per isolate, a replay is refused as a duplicate (SG-LIMIT-025).
 * A token failure returns before any DO call or model call, so the route opens no stream (SPEC-006/P10).
 * Crisis turns with a genuine token are always admitted: if the DO is unreachable they get a degraded lease
 * (seq 0) instead of an error (SG-LIMIT-022). Buckets, receipts, settlement and session grace are W5-S1b.
 */
import { err, fromPromise, ok, type AppError, type Result, type ValidationError } from '@slowglass/core';
import type { RelayConfig } from '../core/env';
import type { AdmitRequest, AdmitResult } from '../do/install';
import { checkLease, mintNextLease, spentKey, type LeaseGrant, type SpentLeases } from './lease/index';
import { readInstallToken, TOKEN_EXPIRED, type InstallTier, type ReadInstall } from './token/index';

export interface AdmissionDeps {
  readonly cfg: Pick<RelayConfig, 'environment' | 'hmacKey'>;
  /** One RPC to the InstallDO named `installName` (composition root: `env.INSTALL.getByName(name).admit`). */
  readonly admit: (installName: string, req: AdmitRequest) => Promise<AdmitResult>;
  /** Later steps already served in this isolate (SG-LIMIT-025); one instance per isolate. */
  readonly spent: SpentLeases;
}

/** One step, for a caller that has already read the install token (`admitInstall`). */
export interface GateInput {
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

export interface StepInput extends GateInput {
  /** The raw `Authorization` header value, or null when absent. */
  readonly authorization: string | null;
}

export interface StepGrant {
  /** What the route signs into each `meta` lease (same shape as before W5-S1a). */
  readonly grant: LeaseGrant;
  /** Signed lease for the next step (SG-LIMIT-002). */
  readonly nextLease: string;
  readonly tier: InstallTier;
  /** Relay evidence: L0 on this message, or the install's live `crisisUntil` (SG-LIMIT-023). */
  readonly crisis: boolean;
  /**
   * A crisis admit outside the normal path: the InstallDO was unreachable (SG-LIMIT-022), or the install
   * token had expired (SG-LIMIT-024).
   */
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
  input: GateInput,
  install: ReadInstall,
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
    degraded: !a.ok || install.expired,
  });
}

/**
 * An expired but genuine token is honoured only on relay crisis evidence (SG-LIMIT-018, SG-LIMIT-024).
 * @complexity time O(1)
 */
const refusedAsExpired = (install: ReadInstall, crisis: boolean): boolean => install.expired && !crisis;

/**
 * Steps 2..n: the install-bound lease check, 0 DO calls. Crisis evidence is L0 on this step or the flag
 * signed into the lease at admission (SG-LIMIT-023). A lease admits its step once per isolate (SG-LIMIT-025).
 * @complexity time O(token) space O(token)
 */
async function admitLater(
  deps: AdmissionDeps,
  input: GateInput,
  install: ReadInstall,
): Promise<Result<StepGrant, AppError>> {
  if (input.lease === undefined)
    return err(refusedAsExpired(install, input.crisisEvidence) ? TOKEN_EXPIRED : leaseMissing);
  const r = await checkLease(deps.cfg.hmacKey, input.lease, {
    turnId: input.turnId,
    sessionId: input.sessionId,
    step: input.step,
    nowMs: input.nowMs,
    iid: install.iid,
  });
  const crisis = input.crisisEvidence || (r.ok && r.value.crisis === true);
  if (refusedAsExpired(install, crisis)) return err(TOKEN_EXPIRED);
  if (!r.ok) return r;
  const p = r.value;
  // Served once: recorded only now that the step is admitted, and before the next await, so of several
  // requests on one lease exactly one gets here (SG-LIMIT-025). A replay is a duplicate, as on step 1.
  if (!deps.spent.spend(spentKey(p))) return err(duplicate);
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
    tier: install.tier,
    crisis,
    degraded: install.expired,
  });
}

/**
 * Admits one step for an install whose token `readInstallToken` has already read. The route reads the token
 * before the request body (SG-LIMIT-026) and calls this once the body is parsed; an expired token is decided
 * here, because only the body can carry the crisis evidence that excuses it (SG-LIMIT-024).
 * @complexity time O(token + K) space O(token); DO calls: 1 on step 1, 0 on later steps
 */
export function admitInstall(
  deps: AdmissionDeps,
  input: GateInput,
  install: ReadInstall,
): Promise<Result<StepGrant, AppError>> {
  if (input.step > 1) return admitLater(deps, input, install);
  // Step 1: only L0 on this message excuses an expired token. The install's stored `crisisUntil` is not
  // consulted: a token failure makes no DO call (SPEC-006/P10).
  if (refusedAsExpired(install, input.crisisEvidence)) return Promise.resolve(err(TOKEN_EXPIRED));
  return admitFirst(deps, input, install);
}

/**
 * Admits one /v1/turn step: install-token read, then `admitInstall`. Errors are taxonomy values the route
 * returns with `errorResponse` (no stream).
 * @complexity time O(token + K) space O(token); DO calls: 1 on step 1, 0 on later steps
 */
export async function admitStep(deps: AdmissionDeps, input: StepInput): Promise<Result<StepGrant, AppError>> {
  const install = await readInstallToken(deps.cfg, input.authorization, input.nowMs);
  if (!install.ok) return install;
  return admitInstall(deps, input, install.value);
}
