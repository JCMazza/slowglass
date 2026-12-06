/**
 * @slowglass/storage (owner W2; M0 seeds the bootstrap). SqlDriver/KeyVault adapters live in
 * apps/mobile/src/platform/{sqlite,secure-store}; this package holds the platform-free parts:
 * bootstrap order, migrations, (later) Drizzle schema and the outbox repository.
 */
export { bootstrapDb, migrationsAreContiguous, type DbBootstrapDeps, type DbReady } from './bootstrap';
export { LATEST_SCHEMA_VERSION, MIGRATIONS, type Migration } from './migrations/index';
