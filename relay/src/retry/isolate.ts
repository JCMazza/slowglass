/**
 * This isolate's routing state (owner W3; SPEC-004): the circuit breakers and the escalated sessions. One
 * per isolate, used when the composition root passes none (relay/src/index.ts is O-owned; the explicit
 * wiring is a proposed diff). Content-free: model keys, install and session ids, timestamps.
 */
import { BreakerBook } from '@slowglass/core';
import { createSessionEscalations } from './sticky';

export const ISOLATE_STATE = { breakers: new BreakerBook(), sessions: createSessionEscalations() };

/** Retry jitter and sleep for production: Math.random (jitter needs no CSPRNG) and a timer. */
export const TIMER_RETRY = {
  random: (): number => Math.random(),
  sleep: (ms: number): Promise<void> =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    }),
};
