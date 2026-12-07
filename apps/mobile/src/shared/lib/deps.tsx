/**
 * The app's dependency context (STANDARDS §10). The composition root builds `AppDeps` once; screens and
 * features read it with `useDeps()` and never construct services. The type is written in terms of core
 * ports so features depend on contracts, not on concrete adapters. Owner: W4 (seeded by M0).
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { InstallTier, ModelKey, SseFrame, TurnId } from '@slowglass/contracts';
import {
  invariant,
  type AsyncResult,
  type Clock,
  type IdGen,
  type KeyEscrow,
  type Logger,
  type ModelProvider,
  type StorageError,
} from '@slowglass/core';
import type { DbReady } from '@slowglass/storage';
import type { DevSpikes } from './dev-spikes';

export type RelayFrameListener = (turnId: TurnId, frame: SseFrame) => void;

/**
 * Hollis over the relay, as the chat feature sees it: one `ModelProvider` (the port; no vendor, no URL, no
 * token). The anonymous install pass is handled underneath; nothing here can ask the person to sign in.
 */
export interface RelayLink {
  readonly provider: ModelProvider;
  /** Pass this to `provider.stream`; the relay chooses the real model for the request's route. */
  readonly model: ModelKey;
  /**
   * Every decoded frame of every turn, before its events are yielded: `safety` (show the crisis card),
   * `quota`, `mood`, `replace`, and the `contSig` on `done` / `error` (SG-RELAY-026). Returns unsubscribe.
   */
  onFrame(listener: RelayFrameListener): () => void;
  /** The tier of the held install pass, or null before the first relay turn (`probation` → LIM-03 copy). */
  installTier(): Promise<InstallTier | null>;
}

export interface AppDeps {
  readonly clock: Clock;
  readonly logger: Logger;
  /** UUIDv7 turn, session and row ids. */
  readonly idGen: IdGen;
  /** Backup-key escrow (SPEC-016); `none` where the binary or the platform has no end-to-end escrow. */
  readonly keyEscrow: KeyEscrow;
  /** Null when this build has no relay origin (chat then stays on "letter for later"). */
  readonly relay: RelayLink | null;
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
