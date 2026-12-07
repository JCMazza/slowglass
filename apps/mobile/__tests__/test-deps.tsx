/** Test-only AppDeps and wrapper (fakes from @slowglass/core/testing). */
import type { ReactNode } from 'react';
import { err, ok, type Logger } from '@slowglass/core';
import { createFakeClock, createFakeIdGen, createSeededRandom } from '@slowglass/core/testing';
import { DepsProvider, type AppDeps } from '../src/shared/lib/index';

export function testDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  const logger: Logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const clock = createFakeClock();
  return {
    clock,
    logger,
    idGen: createFakeIdGen(clock, createSeededRandom(1)),
    keyEscrow: {
      kind: 'none',
      isE2EAvailable: async () => ok(false),
      store: async () => err({ kind: 'platform', code: 'NotSupported' }),
      retrieve: async () => ok(null),
      destroy: async () => ok(undefined),
    },
    relay: null,
    openDb: async () => ok({ cipherVersion: '4.6.1 community', schemaVersion: 1, applied: 1 }),
    modelProviderKinds: ['relay'],
    devSpikes: null,
    ...overrides,
  };
}

export function withDeps(deps: AppDeps) {
  return function Wrapper({ children }: { readonly children: ReactNode }) {
    return <DepsProvider deps={deps}>{children}</DepsProvider>;
  };
}
