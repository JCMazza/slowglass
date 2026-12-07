/**
 * The app's dependency context (STANDARDS §10). The composition root builds `AppDeps` once; screens and
 * features read it with `useDeps()` and never construct services. The type is written in terms of core
 * ports so features depend on contracts, not on concrete adapters. Owner: W4 (seeded by M0).
 */
import { createContext, useContext, type ReactNode } from 'react';
import { invariant, type AsyncResult, type Clock, type Logger, type StorageError } from '@slowglass/core';
import type { DbReady } from '@slowglass/storage';
import type { DevSpikes } from './dev-spikes';

export interface AppDeps {
  readonly clock: Clock;
  readonly logger: Logger;
  /** Opens the encrypted DB once (DEK → PRAGMA key → cipher_version guard → migrations); memoized. */
  readonly openDb: () => AsyncResult<DbReady, StorageError>;
  /** Provider kinds registered in the generated adapters manifest (dev gallery shows them). */
  readonly modelProviderKinds: readonly string[];
  /** M0 spike probes (docs/spikes/M0-spikes.md); null in release builds. */
  readonly devSpikes: DevSpikes | null;
}

const DepsContext = createContext<AppDeps | null>(null);

export function DepsProvider({ deps, children }: { readonly deps: AppDeps; readonly children: ReactNode }) {
  return <DepsContext value={deps}>{children}</DepsContext>;
}

export function useDeps(): AppDeps {
  const deps = useContext(DepsContext);
  invariant(deps, 'DepsProvider missing');
  return deps;
}
