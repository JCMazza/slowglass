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
import type { InstallTier, SseFrame, TurnId } from '@slowglass/contracts';
import {
  invariant,
  type AsyncResult,
  type Clock,
  type Connectivity,
  type IdGen,
  type KeyEscrow,
  type Logger,
  type ModelKey,
  type ModelProvider,
  type SqlDriver,
  type StorageError,
} from '@slowglass/core';
import type { DbReady } from '@slowglass/storage';
import type { AgeSignal } from './age-signal';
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

/** The chat model seam: the provider behind the active route and the model key to ask for. */
export interface ChatModel {
  readonly provider: ModelProvider;
  readonly modelKey: ModelKey;
}

export interface AppDeps {
  readonly clock: Clock;
  readonly logger: Logger;
  /** UUIDv7 turn, session and row ids. */
  readonly idGen: IdGen;
  /** Backup-key escrow (SPEC-016); `none` where the binary or the platform has no end-to-end escrow. */
  readonly keyEscrow: KeyEscrow;
  /** Null when this build has no relay origin (chat then uses the on-device practice reply). */
  readonly relay: RelayLink | null;
  /** Opens the encrypted DB once (DEK → PRAGMA key → cipher_version guard → migrations); memoized. */
  readonly openDb: () => AsyncResult<DbReady, StorageError>;
  /** Provider kinds registered in the generated adapters manifest (dev gallery shows them). */
  readonly modelProviderKinds: readonly string[];
  /** M0 spike probes (docs/spikes/M0-spikes.md); null in release builds. */
  readonly devSpikes: DevSpikes | null;
  /** The opened encrypted DB (valid after `openDb()` succeeds). Repositories in features run SQL on it. */
  readonly sql?: SqlDriver;
  /** The chat model: the relay provider when this build has a relay origin; absent → the on-device fixture. */
  readonly chat?: ChatModel;
  readonly connectivity?: Connectivity;
  /** OS age signal (Declared Age Range / Play Age Signals adapter). */
  readonly ageSignal?: AgeSignal;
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
