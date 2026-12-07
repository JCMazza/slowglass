/**
 * POST /v1/register (owner W5; 06 §5.1–§5.2; SPEC-006 SG-LIMIT-011, SG-LIMIT-029, SG-LIMIT-030).
 * Gives a new install its identity: a random anonymous install id and a 24 h install token. There is no
 * account, no sign-up and no personal data: the strict body holds the challenge and, from build #2,
 * attestation evidence; anything else is rejected, never stored.
 *
 * Registration is never refused for who the caller is. An install that cannot attest registers on the
 * probation tier (build #1: everyone). The per-address window only decides whether the install starts with
 * a full pool or the cold-start balance, so a farm gains little per extra install and a person who
 * reinstalls is never stuck. Durable Object calls: 2 (the day's registration window, the new InstallDO),
 * and one more in the first `windowMs` of a UTC day, to read the window that began before midnight.
 * If any is unreachable the install still gets its token and starts cold.
 *
 * The caller's address is used only as a keyed, truncated, per-day hash (`addressKey`) of its network
 * block (`addressBlock`: an IPv6 address counts as its /64, the least a provider hands one customer); it
 * is never stored or logged in the clear.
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
import { DAY_MS, RELAY_LIMITS } from '../../config/limits';
import type { RelayConfig } from '../core/env';
import { errorResponse, json, readTextCapped } from '../core/http';
import { addressKey } from '../core/tokens';
import type { RegisterRequest as InstallRegister, RegisterResult } from '../do/install';
import type { RegistrationRequest, RegistrationResult, WindowCount } from '../do/spend';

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
  /** One read-only RPC to the SpendDO of the day before: the caller's window that began before midnight. */
  readonly windowCount: (dayName: string, req: RegistrationRequest) => Promise<WindowCount>;
  /** One RPC to the new install's InstallDO. */
  readonly registerInstall: (installName: string, req: InstallRegister) => Promise<RegisterResult>;
}

const utcDay = (nowMs: number): string => new Date(nowMs).toISOString().slice(0, 10);

const IPV4_MAPPED = /^(?:::ffff:|0:0:0:0:0:ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/;

/**
 * The network block an address is counted under (SG-LIMIT-030). One customer holds a whole IPv6 /64 (or
 * more), so every address in it is one caller: the key is the first four groups, written one way. An IPv4
 * address, also when IPv4-mapped, is its own block. Anything else is used as it is.
 * @complexity time O(1): at most 8 groups
 */
export function addressBlock(address: string): string {
  const a = (address.trim().toLowerCase().split('%')[0] ?? '').replace(/^\[|\]$/g, '');
  if (!a.includes(':')) return a;
  const mapped = IPV4_MAPPED.exec(a)?.[1];
  if (mapped !== undefined) return mapped;
  const [head = '', tail] = a.split('::');
  const left = head === '' ? [] : head.split(':');
  const right = tail === undefined || tail === '' ? [] : tail.split(':');
  // A dotted IPv4 tail stands for two groups.
  const rightGroups = right.reduce((n, g) => n + (g.includes('.') ? 2 : 1), 0);
  const fill = tail === undefined ? 0 : Math.max(0, 8 - left.length - rightGroups);
  const groups = [...left, ...Array.from({ length: fill }, () => '0'), ...right];
  const prefix = [0, 1, 2, 3].map((i) => (groups[i] ?? '0').replace(/^0+(?=.)/, ''));
  return `${prefix.join(':')}::/64`;
}

/**
 * The caller's network block as a keyed hash for `day`. Local dev has no `CF-Connecting-IP`: one shared key.
 */
function callerKey(request: Request, deps: IdentityDeps, day: string): Promise<string> {
  const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
  return addressKey(deps.cfg.hmacKey, day, addressBlock(address));
}

/** @complexity time O(1); 0 DO calls */
export async function passesPreFilter(
  request: Request,
  deps: IdentityDeps,
  route: 'challenge' | 'register',
): Promise<boolean> {
  const check = deps.preFilter;
  if (check === undefined) return true;
  const key = await callerKey(request, deps, utcDay(deps.clock.now()));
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

/**
 * What the caller registered in a window that began before midnight and is still running. The window's
 * instance and key are per UTC day, so in the first `windowMs` of a day the day before is read as well
 * (SG-LIMIT-030). If it cannot be reached, nothing is carried: the window never blocks.
 * @complexity time O(1); 1 DO call in the first `windowMs` of a UTC day, else 0
 */
async function carriedOver(request: Request, deps: RegisterDeps, nowMs: number): Promise<number> {
  const { windowMs } = RELAY_LIMITS.registration;
  if (nowMs % DAY_MS >= windowMs) return 0;
  const before = utcDay(nowMs - windowMs);
  const ipKey = await callerKey(request, deps, before);
  const r = await fromPromise(
    () => deps.windowCount(`reg:${before}`, { ipKey, nowMs }),
    () => null,
  );
  return r.ok ? r.value.count : 0;
}

/** Whether this registration starts warm. An unreachable window never blocks: it starts cold. */
async function startsWarm(request: Request, deps: RegisterDeps, nowMs: number): Promise<boolean> {
  const day = utcDay(nowMs);
  const ipKey = await callerKey(request, deps, day);
  const carried = await carriedOver(request, deps, nowMs);
  const r = await fromPromise(
    () => deps.registration(`reg:${day}`, { ipKey, nowMs, carried }),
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

/** @complexity time O(body) space O(body); 2 DO calls (3 in the first `windowMs` of a UTC day) */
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
