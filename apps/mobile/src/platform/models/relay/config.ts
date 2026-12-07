/**
 * Config and injected dependencies of the device `relay` model adapter. The composition root supplies them
 * (expo/fetch for streaming bodies, the chat session clock, the chat feature's frame observer).
 */
import * as z from 'zod';
import type { EpochMs, SessionId, SseFrame, TurnId } from '@slowglass/contracts';

export const RelayConfig = z.strictObject({
  /** Relay origin, e.g. https://relay.slowglass.app (dev: http://10.0.2.2:8793 from the emulator). */
  origin: z.url({ protocol: /^https?$/ }),
  /** The persona artifact version this build speaks (relay/src/persona). */
  personaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
});
export type RelayConfig = z.infer<typeof RelayConfig>;

/** The slice of a WinterCG Response the adapter reads. */
export interface FetchResponseLike {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  readonly body: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
}

export interface FetchInit {
  readonly method: 'POST';
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly signal: AbortSignal;
}

/** `expo/fetch` in the app (its body is a ReadableStream on Android and iOS); a fake in tests. */
export type FetchLike = (url: string, init: FetchInit) => Promise<FetchResponseLike>;

export interface RelaySession {
  readonly sessionId: SessionId;
  readonly sessionStartedAt: EpochMs;
}

export interface RelayDeps {
  readonly fetch: FetchLike;
  /** The current chat session (SPEC-006: a session starts after ≥ 30 min of quiet). */
  readonly session: () => RelaySession;
  /**
   * Every decoded frame of a turn, for what the ModelEvent union cannot carry: `safety` (show the crisis
   * card), `quota` (ink level), `mood`, `replace`, and the `contSig` on `done` / `error` that the outbox
   * needs to send a continuation. Called synchronously, before the matching events are yielded.
   */
  readonly observe?: (turnId: TurnId, frame: SseFrame) => void;
}
