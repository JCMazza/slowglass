/**
 * Schema migrations (06 §6.5). Forward-only and additive (an OTA can roll back to the embedded bundle);
 * one transaction per migration, `PRAGMA user_version` is the applied version. Owner: W2 (M0 seeds v1).
 * Tables are STRICT; instants are epoch-ms INTEGER (06 §6.3 conventions).
 */
export interface Migration {
  /** The `user_version` after this migration (1-based, contiguous). */
  readonly version: number;
  readonly name: string;
  /** Executed in order inside one transaction. No PRAGMA here: connection pragmas live in the driver. */
  readonly statements: readonly string[];
}

/** v1 "infra": the `meta` key/value table (schema epoch, DEK `key_version` for `PRAGMA rekey` rotation). */
const V1_META: Migration = {
  version: 1,
  name: 'meta',
  statements: [
    `CREATE TABLE meta (
      key   TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    ) STRICT`,
    `INSERT INTO meta (key, value) VALUES ('key_version', '1'), ('created_by', 'm0')`,
  ],
};

export const MIGRATIONS: readonly Migration[] = [V1_META];
export const LATEST_SCHEMA_VERSION = MIGRATIONS.length;
