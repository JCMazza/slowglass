/**
 * Chat-turn state types, v0.
 *
 * TODO(guardrails-spec): docs/specs/connectivity-and-errors.md and docs/specs/guardrails-and-grounding.md
 * did not exist when contracts v0 was cut (M0, 2026-12-06). These are typed stubs that encode only what
 * 06 §5.5 and STANDARDS §4 already make normative: typed text is never lost, a mid-stream failure keeps
 * the shown text and continues with a signed continuation (no `replace`), and offline turns wait in the
 * outbox ("letter later"). Replace with the spec's state table when it lands (contracts PR).
 */
import type { SseFrameType } from '../sse/frames';

export type ChatTurnState =
  | { readonly s: 'draft' }
  /** In the outbox: offline, relay unavailable (1027) or shed. The draft text is kept. */
  | { readonly s: 'queued'; readonly reason: 'offline' | 'unavailable' | 'shed' }
  | { readonly s: 'sending'; readonly attempt: number }
  | { readonly s: 'streaming'; readonly shownChars: number }
  /** StreamDropped after the first token: shown text kept, the outbox sends the signed continuation. */
  | { readonly s: 'continuing'; readonly shownChars: number }
  | { readonly s: 'checking' } // TODO(guardrails-spec): output validation / claim check before ink
  | { readonly s: 'done' }
  | { readonly s: 'failed'; readonly errorCopyKey: `errors.${string}`; readonly draftKept: true };

export type ChatTurnEvent =
  | { readonly e: 'send' }
  | { readonly e: 'offline' }
  | { readonly e: 'online' }
  | { readonly e: 'frame'; readonly frame: SseFrameType }
  | { readonly e: 'stream_dropped'; readonly partialChars: number }
  | { readonly e: 'failed'; readonly errorCopyKey: `errors.${string}` }
  | { readonly e: 'cancel' };

export type ChatTurnStateName = ChatTurnState['s'];
