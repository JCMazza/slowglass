/**
 * Chat-turn state (SPEC-025 §6.1 and §6.2.1, folded into contracts v0 by M0). One state per
 * `client_turn_id`; the variant is persisted as `outbox.turn_state` + `state_json` and is validated with
 * this schema on write. No content: lengths, sequence numbers, timestamps and reasons only.
 * The transition function lives with the chat feature (exhaustive over the §6.2.1 diagram); this file is
 * the shared shape. `validating` (SPEC-023) is deliberately not a state.
 */
import * as z from 'zod';
import { EpochMs, SupportRef } from '../ids';
import { FinishReason } from '../model/messages';

/** Why a committed letter waits for the network (chat lane). */
export const WaitWhy = z.enum(['offline', 'portal', 'relay-unreachable', 'service-busy']);
export type WaitWhy = z.infer<typeof WaitWhy>;

/** Why a letter is held by config, consent or quota (not by the network). */
export const HoldWhy = z.enum(['dozing', 'letters-mode', 'update-required', 'consent-needed', 'quota']);
export type HoldWhy = z.infer<typeof HoldWhy>;

/** Mirrors core's `ErrorKind` (core asserts the two stay equal at compile time). */
export const TurnErrorKind = z.enum([
  'validation',
  'storage',
  'network',
  'provider',
  'platform',
  'consent',
  'safety',
  'domain',
  'cancelled',
]);
export type TurnErrorKind = z.infer<typeof TurnErrorKind>;

/** Mirrors core's `CancelReason` (asserted equal in core). */
export const TurnCancelReason = z.enum(['user', 'unmount', 'superseded', 'timeout', 'background']);
export type TurnCancelReason = z.infer<typeof TurnCancelReason>;

const Attempt = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const Count = z.int().nonnegative();

export const TurnState = z.discriminatedUnion('s', [
  z.strictObject({ s: z.literal('queued') }),
  z.strictObject({ s: z.literal('waiting-for-network'), why: WaitWhy, since: EpochMs }),
  /** `retryAt` only from a signed source (SPEC-025 §6.7.5). */
  z.strictObject({ s: z.literal('held'), why: HoldWhy, retryAt: EpochMs.exactOptional() }),
  z.strictObject({ s: z.literal('sending'), attempt: Attempt, startedAt: EpochMs }),
  z.strictObject({ s: z.literal('streaming'), shownChars: Count, ckptSeq: Count, lastFrameAt: EpochMs }),
  z.strictObject({ s: z.literal('continuing'), fromSeq: Count, attempt: Attempt }),
  z.strictObject({ s: z.literal('partial'), ckptSeq: Count, why: z.enum(['offline', 'expired', 'gave-up']) }),
  z.strictObject({ s: z.literal('complete'), finish: FinishReason }),
  /** Not auto-retryable; "Try again" makes a new client_turn_id. `code` is a taxonomy code, never text. */
  z.strictObject({
    s: z.literal('failed'),
    kind: TurnErrorKind,
    code: z.string().regex(/^[A-Za-z]{1,40}$/),
    ref: SupportRef,
  }),
  z.strictObject({ s: z.literal('cancelled'), reason: TurnCancelReason }),
]);
export type TurnState = z.infer<typeof TurnState>;
export type TurnStateName = TurnState['s'];

export const TURN_STATE_NAMES = [
  'queued',
  'waiting-for-network',
  'held',
  'sending',
  'streaming',
  'continuing',
  'partial',
  'complete',
  'failed',
  'cancelled',
] as const satisfies readonly TurnStateName[];
