/**
 * The app's dependency context (STANDARDS §10). The composition root builds `AppDeps` once; screens and
 * features read it with `useDeps()` and never construct services. The type is written in terms of core
 * ports so features depend on contracts, not on concrete adapters. Owner: W4 (seeded by M0).
 *
 * The optional fields below arrive with W4-S1 (SPEC-030 §6.1). They are optional so the frozen composition
 * root keeps compiling; O wires them (proposed diff in the W4-S1 PR). Until then the features fall back:
 * no `sql` → the notebook-closed state; no `chat` → the dev fixture provider; no `connectivity` → reach
 * `unknown`; no `ageSignal` → "no signal" (the date-of-birth question).
 */
import { createContext, useContext, type ReactNode } from 'react';
import {
  invariant,
  type AsyncResult,
  type Clock,
  type Connectivity,
  type Logger,
  type ModelKey,
  type ModelProvider,
  type SqlDriver,
  type StorageError,
} from '@slowglass/core';
import type { DbReady } from '@slowglass/storage';
import type { AgeSignal } from './age-signal';
import type { DevSpikes } from './dev-spikes';

/** The chat model seam: the provider behind the active route and the model key to ask for. */
export interface ChatModel {
  readonly provider: ModelProvider;
  readonly modelKey: ModelKey;
}

export interface AppDeps {
  readonly clock: Clock;
  readonly logger: Logger;
  /** Opens the encrypted DB once (DEK → PRAGMA key → cipher_version guard → migrations); memoized. */
  readonly openDb: () => AsyncResult<DbReady, StorageError>;
  /** Provider kinds registered in the generated adapters manifest (dev gallery shows them). */
  readonly modelProviderKinds: readonly string[];
  /** M0 spike probes (docs/spikes/M0-spikes.md); null in release builds. */
  readonly devSpikes: DevSpikes | null;
  /** The opened encrypted DB (valid after `openDb()` succeeds). Repositories in features run SQL on it. */
  readonly sql?: SqlDriver;
  /** The chat model (relay provider in release, fixture or Ollama in dev). */
  readonly chat?: ChatModel;
  readonly connectivity?: Connectivity;
  /** OS age signal (Declared Age Range / Play Age Signals adapter). */
  readonly ageSignal?: AgeSignal;
  /**
   * Keyed HMAC-SHA256 of a canonical fact for tombstones (SPEC-035 SG-MEM-026; K_t in the KeyVault). Until
   * O wires it, the Notebook offers no Strike or Forget (SG-MEM-028).
   */
  readonly tombstoneHasher?: (canonical: string) => AsyncResult<Uint8Array, StorageError>;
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
