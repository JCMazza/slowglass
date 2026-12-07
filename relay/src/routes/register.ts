/**
 * POST /v1/register (owner W5; 06 §5.1–§5.2; SPEC-006 SG-LIMIT-011, SG-LIMIT-029, SG-LIMIT-030).
 * Gives a new install its identity: a random anonymous install id and a 24 h install token. There is no
 * account, no sign-up and no personal data: the strict body holds the challenge and, from build #2,
 * attestation evidence; anything else is rejected, never stored.
 *
 * Registration is never refused for who the caller is. An install that cannot attest registers on the
 * probation tier (build #1: everyone). The per-address window only decides whether the install starts with
 * a full pool or the cold-start balance, so a farm gains little per extra install and a person who
 * reinstalls is never stuck. Durable Object calls: 2 (the day's registration window, the new InstallDO).
 * If either is unreachable the install still gets its token and starts cold.
 *
 * The caller's address is used only as a keyed, truncated, per-day hash (`addressKey`); it is never
 * stored or logged in the clear.
 */
import { EpochMs, RegisterRequest, type InstallTier, type RegisterResponse } from '@slowglass/contracts';
import { fromPromise, parseJsonAt, type Clock, type Logger } from '@slowglass/core';
import {
  INSTALL_TOKEN_TTL_MS,
  mintInstallToken,
  newInstallId,
  verifyAttestation,
  verifyChallenge,
} from '../admission/index';
import type { RelayConfig } from '../core/env';
import { errorResponse, json, readTextCapped } from '../core/http';
import { addressKey } from '../core/tokens';
import type { RegisterRequest as InstallRegister, RegisterResult } from '../do/install';
import type { RegistrationRequest, RegistrationResult } from '../do/spend';

/** Room for attestation evidence (W5-S2); today's body is under 200 bytes. */
const MAX_REGISTER_BYTES = 48 * 1024;
const RETRY_AFTER_S = 60;

/** What /v1/challenge, /v1/register and /v1/refresh share. */
export interface IdentityDeps {
  readonly cfg: RelayConfig;
  readonly clock: Clock;
  readonly log: Logger;
  /**
   * Best-effort flood pre-filter (the Workers Rate Limiting binding, 06 §5.3). False means "over the
   * limit". Absent, or failing, lets the request through: the binding is never what admits or refuses a
   * person for long, and its enforcement on the Free plan is unverified.
   */
  readonly preFilter?: (route: 'challenge' | 'register', key: string) => Promise<boolean>;
}

export interface RegisterDeps extends IdentityDeps {
  /** One RPC to the SpendDO named `reg:<UTC day>`. */
  readonly registration: (dayName: string, req: RegistrationRequest) => Promise<RegistrationResult>;
  /** One RPC to the new install's InstallDO. */
  readonly registerInstall: (installName: string, req: InstallRegister) => Promise<RegisterResult>;
}

const utcDay = (nowMs: number): string => new Date(nowMs).toISOString().slice(0, 10);

/** The caller's address as a per-day keyed hash. Local dev has no `CF-Connecting-IP`: one shared key. */
function callerKey(request: Request, deps: IdentityDeps): Promise<string> {
  const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
  return addressKey(deps.cfg.hmacKey, utcDay(deps.clock.now()), address);
}

/** @complexity time O(1); 0 DO calls */
export async function passesPreFilter(
  request: Request,
  deps: IdentityDeps,
  route: 'challenge' | 'register',
): Promise<boolean> {
  const check = deps.preFilter;
  if (check === undefined) return true;
  const key = await callerKey(request, deps);
  const r = await fromPromise(
    () => check(route, key),
    () => null,
  );
  return r.ok ? r.value : true;
}

/** A short, typed "try again in a minute": the device retries by itself and shows nothing. */
export function tooManyRequests(): Response {
  const res = json({ kind: 'network', code: 'HttpStatus' }, 429);
  res.headers.set('retry-after', String(RETRY_AFTER_S));
  return res;
}

/** Whether this registration starts warm. An unreachable window never blocks: it starts cold. */
async function startsWarm(request: Request, deps: RegisterDeps, nowMs: number): Promise<boolean> {
  const ipKey = await callerKey(request, deps);
  const r = await fromPromise(
    () => deps.registration(`reg:${utcDay(nowMs)}`, { ipKey, nowMs }),
    () => null,
  );
  return r.ok && r.value.warm;
}

/** Creates the install's row. If the InstallDO is unreachable, its first turn creates it cold instead. */
async function createInstall(
  deps: RegisterDeps,
  x: { readonly iid: string; readonly tier: InstallTier; readonly warm: boolean; readonly nowMs: number },
): Promise<void> {
  const { iid, ...req } = x;
  const r = await fromPromise(
    () => deps.registerInstall(iid, req),
    () => ({ kind: 'network', code: 'HttpStatus', status: 503 }) as const,
  );
  if (!r.ok) deps.log.error(r.error);
}

/** @complexity time O(body) space O(body); 2 DO calls */
export async function handleRegister(request: Request, deps: RegisterDeps): Promise<Response> {
  if (!(await passesPreFilter(request, deps, 'register'))) return tooManyRequests();
  const text = await readTextCapped(request, MAX_REGISTER_BYTES);
  if (!text.ok) return errorResponse(text.error);
  const body = parseJsonAt(RegisterRequest, text.value, 'worker-request');
  if (!body.ok) return errorResponse(body.error);
  const nowMs = deps.clock.now();
  const challenge = await verifyChallenge(deps.cfg, body.value.challenge, nowMs);
  if (!challenge.ok) return errorResponse(challenge.error);
  // The attestation hook point (W5-S2). Build #1: probation for everyone, never a refusal (SG-LIMIT-011).
  const { tier } = await verifyAttestation(body.value.attestation);
  const warm = await startsWarm(request, deps, nowMs);
  const installId = newInstallId();
  await createInstall(deps, { iid: installId, tier, warm, nowMs });
  const res: RegisterResponse = {
    installId,
    token: await mintInstallToken(deps.cfg, { iid: installId, tier, nowMs }),
    tier,
    ttlMs: INSTALL_TOKEN_TTL_MS,
    expiresAt: EpochMs.parse(nowMs + INSTALL_TOKEN_TTL_MS),
  };
  return json(res);
}
