// expect: none -- tests may cast, catch and import the testing kit
import type { FakeClock } from '@slowglass/core/testing';

export type Clock = FakeClock;

export function probe(x: unknown): number {
  try {
    return x as number;
  } catch {
    return 0;
  }
}
