/**
 * The body of POST /v1/turn (06 §5.1). The device names a RouteId, never a model ID. `sessionId` and
 * `sessionStartedAt` are HMAC-bound into the lease and the session-admission record. Steps after the
 * first carry the lease and skip admission (06 §5.3).
 */
import * as z from 'zod';
import { EpochMs, RecipientId, RouteId, SessionId, TurnId } from '../ids';
import { Continuation, Message, OperatorNote } from '../model/messages';

/**
 * Cap on the text of ONE message, in UTF-16 code units, summed over its text parts and tool-result text
 * (SPEC-005 SG-RELAY-036). It bounds the relay's whole-message L0 scan on every route, including image
 * routes whose body cap is 4 MB. 64,000 units are at most 192 KB of UTF-8, so a message at the cap still
 * fits the 256 KB body cap of a text route in any script.
 */
export const MESSAGE_TEXT_MAX_CHARS = 64_000;

function partTextChars(p: Message['parts'][number]): number {
  if (p.type === 'text') return p.text.length;
  if (p.type !== 'tool_result') return 0;
  return p.content.reduce((n, c) => n + (c.type === 'text' ? c.text.length : 0), 0);
}

/** @complexity time O(parts) space O(1) */
const messageTextChars = (m: Message): number => m.parts.reduce((n, p) => n + partTextChars(p), 0);

/** base64url HMAC token minted by the relay (lease, receipt). Opaque to the device. */
export const RelayToken = z.string().regex(/^[A-Za-z0-9_-]{16,1024}$/);
export type RelayToken = z.infer<typeof RelayToken>;

export const RelayTurnRequest = z
  .strictObject({
    route: RouteId,
    personaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    sessionId: SessionId,
    sessionStartedAt: EpochMs,
    messages: z.array(Message).min(1).max(400).readonly(),
    /** Per-user stable block (Field Notes snapshot, Temperament, House Rules), rendered with sorted keys. */
    userBlock: z.string().max(32_000).exactOptional(),
    operatorNotes: z.array(OperatorNote).max(8).readonly().exactOptional(),
    continuation: Continuation.exactOptional(),
    /** UUIDv7 idempotency key; dedupe is on (clientTurnId, step). */
    clientTurnId: TurnId,
    step: z.int().min(1).max(16),
    /**
     * Set only on step 1 of a turn the device restarted after `DuplicateTurn` / `LeaseExpired`, when it
     * carries a continuation: the turn whose stream signed that continuation (SPEC-005 SG-RELAY-033).
     */
    restartOf: TurnId.exactOptional(),
    lease: RelayToken.exactOptional(),
    prevReceipt: RelayToken.exactOptional(),
    /** Recipients the user has consented to; a fallback never reaches anyone else. */
    recipients: z.array(RecipientId).max(8).readonly(),
  })
  .readonly()
  .refine((r) => r.step === 1 || r.lease !== undefined, {
    error: 'lease required after step 1',
    path: ['lease'],
  })
  .refine((r) => r.restartOf === undefined || (r.step === 1 && r.continuation !== undefined), {
    error: 'restartOf only on step 1 with a continuation',
    path: ['restartOf'],
  })
  .refine((r) => r.messages.every((m) => messageTextChars(m) <= MESSAGE_TEXT_MAX_CHARS), {
    error: 'message text over the per-message cap',
    path: ['messages'],
  });
export type RelayTurnRequest = z.infer<typeof RelayTurnRequest>;
