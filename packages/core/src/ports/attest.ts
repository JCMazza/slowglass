/**
 * Attestor port (06 §5.2): App Attest (iOS) / Play Integrity standard requests (Android) via
 * @expo/app-integrity (W5). Unattestable devices get the probation tier; they are never refused.
 */
import type { AsyncResult } from '../result';
import type { NetworkError, PlatformError } from '../errors/taxonomy';

export type AttestationEvidence =
  | { readonly platform: 'ios'; readonly keyId: string; readonly attestationB64: string }
  | { readonly platform: 'android'; readonly integrityToken: string }
  | { readonly platform: 'none' };

export interface Attestor {
  /** Key generation is local and identifier-free; it may run before consent (S2). */
  prepare(): AsyncResult<undefined, PlatformError>;
  /** `requestHashB64` = SHA-256(iid‖challenge) on Android. */
  attest(
    challenge: string,
    requestHashB64: string,
  ): AsyncResult<AttestationEvidence, PlatformError | NetworkError>;
  /** iOS per-request assertion (local signing, no Apple call). */
  assert(clientDataHashB64: string): AsyncResult<string | null, PlatformError>;
}
