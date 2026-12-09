/**
 * Composition root (O-owned; STANDARDS §10). One pure function builds the graph from platform adapters;
 * `createAppDeps()` supplies the real ones. No container library; lifetimes are app singletons.
 *
 * Wired here (proposed by PRs #11, #18, #23):
 * - storage: the SQLCipher driver, the key vault and `DbFiles` (reinstall detection, SG-STORE-013);
 * - key escrow: the local Expo module, or `none` when the binary lacks it (SPEC-016);
 * - the relay link: `expo/fetch`, the anonymous install pass kept in the OS secure store, and the relay
 *   model provider (composition/relay-link.ts). The origin comes from app config; dev builds use loopback
 *   through `adb reverse`. With no origin, or a malformed one, `relay` is null and nothing throws.
 */
import Constants from 'expo-constants';
import { getRandomBytes } from 'expo-crypto';
import { fetch as expoFetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { ModelKey } from '@slowglass/contracts';
import type {
  AsyncResult,
  Clock,
  IdGen,
  KeyEscrow,
  KeyVault,
  Logger,
  SqlDriver,
  StorageError,
} from '@slowglass/core';
import { bootstrapDb, type DbFiles, type DbReady } from '@slowglass/storage';
import { NO_RELAY, readAppConfig, type AppConfig } from '../config/app-config';
import { StoredInstallToken, type InstallTokenStore } from '../platform/attest/index';
import { createDeviceKeyEscrow, runEscrowDrill } from '../platform/key-escrow/index';
import {
  createSecureInstallTokenStore,
  createSecureStoreKeyVault,
  writeMalformedDrillKey,
} from '../platform/secure-store/index';
import { createDbFiles, createExpoSqliteDriver, runStorageDrill } from '../platform/sqlite/index';
import type { AppDeps, RelayLink } from '../shared/lib/deps';
import type { DevSpikes } from '../shared/lib/dev-spikes';
import { MODEL_FACTORIES } from './adapters.manifest';
import { createRelayLink, type RelayFetch } from './relay-link';
import { createLogger, createRingBufferSink } from './ring-logger';
import { systemClock } from './system-clock';
import { createUuid7IdGen } from './uuid7-idgen';

export interface PlatformAdapters {
  readonly clock: Clock;
  readonly vault: KeyVault;
  readonly driver: SqlDriver;
  /** Database files on disk: tells a reinstall from a first run, sets old files aside (never deletes). */
  readonly files: DbFiles;
  readonly keyEscrow: KeyEscrow;
  readonly idGen: IdGen;
  /** `expo/fetch` in the app (streamed bodies); a fake in tests. */
  readonly fetch: RelayFetch;
  /** Where the anonymous install token lives (the OS secure store in the app). */
  readonly installTokens: InstallTokenStore;
  readonly config: AppConfig;
  /** M0 spike probes; omitted (null) in tests and release builds. */
  readonly devSpikes?: DevSpikes | null;
}

/** Memoizes one async bootstrap; a failed attempt can be retried (the promise is dropped on Err). */
function once<T, E>(run: () => AsyncResult<T, E>): () => AsyncResult<T, E> {
  let pending: AsyncResult<T, E> | null = null;
  return () => {
    pending ??= run().then((r) => {
      if (!r.ok) pending = null;
      return r;
    });
    return pending;
  };
}

/** The key the device passes to the relay provider; the relay picks the real model for each route. */
const RELAY_MODEL = ModelKey.parse('relay');

/** Null (logged by kind and code only) when this build has no usable relay origin; never throws. */
function relayLink(p: PlatformAdapters, logger: Logger): RelayLink | null {
  const { relayOrigin, personaVersion } = p.config;
  if (relayOrigin === null) return null;
  const link = createRelayLink({
    origin: relayOrigin,
    personaVersion,
    fetch: p.fetch,
    tokens: p.installTokens,
    clock: p.clock,
    idGen: p.idGen,
    model: RELAY_MODEL,
  });
  if (link.ok) return link.value;
  logger.error(link.error);
  return null;
}

export function createContainer(p: PlatformAdapters): AppDeps {
  const logger = createLogger(p.clock, createRingBufferSink());
  const openDb = once<DbReady, StorageError>(() =>
    bootstrapDb({ vault: p.vault, driver: p.driver, files: p.files }),
  );
  const relay = relayLink(p, logger);
  return Object.freeze({
    clock: p.clock,
    logger,
    idGen: p.idGen,
    keyEscrow: p.keyEscrow,
    openDb,
    relay,
    /** The same driver bootstrapDb keys and migrates; screens use it only after openDb() succeeds (useSql). */
    sql: p.driver,
    // The Pane asks Hollis through the relay when this build has one; with no relay origin `chat` stays
    // absent and the Pane uses its on-device practice reply. An unreachable relay keeps letters in the post.
    ...(relay === null ? {} : { chat: { provider: relay.provider, modelKey: relay.model } }),
    modelProviderKinds: Object.keys(MODEL_FACTORIES),
    devSpikes: p.devSpikes ?? null,
  });
}

/**
 * M0 spike probes, loaded on first use: their native SDKs (ExecuTorch, expo/fetch streaming) stay out of
 * app start-up and out of unit tests. The two drills use throwaway slots and files, never the real DEK.
 */
const devSpikes: DevSpikes = {
  sse: async (o) => (await import('../platform/models/relay/sse-spike')).runSseSpike(o),
  sqlcipher: async () => (await import('../platform/sqlite/spike')).runSqlCipherSpike(),
  embedder: async () => (await import('../platform/embedder/spike')).runEmbedderSpike(),
  storageDrill: () =>
    runStorageDrill({
      clock: systemClock,
      vault: createSecureStoreKeyVault({ prefix: 'sg.drill.' }),
      corruptKey: writeMalformedDrillKey,
    }),
  escrowDrill: () => runEscrowDrill(Platform.OS === 'ios' ? 'ios' : 'android'),
};

export function createAppDeps(): AppDeps {
  const config = readAppConfig(Constants.expoConfig?.extra);
  return createContainer({
    clock: systemClock,
    vault: createSecureStoreKeyVault(),
    driver: createExpoSqliteDriver(),
    files: createDbFiles(systemClock),
    keyEscrow: createDeviceKeyEscrow(),
    idGen: createUuid7IdGen(systemClock, getRandomBytes),
    fetch: expoFetch,
    installTokens: createSecureInstallTokenStore(StoredInstallToken),
    config: config.ok ? config.value : NO_RELAY,
    devSpikes: __DEV__ ? devSpikes : null,
  });
}
