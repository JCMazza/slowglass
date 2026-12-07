/** Device SqlDriver and DbFiles adapters: expo-sqlite + SQLCipher + FTS5, expo-file-system (06 §6.1). Owner: W2. */
export { createExpoSqliteDriver, DB_NAME, mapSqliteError } from './expo-sqlite-driver';
export { createDbFiles } from './db-files';
/** Dev builds only: wire behind `__DEV__` (proposed dev-gallery button; SG-STORE-027). */
export { runStorageDrill, type StorageDrillDeps } from './dev-drill';
