/**
 * v1 infra (M0) and v2 settings + privacy ledger (SPEC-009 schema v0; privacy spec §6.2). Owner: W2.
 * The consent DDL is owned by contracts so W6's ledger logic and this migration share one definition.
 */
import { CONSENT_EVENT_DDL, PRIVACY_SIDE_TABLES_DDL } from '@slowglass/contracts/privacy';
import { splitDdl, type Migration } from './types';

/** v1 "infra": the `meta` key/value table (schema epoch, DEK `key_version` for `PRAGMA rekey` rotation). Shipped in M0. */
export const V1_META: Migration = {
  version: 1,
  name: 'meta',
  minCompatible: 1,
  statements: [
    `CREATE TABLE meta (
      key   TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    ) STRICT`,
    `INSERT INTO meta (key, value) VALUES ('key_version', '1'), ('created_by', 'm0')`,
  ],
};

/**
 * v2 "settings and privacy": user settings (zod-validated JSON values) plus the consent ledger and its side
 * tables. `consent_event` is append-only; packages/privacy (W6) is its only writer (SG-LED-002).
 */
export const V2_SETTINGS_PRIVACY: Migration = {
  version: 2,
  name: 'settings-privacy',
  minCompatible: 1,
  statements: [
    `CREATE TABLE setting (
      key        TEXT PRIMARY KEY NOT NULL,
      value_json TEXT NOT NULL,
      schema_ver INTEGER NOT NULL DEFAULT 1,
      rev        INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL
    ) STRICT`,
    ...splitDdl(CONSENT_EVENT_DDL),
    ...splitDdl(PRIVACY_SIDE_TABLES_DDL),
  ],
};
