/**
 * @slowglass/storage (owner W2). SqlDriver/KeyVault/DbFiles adapters live in
 * apps/mobile/src/platform/{sqlite,secure-store}; this package holds the platform-free parts: bootstrap order,
 * the key/file decision, migrations and the schema gate, (later) the outbox repository.
 */
export {
  bootstrapDb,
  DEK,
  type DbBootstrapDeps,
  type DbOpened,
  type DbOrigin,
  type DbReady,
} from './bootstrap';
export type { DbFiles } from './db-files';
export {
  isSchemaTooNew,
  keyMissingForExistingDb,
  schemaTooNew,
  UNKNOWN_KEYSTORE_INTERIM,
  UNKNOWN_SQLITE_INTERIM,
} from './errors';
export { MIN_COMPATIBLE_KEY, type SchemaOutcome } from './migrate';
export {
  checkJournal,
  isAdditiveStatement,
  LATEST_SCHEMA_VERSION,
  MIGRATIONS,
  migrationsAreContiguous,
  type Migration,
} from './migrations/index';
export { planKey, planSchema, type DbPresence, type KeyPlan, type KeyRead, type SchemaPlan } from './plans';
export { startFreshNotebook, type StartFreshDeps, type StartFreshReason } from './start-fresh';
