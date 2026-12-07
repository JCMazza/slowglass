/**
 * GET /v1/challenge (owner W5; 06 §5.1; SPEC-006 SG-LIMIT-029). A stateless, identifier-free challenge for
 * the registration that follows. 0 Durable Object calls; nothing is stored and nothing is logged.
 */
import type { ChallengeResponse } from '@slowglass/contracts';
import { mintChallenge } from '../admission/index';
import { RELAY_LIMITS } from '../../config/limits';
import { json } from '../core/http';
import { passesPreFilter, tooManyRequests, type IdentityDeps } from './register';

/** @complexity time O(1) space O(1); 0 DO calls */
export async function handleChallenge(request: Request, deps: IdentityDeps): Promise<Response> {
  if (!(await passesPreFilter(request, deps, 'challenge'))) return tooManyRequests();
  const body: ChallengeResponse = {
    challenge: await mintChallenge(deps.cfg, deps.clock.now()),
    expiresInMs: RELAY_LIMITS.token.challengeTtlMs,
  };
  return json(body);
}
