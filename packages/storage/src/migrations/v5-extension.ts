/**
 * v5 extension points (06 §6.6): an append-only `domain_event` log that features project from, and a small
 * namespaced `ext_state` store. Life Chapters (SPEC-027, `ext_state` namespace `ch_<id>`), the taste ritual
 * (SPEC-028) and Keeping (07) build on these instead of mutating core rows. No decay or "last fed" columns.
 * Owner: W2.
 */
import type { Migration } from './types';

export const V5_EXTENSION: Migration = {
  version: 5,
  name: 'extension-points',
  minCompatible: 1,
  statements: [
    `CREATE TABLE domain_event (
      id           INTEGER PRIMARY KEY,
      uid          TEXT NOT NULL UNIQUE,
      type         TEXT NOT NULL,
      occurred_at  INTEGER NOT NULL,
      local_date   TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      schema_ver   INTEGER NOT NULL
    ) STRICT`,
    `CREATE INDEX domain_event_type ON domain_event(type, occurred_at)`,
    `CREATE TABLE ext_state (
      ns         TEXT NOT NULL,
      key        TEXT NOT NULL,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (ns, key)
    ) STRICT, WITHOUT ROWID`,
  ],
};
