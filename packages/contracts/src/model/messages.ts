/**
 * Message and part shapes shared by the model port (packages/core/src/ports/model.ts) and the relay
 * request (06 §4.2). Only 'user' and 'assistant' roles exist: system-level text is never device-supplied,
 * and a request carrying 'system' or 'operator' fails to parse (→ InvalidRequest).
 */
import * as z from 'zod';
import { ModelKey, ProviderKind } from '../ids';

export const ImageMediaType = z.enum(['image/jpeg', 'image/png', 'image/webp']);

export const TextPart = z.strictObject({ type: z.literal('text'), text: z.string() }).readonly();
/** EXIF stripped on the device; base64 in the JSON contract. */
export const ImagePart = z
  .strictObject({
    type: z.literal('image'),
    mediaType: ImageMediaType,
    dataB64: z.base64(),
    longEdgePx: z.int().positive(),
    widthPx: z.int().positive(),
    heightPx: z.int().positive(),
  })
  .readonly();
/** Replaces an image in replayed history at the next session boundary. */
export const ImageRefPart = z
  .strictObject({
    type: z.literal('image_ref'),
    imageRef: z.string().min(1).max(128),
    caption: z.string().max(500),
  })
  .readonly();
export const ToolCallPart = z
  .strictObject({
    type: z.literal('tool_call'),
    id: z.string().min(1).max(128),
    name: z.string().min(1).max(64),
    args: z.unknown(),
  })
  .readonly();
/** Tool results carry text or image references only (non-recursive on purpose: bounded parse cost). */
export const ToolResultPart = z
  .strictObject({
    type: z.literal('tool_result'),
    callId: z.string().min(1).max(128),
    content: z.array(z.discriminatedUnion('type', [TextPart, ImageRefPart])).readonly(),
    isError: z.boolean(),
  })
  .readonly();
/** Opaque reasoning block; replayed verbatim to the same model only. */
export const ReasoningPart = z
  .strictObject({
    type: z.literal('reasoning'),
    provider: ProviderKind,
    modelKey: ModelKey,
    opaque: z.unknown(),
  })
  .readonly();

export const Part = z.discriminatedUnion('type', [
  TextPart,
  ImagePart,
  ImageRefPart,
  ToolCallPart,
  ToolResultPart,
  ReasoningPart,
]);
export type Part = z.infer<typeof Part>;
export type ReasoningPart = z.infer<typeof ReasoningPart>;

export const MessageRole = z.enum(['user', 'assistant']);
export type MessageRole = z.infer<typeof MessageRole>;
export const Message = z
  .strictObject({ role: MessageRole, parts: z.array(Part).min(1).readonly() })
  .readonly();
export type Message = z.infer<typeof Message>;

/** System-level notes the relay renders from versioned templates; the device sends only the enum. */
export const OperatorNote = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('ai_disclosure'), at: z.int().nonnegative() }).readonly(),
  z.strictObject({ kind: z.literal('session_wind_down') }).readonly(),
  z.strictObject({ kind: z.literal('local_time'), isoLocal: z.iso.datetime({ local: true }) }).readonly(),
]);
export type OperatorNote = z.infer<typeof OperatorNote>;

export const ToolChoice = z.union([
  z.enum(['auto', 'none', 'required']),
  z.strictObject({ name: z.string().min(1).max(64) }).readonly(),
]);
export type ToolChoice = z.infer<typeof ToolChoice>;

export const FinishReason = z.enum(['stop', 'length', 'tool_calls', 'refusal', 'content_filter', 'other']);
export type FinishReason = z.infer<typeof FinishReason>;

/** "Finish his thought": accepted only with a relay-issued signature (06 §4.2). */
export const Continuation = z
  .strictObject({ partialText: z.string().max(4000), contSig: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/) })
  .readonly();
export type Continuation = z.infer<typeof Continuation>;
