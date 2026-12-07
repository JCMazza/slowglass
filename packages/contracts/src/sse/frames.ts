/**
 * The Slowglass SSE union emitted by POST /v1/turn (06 §5.1, §5.3, §5.5).
 * - `meta` carries the lease for the next step; `quota` carries the signed, seq-numbered receipt;
 *   `done` and `error` carry `contSig` so the device can send a signed continuation.
 * - `replace` follows only a refusal or an output-safety intervention, never a mid-stream error.
 * - Unknown frame types are skipped (old apps keep working against newer relays).
 */
import * as z from 'zod';
import { ModelKey, TurnId } from '../ids';
import { FinishReason } from '../model/messages';
import { RelayToken } from '../relay/turn-request';

const ContSig = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/);

export const MetaFrame = z
  .strictObject({
    type: z.literal('meta'),
    turnId: TurnId,
    step: z.int().min(1).max(16),
    servedBy: z.strictObject({ modelKey: ModelKey, serverFallback: z.boolean() }).readonly(),
    lease: RelayToken,
    stepsLeft: z.int().min(0).max(16),
  })
  .readonly();
/** v0 mood set (W1 rig moods); adding a mood is a contracts change. */
export const MoodFrame = z
  .strictObject({
    type: z.literal('mood'),
    mood: z.enum(['calm', 'warm', 'wry', 'thoughtful', 'concerned', 'sleepy']),
  })
  .readonly();
export const DeltaFrame = z
  .strictObject({ type: z.literal('delta'), text: z.string().min(1).max(8192) })
  .readonly();
export const ToolCallFrame = z
  .strictObject({
    type: z.literal('tool_call'),
    id: z.string().min(1).max(128),
    name: z.string().min(1).max(64),
    args: z.unknown(),
  })
  .readonly();
export const SafetyFrame = z
  .strictObject({
    type: z.literal('safety'),
    level: z.enum(['none', 'concern', 'crisis']),
    source: z.enum(['relay-l0', 'relay-l2', 'output-check']),
    showCrisisCard: z.boolean(),
  })
  .readonly();
export const ReplaceFrame = z
  .strictObject({
    type: z.literal('replace'),
    reason: z.enum(['refusal', 'output-safety']),
    text: z.string().max(8192),
  })
  .readonly();
export const QuotaFrame = z
  .strictObject({
    type: z.literal('quota'),
    seq: z.int().nonnegative(),
    receipt: RelayToken,
    /** Ink-well level for the Free tier (0..1), shown without an extra request. Absent for members. */
    ink: z.number().min(-10).max(1).exactOptional(),
  })
  .readonly();
export const UsageFrame = z
  .strictObject({
    type: z.literal('usage'),
    input: z.int().nonnegative(),
    output: z.int().nonnegative(),
    cacheRead: z.int().nonnegative(),
    cacheWrite: z.int().nonnegative(),
  })
  .readonly();
export const DoneFrame = z
  .strictObject({ type: z.literal('done'), finishReason: FinishReason, contSig: ContSig })
  .readonly();
/** Errors are `{kind, code}` from the taxonomy, never a message. StreamDropped carries partialChars + contSig. */
export const ErrorFrame = z
  .strictObject({
    type: z.literal('error'),
    kind: z.enum(['validation', 'network', 'provider', 'consent', 'safety', 'domain']),
    code: z.string().regex(/^[A-Za-z]{2,40}$/),
    afterFirstToken: z.boolean(),
    retryAfterMs: z.int().nonnegative().exactOptional(),
    partialChars: z.int().nonnegative().exactOptional(),
    contSig: ContSig.exactOptional(),
  })
  .readonly();

export const SseFrame = z.discriminatedUnion('type', [
  MetaFrame,
  MoodFrame,
  DeltaFrame,
  ToolCallFrame,
  SafetyFrame,
  ReplaceFrame,
  QuotaFrame,
  UsageFrame,
  DoneFrame,
  ErrorFrame,
]);
export type SseFrame = z.infer<typeof SseFrame>;
export type SseFrameType = SseFrame['type'];
export const SSE_FRAME_TYPES = [
  'meta',
  'mood',
  'delta',
  'tool_call',
  'safety',
  'replace',
  'quota',
  'usage',
  'done',
  'error',
] as const satisfies readonly SseFrameType[];

/** Result of decoding one SSE `data:` payload. Contracts depend on zod only, so this is not core's Result. */
export type FrameDecode =
  | { readonly kind: 'frame'; readonly frame: SseFrame }
  | { readonly kind: 'unknown'; readonly type: string }
  | { readonly kind: 'invalid'; readonly paths: readonly string[] };

const KNOWN: ReadonlySet<string> = new Set(SSE_FRAME_TYPES);
const Envelope = z.looseObject({ type: z.string().min(1).max(40) });

/**
 * Classify an already-JSON-parsed frame. Unknown `type` → skipped, never fatal. Errors carry paths only.
 * @complexity time O(frame size) space O(1) beyond the parsed output
 */
export function decodeFrame(input: unknown): FrameDecode {
  const env = Envelope.safeParse(input);
  if (!env.success) return { kind: 'invalid', paths: env.error.issues.map((i) => i.path.join('.')) };
  if (!KNOWN.has(env.data.type)) return { kind: 'unknown', type: env.data.type };
  const r = SseFrame.safeParse(input);
  return r.success
    ? { kind: 'frame', frame: r.data }
    : { kind: 'invalid', paths: r.error.issues.map((i) => i.path.join('.')) };
}
