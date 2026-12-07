/**
 * POST /v1/refresh (owner W5; 06 §5.1; SPEC-006 SG-LIMIT-031, SG-LIMIT-032). A new 24 h install token for
 * the same install, with no user action and no body. The caller proves the install with the token it has:
 *   - genuine and still valid, or expired by no more than `refreshWindowMs` → a new token;
 *   - missing, malformed, forged, for another audience, or expired for longer → `AttestationFailed` (401):
 *     the device registers again, silently;
 *   - an install the relay no longer knows (its row was deleted after the retention period, or by
 *     forget-device) → `AttestationFailed` (401), so a deleted install can never be revived by its token.
 * One InstallDO call. If the InstallDO is unreachable the answer is 503 and the device keeps its token.
 */
import { EpochMs, INSTALL_TOKEN_HEADER, type RefreshResponse } from '@slowglass/contracts';
import { fromPromise, type AppError } from '@slowglass/core';
import { RELAY_LIMITS } from '../../config/limits';
import { INSTALL_TOKEN_TTL_MS, mintInstallToken, readInstallToken } from '../admission/index';
import { errorResponse, json } from '../core/http';
import type { RefreshResult } from '../do/install';
import type { IdentityDeps } from './register';

export interface RefreshDeps extends IdentityDeps {
  /** One RPC to the InstallDO named by the verified install id. */
  readonly refreshInstall: (installName: string, req: { readonly nowMs: number }) => Promise<RefreshResult>;
}

const notAttested: AppError = { kind: 'network', code: 'AttestationFailed', status: 401 };
const unavailable: AppError = { kind: 'network', code: 'HttpStatus', status: 503 };

/** @complexity time O(token) space O(token); 1 DO call */
export async function handleRefresh(request: Request, deps: RefreshDeps): Promise<Response> {
  const nowMs = deps.clock.now();
  const install = await readInstallToken(deps.cfg, request.headers.get(INSTALL_TOKEN_HEADER), nowMs);
  if (!install.ok) return errorResponse(install.error);
  const { iid, exp } = install.value;
  if (nowMs - exp > RELAY_LIMITS.token.refreshWindowMs) return errorResponse(notAttested);
  const known = await fromPromise(
    () => deps.refreshInstall(iid, { nowMs }),
    () => unavailable,
  );
  if (!known.ok) return errorResponse(known.error);
  if (!known.value.known) return errorResponse(notAttested);
  const { tier } = known.value;
  const res: RefreshResponse = {
    token: await mintInstallToken(deps.cfg, { iid, tier, nowMs }),
    tier,
    ttlMs: INSTALL_TOKEN_TTL_MS,
    expiresAt: EpochMs.parse(nowMs + INSTALL_TOKEN_TTL_MS),
  };
  return json(res);
}
