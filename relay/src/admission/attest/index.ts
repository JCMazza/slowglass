/**
 * Relay admission `attest` (06 §5.2; SPEC-006 SG-LIMIT-011; owner W5): the registration challenge and the
 * attestation hook point.
 *
 * Build #1 (closed test) has no attestation: `verifyAttestation` puts every install on the probation tier
 * whatever it sends, and never refuses. W5-S2 replaces the body of that one function with the App Attest
 * and Play Integrity checks; the route and the device flow do not change. Evidence that has not been
 * verified must never raise a tier, so until then evidence is ignored, not trusted.
 *
 * The challenge is stateless and identifier-free: `{v, ts, n}` signed under the `challenge` token domain,
 * where `n` is 16 random bytes. It proves only that the caller fetched it within the last five minutes.
 */
import * as z from 'zod';
import type { AttestationEvidence, InstallTier } from '@slowglass/contracts';
import { err, ok, type Result, type ValidationError } from '@slowglass/core';
import { RELAY_LIMITS } from '../../../config/limits';
import type { RelayConfig } from '../../core/env';
import { mintToken, verifyToken } from '../../core/tokens';

const ChallengePayload = z.strictObject({
  v: z.literal(1),
  ts: z.int().nonnegative(),
  n: z.string().regex(/^[0-9a-f]{32}$/),
});

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** @complexity time O(1) space O(1); 0 DO calls */
export function mintChallenge(cfg: Pick<RelayConfig, 'hmacKey'>, nowMs: number): Promise<string> {
  const n = hex(crypto.getRandomValues(new Uint8Array(16)));
  return mintToken(cfg.hmacKey, 'challenge', { v: 1, ts: nowMs, n });
}

const challengeRejected: ValidationError = {
  kind: 'validation',
  code: 'SchemaMismatch',
  boundary: 'worker-request',
  paths: ['challenge'],
};

/**
 * A challenge is good when this relay signed it and it is at most `challengeTtlMs` old (and not from the
 * future beyond the same margin).
 * @complexity time O(token) space O(token); 0 DO calls
 */
export async function verifyChallenge(
  cfg: Pick<RelayConfig, 'hmacKey'>,
  challenge: string,
  nowMs: number,
): Promise<Result<undefined, ValidationError>> {
  const r = await verifyToken({ secret: cfg.hmacKey, domain: 'challenge' }, challenge, ChallengePayload);
  if (!r.ok) return err(challengeRejected);
  const age = nowMs - r.value.ts;
  const ttl = RELAY_LIMITS.token.challengeTtlMs;
  return age > ttl || age < -ttl ? err(challengeRejected) : ok(undefined);
}

export interface AttestationVerdict {
  /** Whether the platform vouched for the install. Always false until W5-S2. */
  readonly attested: boolean;
  /** The tier the install registers on. An install that cannot attest is on probation, never refused. */
  readonly tier: InstallTier;
  /** Whether the request carried evidence at all (a content-free fact, for W5-S2's rollout metrics). */
  readonly evidenceSeen: boolean;
}

/**
 * THE ATTESTATION HOOK POINT (W5-S2). Build #1: probation for everyone (06 §5.2, §11.4 step 5).
 * @complexity time O(1) until W5-S2; then O(chain), once per install
 */
export function verifyAttestation(evidence: AttestationEvidence | undefined): Promise<AttestationVerdict> {
  // Evidence, when a device sends any, is shape-checked at the route and deliberately not trusted yet.
  return Promise.resolve({ attested: false, tier: 'probation', evidenceSeen: evidence !== undefined });
}
