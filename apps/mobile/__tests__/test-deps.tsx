/** Test-only AppDeps and wrapper (fakes from @slowglass/core/testing). */
import type { ReactNode } from 'react';
import { ok, type Logger } from '@slowglass/core';
import { createFakeClock } from '@slowglass/core/testing';
import { DepsProvider, type AppDeps } from '../src/shared/lib/index';

export function testDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  const logger: Logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return {
    clock: createFakeClock(),
    logger,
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
