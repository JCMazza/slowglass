/**
 * Runtime-neutral view of an AbortSignal. Core targets Hermes, workerd and Node with no DOM lib, and
 * Hermes support for `signal.reason`, `throwIfAborted()` and `AbortSignal.any/timeout` is UNVERIFIED
 * (STANDARDS §5), so ports depend only on this subset. A real AbortSignal satisfies it structurally.
 */
export interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener(type: 'abort', listener: () => void, options?: { readonly once?: boolean }): void;
  removeEventListener(type: 'abort', listener: () => void): void;
}
