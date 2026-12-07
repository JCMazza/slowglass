/**
 * Escalation-bound continuation signatures (owner W3; SPEC-005 SG-RELAY-041..043). A continuation of an
 * escalated turn is signed over `turnId ‖ "#sensitive"` instead of `turnId`, with the relay's existing
 * contSig HMAC (relay/src/core/tokens.ts, 'cont' domain). The wire format does not change (43 base64url
 * characters), so no contract or device change is needed, and:
 * - a continued or restarted turn whose signature verifies as escalated is served on `chat.sensitive`;
 * - the device holds only the signature the relay issued, so it cannot produce a plain signature for the
 *   same text and drop the turn back to `chat.everyday`;
 * - the two inputs never collide: a UUID turn id never contains '#', and they differ in length.
 * @complexity time O(partialText) per sign; verify tries the escalated form first, so a plain signature
 * costs two HMAC verifies (≤ 0.2 ms, BENCH-RELAY-HMAC)
 */
import { contSig, verifyContSig } from '../core/tokens';

const ESCALATED = '#sensitive';

/** Signs a continuation for `turnId`, binding the turn's escalation state. */
export const signContinuation = (
  key: string,
  turnId: string,
  x: { readonly partialText: string; readonly escalated: boolean },
): Promise<string> => contSig(key, x.escalated ? `${turnId}${ESCALATED}` : turnId, x.partialText);

export type ContinuationCheck =
  { readonly valid: false } | { readonly valid: true; readonly escalated: boolean };

/** Verifies a device continuation against `turnId` (the turn that streamed it, or `restartOf`). */
export async function verifyContinuation(
  key: string,
  turnId: string,
  c: { readonly partialText: string; readonly contSig: string },
): Promise<ContinuationCheck> {
  if (await verifyContSig(key, `${turnId}${ESCALATED}`, c)) return { valid: true, escalated: true };
  return (await verifyContSig(key, turnId, c)) ? { valid: true, escalated: false } : { valid: false };
}
