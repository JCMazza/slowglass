/**
 * Composition root (O-owned; STANDARDS §10). One pure function builds the graph from platform adapters;
 * `createAppDeps()` supplies the real ones. No container library; lifetimes are app singletons.
 */
import type { AsyncResult, Clock, KeyVault, SqlDriver, StorageError } from '@slowglass/core';
import { bootstrapDb, type DbReady } from '@slowglass/storage';
import type { AppDeps } from '../shared/lib/deps';
import { createExpoSqliteDriver } from '../platform/sqlite/index';
import { createSecureStoreKeyVault } from '../platform/secure-store/index';
import { MODEL_FACTORIES } from './adapters.manifest';
import { createLogger, createRingBufferSink } from './ring-logger';
import { systemClock } from './system-clock';

export interface PlatformAdapters {
  readonly clock: Clock;
  readonly vault: KeyVault;
  readonly driver: SqlDriver;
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

export function createContainer(p: PlatformAdapters): AppDeps {
  const logger = createLogger(p.clock, createRingBufferSink());
  const openDb = once<DbReady, StorageError>(() => bootstrapDb({ vault: p.vault, driver: p.driver }));
  return Object.freeze({
    clock: p.clock,
    logger,
    openDb,
    modelProviderKinds: Object.keys(MODEL_FACTORIES),
  });
}

export function createAppDeps(): AppDeps {
  return createContainer({
    clock: systemClock,
    vault: createSecureStoreKeyVault(),
    driver: createExpoSqliteDriver(),
  });
}
