/**
 * The /v1/turn admission gate (06 §5.3 steps 1 and 3; SPEC-006; owner W5).
 *   every step:  install-token verify (HMAC, audience, expiry), O(token), 0 DO calls;
 *                an expired but genuine token is refused with TokenExpired unless the step carries relay
 *                crisis evidence (L0 on this message, or the crisis flag signed into its lease): that step
 *                is admitted with a degraded lease (SG-LIMIT-024). A missing, malformed or forged token is
 *                always refused; the device's bundled crisis card never depends on the relay;
 *   step 1:      InstallDO.admit on the DO named by the VERIFIED install id (never a client value): the
 *                only place a limit is read. It dedupes the turn, applies the pools and the session grace,
 *                and either admits (one row) or answers a soft landing (`domain/AllowanceDeferred` with a
 *                retry time; nothing written). Relay-evidenced crisis turns skip the pools entirely;
 *   step n:      the install-bound lease check, then InstallDO.claim: each step is served once, on
 *                whatever isolate or colo a replay lands (SG-LIMIT-028). No limit is read (SPEC-006/P5).
 * A token failure returns before any DO call or model call, so the route opens no stream (SPEC-006/P10).
 * Crisis turns with a genuine token are always admitted: if the DO is unreachable they get a degraded
 * lease (seq 0) instead of an error (SG-LIMIT-022), deduped by this isolate's spent set alone.
 */
import { EpochMs } from '@slowglass/contracts';
import { err, fromPromise, ok, type AppError, type Result, type ValidationError } from '@slowglass/core';
import type { RelayConfig } from '../core/env';
import type { AdmitRequest, AdmitResult, ClaimRequest, ClaimResult, SafetyLevel } from './bucket/index';
import {
  checkLease,
  mintNextLease,
  spentKey,
  type LeaseGrant,
  type LeasePayload,
  type SpentLeases,
} from './lease/index';
import { readInstallToken, TOKEN_EXPIRED, type InstallTier, type ReadInstall } from './token/index';

export interface AdmissionDeps {
  readonly cfg: Pick<RelayConfig, 'environment' | 'hmacKey'>;
  /** One RPC to the InstallDO named `installName` (composition root: `env.INSTALL.getByName(name).admit`). */
  readonly admit: (installName: string, req: AdmitRequest) => Promise<AdmitResult>;
  /** One RPC to the same InstallDO for a later step (SG-LIMIT-028). */
  readonly claim: (installName: string, req: ClaimRequest) => Promise<ClaimResult>;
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
  /** The relay's cost estimate for one step of this turn (step 1 only; the InstallDO clamps it). */
  readonly estMicros?: number;
  /** Step 1 only: the turn this one restarts, as the device named it (SG-LIMIT-041). */
  readonly restartOf?: string | undefined;
  readonly nowMs: number;
}

export interface StepInput extends GateInput {
  /** The raw `Authorization` header value, or null when absent. */
  readonly authorization: string | null;
}

export interface StepGrant {
  /** What the route signs into each `meta` lease. `seq` is this step's own, monotonic per install. */
  readonly grant: LeaseGrant;
  /** Signed lease for the next step (SG-LIMIT-002). */
  readonly nextLease: string;
  readonly tier: InstallTier;
  /** Relay evidence: L0 on this message, the lease flag, or the install's live `crisisUntil` (SG-LIMIT-023). */
  readonly crisis: boolean;
  /**
   * A crisis admit outside the normal path: the InstallDO was unreachable (SG-LIMIT-022), or the install
   * token had expired (SG-LIMIT-024).
   */
  readonly degraded: boolean;
  /** The session is past its allowance: the route adds the `session_wind_down` note (SG-LIMIT-006). */
  readonly windDown: boolean;
  /** How the safety bucket stands for a crisis turn. Never a refusal (SG-LIMIT-014). */
  readonly safety: SafetyLevel;
  /** What this step holds against the pool until it is settled (0 when degraded). */
  readonly holdMicros: number;
}

const rejected = (...paths: string[]): ValidationError => ({
  kind: 'validation',
  code: 'SchemaMismatch',
  boundary: 'worker-request',
  paths,
});
const duplicate = rejected('clientTurnId');
const leaseMissing = rejected('lease');
/** The turn has left the InstallDO's ring: to the device this is an expired lease (restart at step 1). */
const leaseGone = rejected('lease', 'exp');
const installUnavailable: AppError = { kind: 'network', code: 'HttpStatus', status: 503 };

/** The soft landing (SG-LIMIT-007): a typed, content-free signal with the time the pool is back. */
const softLanding = (retryAfterMs: number, nowMs: number): AppError => ({
  kind: 'domain',
  code: 'AllowanceDeferred',
  retryAt: EpochMs.parse(nowMs + retryAfterMs),
});

/** What a crisis turn gets when the InstallDO cannot be reached (SG-LIMIT-022): seq 0, nothing held. */
const DEGRADED = { seq: 0, crisisUntil: 0, windDown: false, safety: 'ok', holdMicros: 0 } as const;

/** Why step 1 is refused, or null when it is admitted (a crisis turn survives an unreachable DO). */
function notAdmitted(a: Result<AdmitResult, AppError>, input: GateInput): AppError | null {
  if (!a.ok) return input.crisisEvidence ? null : a.error;
  if (a.value.ok) return null;
  return a.value.code === 'duplicate' ? duplicate : softLanding(a.value.retryAfterMs, input.nowMs);
}

/** What a turn's leases carry to its later steps, which make no admit call (SG-LIMIT-023, SG-LIMIT-006). */
const leaseFlags = (crisis: boolean, windDown: boolean): Pick<LeaseGrant, 'crisis' | 'windDown'> => ({
  ...(crisis ? { crisis: true as const } : {}),
  ...(windDown ? { windDown: true as const } : {}),
});

/** Step 1: the turn's only DO call before the first byte. @complexity time O(K = 8 ring slots) space O(1) */
async function admitFirst(
  deps: AdmissionDeps,
  input: GateInput,
  install: ReadInstall,
): Promise<Result<StepGrant, AppError>> {
  const { iid, tier } = install;
  const { turnId, sessionId, crisisEvidence, nowMs } = input;
  const req: AdmitRequest = {
    turnId,
    sessionId,
    crisisEvidence,
    estMicros: input.estMicros ?? 0,
    tier,
    nowMs,
    restartOf: input.restartOf,
  };
  const a = await fromPromise(
    () => deps.admit(iid, req),
    () => installUnavailable,
  );
  // A crisis turn is never refused for the DO's state; a replay is still a replay (SG-RELAY-016).
  const refusal = notAdmitted(a, input);
  if (refusal !== null) return err(refusal);
  const row = a.ok && a.value.ok ? a.value : DEGRADED;
  const crisis = crisisEvidence || row.crisisUntil > nowMs;
  const stepsLeft = Math.max(0, input.maxSteps - 1);
  // The lease carries the evidence so steps 2..n stay crisis-evidenced (SG-LIMIT-023), and the wind-down
  // flag so every step of the turn carries the note (SG-LIMIT-006).
  const flag = leaseFlags(crisis, row.windDown);
  const grant: LeaseGrant = { v: 1, iid, turnId, sessionId, seq: row.seq, stepsLeft, ...flag };
  return ok({
    grant,
    nextLease: await mintNextLease(deps.cfg.hmacKey, grant, { step: 1, nowMs }),
    tier,
    crisis,
    degraded: !a.ok || install.expired,
    windDown: row.windDown,
    safety: row.safety,
    holdMicros: row.holdMicros,
  });
}

/**
 * An expired but genuine token is honoured only on relay crisis evidence (SG-LIMIT-018, SG-LIMIT-024).
 * @complexity time O(1)
 */
const refusedAsExpired = (install: ReadInstall, crisis: boolean): boolean => install.expired && !crisis;

/**
 * Why a failed claim refuses the step, or null when a crisis step is excused: the DO was unreachable, or
 * the lease came from a degraded admit and so has no row (SG-LIMIT-022).
 */
function notClaimed(c: Result<ClaimResult, AppError>, noRow: boolean, crisis: boolean): AppError | null {
  if (!c.ok) return crisis ? null : c.error;
  if (!c.value.ok && c.value.code === 'duplicate') return duplicate;
  return noRow ? null : leaseGone;
}

interface Claim {
  /** The step's own seq from the InstallDO; 0 when the step was served without its record (SG-LIMIT-038). */
  readonly seq: number;
  readonly holdMicros: number;
  /** Served without the InstallDO's record (a degraded crisis step). */
  readonly degraded: boolean;
  /** The install's stored `crisisUntil` at the claim; 0 when the step was served without its record. */
  readonly crisisUntil: number;
}

/**
 * The durable single-use check of a later step (SG-LIMIT-028). The InstallDO decides; this isolate's
 * spent set only short-circuits a replay it has already seen. A crisis step is never refused for the DO's
 * state: when the DO is unreachable, or the lease came from a degraded admit (seq 0, no row), the spent
 * set alone dedupes it (SG-LIMIT-022).
 * @complexity time O(K) in the DO; 1 DO call, 0 for a replay this isolate already served
 */
async function claimOnce(
  deps: AdmissionDeps,
  p: LeasePayload,
  x: { readonly crisis: boolean; readonly nowMs: number },
): Promise<Result<Claim, AppError>> {
  const key = spentKey(p);
  if (deps.spent.has(key)) return err(duplicate);
  const c = await fromPromise(
    () => deps.claim(p.iid, { turnId: p.turnId, step: p.step, nowMs: x.nowMs }),
    () => installUnavailable,
  );
  if (c.ok && c.value.ok) {
    deps.spent.spend(key);
    const { seq, holdMicros, crisisUntil } = c.value;
    return ok({ seq, holdMicros, degraded: false, crisisUntil });
  }
  const refusal = notClaimed(c, x.crisis && p.seq === 0, x.crisis);
  if (refusal !== null) return err(refusal);
  // Check and record in one synchronous call, after the await: of parallel requests exactly one passes.
  // No InstallDO record means no seq of its own: 0, the "no row" marker, never an earlier step's seq.
  return deps.spent.spend(key)
    ? ok({ seq: DEGRADED.seq, holdMicros: 0, degraded: true, crisisUntil: DEGRADED.crisisUntil })
    : err(duplicate);
}

/**
 * Steps 2..n: the install-bound lease check, then the single-use claim. Crisis evidence is L0 on this step,
 * the flag signed into the lease at admission, or the install's live `crisisUntil` as the claim returns it
 * (SG-LIMIT-023). Only the first two can excuse an expired token or an unreachable InstallDO: the third
 * is known only once the claim has answered.
 * @complexity time O(token + K) space O(token); 1 DO call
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
  const known = input.crisisEvidence || (r.ok && r.value.crisis === true);
  if (refusedAsExpired(install, known)) return err(TOKEN_EXPIRED);
  if (!r.ok) return r;
  const p = r.value;
  // Claimed only now that the step is otherwise admitted, so a refused request does not spend the lease.
  const claimed = await claimOnce(deps, p, { crisis: known, nowMs: input.nowMs });
  if (!claimed.ok) return claimed;
  // An L2 `crisis` label on an earlier step renewed `crisisUntil` after this lease was signed: the claim
  // reads it, so this step and the leases it mints are crisis-evidenced too (SG-LIMIT-023).
  const crisis = known || claimed.value.crisisUntil > input.nowMs;
  const windDown = p.windDown === true;
  const flag = leaseFlags(crisis, windDown);
  const { v, iid, turnId, sessionId, stepsLeft } = p;
  const grant: LeaseGrant = { v, iid, turnId, sessionId, stepsLeft, seq: claimed.value.seq, ...flag };
  return ok({
    grant,
    nextLease: await mintNextLease(deps.cfg.hmacKey, grant, { step: input.step, nowMs: input.nowMs }),
    tier: install.tier,
    crisis,
    degraded: install.expired || claimed.value.degraded,
    windDown,
    safety: 'ok',
    holdMicros: claimed.value.holdMicros,
  });
}

/**
 * Admits one step for an install whose token `readInstallToken` has already read. The route reads the token
 * before the request body (SG-LIMIT-026) and calls this once the body is parsed; an expired token is decided
 * here, because only the body can carry the crisis evidence that excuses it (SG-LIMIT-024).
 * @complexity time O(token + K) space O(token); DO calls: 1 per step (admit on step 1, claim on later steps)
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
 * returns with `errorResponse` (no stream), except `domain/AllowanceDeferred`, which the route answers as
 * the soft landing.
 * @complexity time O(token + K) space O(token); DO calls: 1 per step
 */
export async function admitStep(deps: AdmissionDeps, input: StepInput): Promise<Result<StepGrant, AppError>> {
  const install = await readInstallToken(deps.cfg, input.authorization, input.nowMs);
  if (!install.ok) return install;
  return admitInstall(deps, input, install.value);
}
