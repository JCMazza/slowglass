/**
 * The body of POST /v1/turn (06 §5.1). The device names a RouteId, never a model ID. `sessionId` and
 * `sessionStartedAt` are HMAC-bound into the lease and the session-admission record. Steps after the
 * first carry the lease and skip admission (06 §5.3).
 */
import * as z from 'zod';
import { EpochMs, RecipientId, RouteId, SessionId, TurnId } from '../ids';
import { Continuation, Message, OperatorNote } from '../model/messages';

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
    lease: RelayToken.exactOptional(),
    prevReceipt: RelayToken.exactOptional(),
    /** Recipients the user has consented to; a fallback never reaches anyone else. */
    recipients: z.array(RecipientId).max(8).readonly(),
  })
  .readonly()
  .refine((r) => r.step === 1 || r.lease !== undefined, {
    error: 'lease required after step 1',
    path: ['lease'],
  });
export type RelayTurnRequest = z.infer<typeof RelayTurnRequest>;
