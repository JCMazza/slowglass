/**
 * Install tokens for /v1/turn (06 §5.1, §5.3 step 1; SPEC-006 SG-LIMIT-016..020; owner W5).
 *
 * The device sends `Authorization: Bearer <token>` on every /v1/turn request. The token is a relay-minted
 * HMAC token (relay/src/core/tokens.ts format) over `{v, aud, iid, tier, iat, exp}`; it lives 24 h and
 * `/v1/refresh` renews it. Verification is O(token), 0 DO calls.
 *
 * Domain separation: install tokens are signed under the `install` token domain, so a lease, receipt or
 * contSig can never verify as an install token, nor the reverse.
 *
 * Expiry is reported, not hidden: `readInstallToken` returns a genuine but expired token as
 * `expired: true`, because a turn with relay crisis evidence is still admitted on it (SG-LIMIT-024).
 * `verifyInstallToken` is the strict form (expired → TokenExpired).
 *
 * Dev path: in `wrangler dev` the relay key is the public dev key (relay/src/core/env.ts). Tokens signed with
 * it are accepted only when ENVIRONMENT is `dev` (SG-LIMIT-020); `mintDevInstallToken` refuses elsewhere.
 */
import * as z from 'zod';
import { INSTALL_TOKEN_SCHEME, InstallId, InstallTier } from '@slowglass/contracts';
import { err, ok, type NetworkError, type PlatformError, type Result } from '@slowglass/core';
import { RELAY_LIMITS } from '../../../config/limits';
import { DEV_HMAC_KEY, type RelayConfig } from '../../core/env';
import { mintToken, verifyToken } from '../../core/tokens';

/** Header the device sends the install token in (frozen contract). Credentials never travel in a URL. */
export { INSTALL_TOKEN_HEADER } from '@slowglass/contracts';

/** Session token lifetime (06 §5.1: 24 h). */
export const INSTALL_TOKEN_TTL_MS = RELAY_LIMITS.token.ttlMs;

export { InstallTier };

export const InstallTokenPayload = z.strictObject({
  v: z.literal(1),
  /** `slowglass-relay:<ENVIRONMENT>`: a dev or test token never works on another relay. */
  aud: z.string().min(1).max(64),
  iid: InstallId,
  tier: InstallTier,
  iat: z.int().nonnegative(),
  exp: z.int().nonnegative(),
});
export type InstallTokenPayload = z.infer<typeof InstallTokenPayload>;

/** What a verified token proves: the install and its tier. */
export interface VerifiedInstall {
  readonly iid: InstallId;
  readonly tier: InstallTier;
  readonly exp: number;
}

/** A token whose HMAC and audience are valid; `expired` says whether its lifetime has passed. */
export interface ReadInstall extends VerifiedInstall {
  readonly expired: boolean;
}

type TokenCfg = Pick<RelayConfig, 'environment' | 'hmacKey'>;

/** The audience this relay accepts. @complexity time O(1) */
export const relayAudience = (cfg: Pick<RelayConfig, 'environment'>): string =>
  `slowglass-relay:${cfg.environment}`;

const BEARER = new RegExp(`^${INSTALL_TOKEN_SCHEME} ([A-Za-z0-9_-]{16,1024})$`);

/** Identity not proven (missing, malformed, forged, wrong audience, dev key outside dev). Never says why. */
const notAttested: NetworkError = { kind: 'network', code: 'AttestationFailed', status: 401 };
/** A genuine token past its lifetime: the device refreshes silently (ATT-02). */
export const TOKEN_EXPIRED: NetworkError = { kind: 'network', code: 'TokenExpired', status: 401 };

/** Signs an install token. Used by /v1/register, /v1/refresh, the dev path and tests. */
export function mintInstallToken(
  cfg: TokenCfg,
  p: { readonly iid: InstallId; readonly tier: InstallTier; readonly nowMs: number; readonly ttlMs?: number },
): Promise<string> {
  const payload: InstallTokenPayload = {
    v: 1,
    aud: relayAudience(cfg),
    iid: p.iid,
    tier: p.tier,
    iat: p.nowMs,
    exp: p.nowMs + (p.ttlMs ?? INSTALL_TOKEN_TTL_MS),
  };
  return mintToken(cfg.hmacKey, 'install', payload);
}

/**
 * Reads the `Authorization` header value: bearer shape, dev-key guard, HMAC + strict schema, then audience.
 * Missing, malformed, forged and wrong-audience tokens are `AttestationFailed`; a genuine token is returned
 * with `expired` set from its lifetime (expiry is exclusive), for the gate to decide (SG-LIMIT-018/024).
 * @complexity time O(token) space O(token); 0 DO calls
 */
export async function readInstallToken(
  cfg: TokenCfg,
  authorization: string | null,
  nowMs: number,
): Promise<Result<ReadInstall, NetworkError>> {
  const m = BEARER.exec(authorization ?? '');
  const token = m?.[1];
  if (token === undefined) return err(notAttested);
  if (cfg.environment !== 'dev' && cfg.hmacKey === DEV_HMAC_KEY) return err(notAttested);
  const r = await verifyToken({ secret: cfg.hmacKey, domain: 'install' }, token, InstallTokenPayload);
  if (!r.ok) return err(notAttested);
  const p = r.value;
  if (p.aud !== relayAudience(cfg)) return err(notAttested);
  return ok({ iid: p.iid, tier: p.tier, exp: p.exp, expired: p.exp <= nowMs });
}

/**
 * The strict form: an expired token is `TokenExpired` (an expired token for another audience is reported
 * as not attested, not as expired).
 * @complexity time O(token) space O(token); 0 DO calls
 */
export async function verifyInstallToken(
  cfg: TokenCfg,
  authorization: string | null,
  nowMs: number,
): Promise<Result<VerifiedInstall, NetworkError>> {
  const r = await readInstallToken(cfg, authorization, nowMs);
  if (!r.ok) return r;
  if (r.value.expired) return err(TOKEN_EXPIRED);
  return ok({ iid: r.value.iid, tier: r.value.tier, exp: r.value.exp });
}

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * A new anonymous install id: 32 bytes from the platform CSPRNG, as 64 hex characters. It is derived from
 * nothing about the person or the phone. (From build #2 it is SHA-256 of the attested public key.)
 * @complexity time O(1) space O(1)
 */
export const newInstallId = (): InstallId => InstallId.parse(hex(crypto.getRandomValues(new Uint8Array(32))));

/**
 * Dev path (SG-LIMIT-020): a fresh probation install and its token, only when ENVIRONMENT is `dev`.
 * Route: `POST /v1/dev/install-token` in relay/src/index.ts, which also requires a loopback host
 * (SPEC-005 SG-RELAY-038).
 * @complexity time O(1) space O(1)
 */
export async function mintDevInstallToken(
  cfg: TokenCfg,
  nowMs: number,
): Promise<Result<{ readonly iid: InstallId; readonly token: string }, PlatformError>> {
  if (cfg.environment !== 'dev') return err({ kind: 'platform', code: 'NotSupported' });
  const iid = newInstallId();
  return ok({ iid, token: await mintInstallToken(cfg, { iid, tier: 'probation', nowMs }) });
}
