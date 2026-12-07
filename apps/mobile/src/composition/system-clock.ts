/** Production Clock (core port): wall clock in epoch ms, monotonic time from `performance.now()`. */
import { EpochMs } from '@slowglass/contracts';
import type { Clock } from '@slowglass/core';

export const systemClock: Clock = {
  now: () => EpochMs.parse(Date.now()),
  monotonicMs: () => performance.now(),
};
