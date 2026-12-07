// expect: no-restricted-imports -- the testing kit is test-only
import type { FakeClock } from '@slowglass/core/testing';

export type Clock = FakeClock;
