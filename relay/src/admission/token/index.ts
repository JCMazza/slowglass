/**
 * Install tokens for /v1/turn (06 §5.1, §5.3 step 1; SPEC-006 SG-LIMIT-016..020; owner W5).
 *
 * The device sends `Authorization: Bearer <token>` on every /v1/turn request. The token is a relay-minted
 * HMAC token (relay/src/core/tokens.ts format) over `{v, aud, iid, tier, iat, exp}`; it lives 24 h and
 * `/v1/refresh` (W5-S1b) renews it. Verification is O(token), 0 DO calls.
 *
 * Domain separation: core `TokenDomain` has no `install` tag yet (frozen; proposed to O). Until it does,
 * install tokens are signed under a key derived from the relay key, so a lease, receipt or contSig can
 * never verify as an install token, nor the reverse.
 *
 * Dev path: in `wrangler dev` the relay key is the public dev key (relay/src/core/env.ts). Tokens signed with
 * it are accepted only when ENVIRONMENT is `dev` (SG-LIMIT-020); `mintDevInstallToken` refuses elsewhere.
 */
import * as z from 'zod';
import { InstallId } from '@slowglass/contracts';
import { err, ok, type NetworkError, type PlatformError, type Result } from '@slowglass/core';
import type { RelayConfig } from '../../core/env';
import { mintToken, verifyToken } from '../../core/tokens';

/** Session token lifetime (06 §5.1: 24 h). */
export const INSTALL_TOKEN_TTL_MS = 24 * 3_600_000;

/**
 * The public dev key from relay/src/core/env.ts (not exported there; frozen). Duplicated on purpose so the
 * gate can refuse it outside dev; `token.test.ts` fails if the two ever drift apart.
 */
export const PUBLIC_DEV_HMAC_KEY = 'slowglass-dev-only-hmac-key-public-not-a-secret';

/** Header the device sends the install token in. Credentials never travel in a URL (STANDARDS §8). */
export const INSTALL_TOKEN_HEADER = 'authorization';

export const InstallTier = z.enum(['probation', 'free', 'member']);
export type InstallTier = z.infer<typeof InstallTier>;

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

type TokenCfg = Pick<RelayConfig, 'environment' | 'hmacKey'>;

/** The audience this relay accepts. @complexity time O(1) */
export const relayAudience = (cfg: Pick<RelayConfig, 'environment'>): string =>
  `slowglass-relay:${cfg.environment}`;

/** Key for install tokens, derived from the relay key (see the header comment). */
const installKey = (hmacKey: string): string => `install-token/v1:${hmacKey}`;

const BEARER = /^Bearer ([A-Za-z0-9_-]{16,1024})$/;

/** Identity not proven (missing, malformed, forged, wrong audience, dev key outside dev). Never says why. */
const notAttested: NetworkError = { kind: 'network', code: 'AttestationFailed', status: 401 };
const expired: NetworkError = { kind: 'network', code: 'TokenExpired', status: 401 };

/** Signs an install token. Used by /v1/register and /v1/refresh (W5-S1b), the dev path and tests. */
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
  return mintToken(installKey(cfg.hmacKey), 'lease', payload);
}

/**
 * Verifies the `Authorization` header value: bearer shape, dev-key guard, HMAC + strict schema, audience,
 * then expiry (an expired token for another audience is reported as not attested, not as expired).
 * @complexity time O(token) space O(token); 0 DO calls
 */
export async function verifyInstallToken(
  cfg: TokenCfg,
  authorization: string | null,
  nowMs: number,
): Promise<Result<VerifiedInstall, NetworkError>> {
  const m = BEARER.exec(authorization ?? '');
  const token = m?.[1];
  if (token === undefined) return err(notAttested);
  if (cfg.environment !== 'dev' && cfg.hmacKey === PUBLIC_DEV_HMAC_KEY) return err(notAttested);
  const r = await verifyToken(
    { secret: installKey(cfg.hmacKey), domain: 'lease' },
    token,
    InstallTokenPayload,
  );
  if (!r.ok) return err(notAttested);
  const p = r.value;
  if (p.aud !== relayAudience(cfg)) return err(notAttested);
  if (p.exp <= nowMs) return err(expired);
  return ok({ iid: p.iid, tier: p.tier, exp: p.exp });
}

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Dev path (SG-LIMIT-020): a fresh probation install and its token, only when ENVIRONMENT is `dev`.
 * Proposed route: `POST /v1/dev/install-token` in relay/src/index.ts (frozen; see the W5-S1a PR).
 * @complexity time O(1) space O(1)
 */
export async function mintDevInstallToken(
  cfg: TokenCfg,
  nowMs: number,
): Promise<Result<{ readonly iid: InstallId; readonly token: string }, PlatformError>> {
  if (cfg.environment !== 'dev') return err({ kind: 'platform', code: 'NotSupported' });
  const iid = InstallId.parse(hex(crypto.getRandomValues(new Uint8Array(32))));
  return ok({ iid, token: await mintInstallToken(cfg, { iid, tier: 'probation', nowMs }) });
}
