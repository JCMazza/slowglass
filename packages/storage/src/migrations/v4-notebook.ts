/**
 * v4 notebook: entities, bitemporal Field Notes with provenance, their FTS5 index, tombstones and the audit
 * log (SPEC-009 schema v0; 06 §6.3–6.4; 06-raw-local-storage §5.1–5.3; SPEC-023 SG-INJ-016/019). Owner: W2.
 *
 * - `provenance` (typed | pasted | ocr | tool) decides pencil vs ink and untrusted packing (SPEC-023).
 * - `fts_note` is an external-content FTS5 table kept in sync by triggers, with `secure-delete` on, so a
 *   Forget leaves no readable index pages behind (SG-STORE-017).
 * - Tombstones hold a keyed HMAC (and an optional 48-byte sign sketch), never text or a dense vector.
 * - Chapter tagging (`chapter_bit`, SPEC-027) and embeddings (W2-S2) arrive as later additive migrations.
 */
import type { Migration } from './types';

const FIELD_NOTE = `CREATE TABLE field_note (
  id                 INTEGER PRIMARY KEY,
  uid                TEXT NOT NULL UNIQUE,
  lineage_uid        TEXT NOT NULL,
  subject_entity_id  INTEGER NOT NULL REFERENCES entity(id) ON DELETE CASCADE,
  predicate          TEXT NOT NULL,
  cardinality        TEXT NOT NULL CHECK (cardinality IN ('one', 'many')),
  object_text        TEXT,
  object_entity_id   INTEGER REFERENCES entity(id) ON DELETE SET NULL,
  text               TEXT NOT NULL CHECK (length(text) <= 200),
  kind               TEXT NOT NULL,
  sensitivity        TEXT NOT NULL CHECK (sensitivity IN ('normal', 'health', 'crisis')),
  ink                TEXT NOT NULL DEFAULT 'pencil' CHECK (ink IN ('pencil', 'ink')),
  pressed            INTEGER NOT NULL DEFAULT 0 CHECK (pressed IN (0, 1)),
  user_locked        INTEGER NOT NULL DEFAULT 0 CHECK (user_locked IN (0, 1)),
  provenance         TEXT NOT NULL CHECK (provenance IN ('typed', 'pasted', 'ocr', 'tool')),
  source_kind        TEXT NOT NULL,
  source_ref         TEXT,
  confidence         REAL,
  importance         INTEGER,
  valid_from         INTEGER,
  valid_to           INTEGER,
  recorded_at        INTEGER NOT NULL,
  superseded_at      INTEGER,
  superseded_by      INTEGER REFERENCES field_note(id) ON DELETE SET NULL,
  status             TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'struck')),
  ref_count          INTEGER NOT NULL DEFAULT 0,
  last_referenced_at INTEGER,
  rev                INTEGER NOT NULL DEFAULT 1,
  updated_at         INTEGER NOT NULL
) STRICT`;

const FTS_TRIGGERS = [
  `CREATE TRIGGER field_note_fts_insert AFTER INSERT ON field_note BEGIN
    INSERT INTO fts_note(rowid, text, object_text) VALUES (new.id, new.text, new.object_text);
  END`,
  `CREATE TRIGGER field_note_fts_delete AFTER DELETE ON field_note BEGIN
    INSERT INTO fts_note(fts_note, rowid, text, object_text) VALUES ('delete', old.id, old.text, old.object_text);
  END`,
  `CREATE TRIGGER field_note_fts_update AFTER UPDATE OF text, object_text ON field_note BEGIN
    INSERT INTO fts_note(fts_note, rowid, text, object_text) VALUES ('delete', old.id, old.text, old.object_text);
    INSERT INTO fts_note(rowid, text, object_text) VALUES (new.id, new.text, new.object_text);
  END`,
] as const;

export const V4_NOTEBOOK: Migration = {
  version: 4,
  name: 'notebook',
  minCompatible: 1,
  statements: [
    `CREATE TABLE entity (
      id           INTEGER PRIMARY KEY,
      uid          TEXT NOT NULL UNIQUE,
      kind         TEXT NOT NULL CHECK (kind IN ('self', 'person', 'pet', 'place', 'org', 'thing')),
      display_name TEXT NOT NULL,
      rev          INTEGER NOT NULL DEFAULT 1,
      created_at   INTEGER NOT NULL,
      updated_at   INTEGER NOT NULL
    ) STRICT`,
    `CREATE TABLE entity_alias (
      alias_norm TEXT NOT NULL,
      entity_id  INTEGER NOT NULL REFERENCES entity(id) ON DELETE CASCADE,
      PRIMARY KEY (alias_norm, entity_id)
    ) STRICT, WITHOUT ROWID`,
    `CREATE INDEX entity_alias_entity ON entity_alias(entity_id)`,
    FIELD_NOTE,
    `CREATE INDEX fn_current ON field_note(subject_entity_id, predicate)
      WHERE superseded_at IS NULL AND status = 'active'`,
    `CREATE UNIQUE INDEX fn_one_current ON field_note(subject_entity_id, predicate)
      WHERE cardinality = 'one' AND valid_to IS NULL AND superseded_at IS NULL AND status = 'active'`,
    `CREATE INDEX fn_pressed ON field_note(pressed) WHERE pressed = 1 AND superseded_at IS NULL`,
    `CREATE INDEX fn_lineage ON field_note(lineage_uid)`,
    `CREATE VIRTUAL TABLE fts_note USING fts5(text, object_text, content='field_note', content_rowid='id',
      tokenize='porter unicode61 remove_diacritics 2')`,
    `INSERT INTO fts_note(fts_note, rank) VALUES ('secure-delete', 1)`,
    ...FTS_TRIGGERS,
    `CREATE TABLE tombstone (
      id         INTEGER PRIMARY KEY,
      created_at INTEGER NOT NULL,
      scope      TEXT NOT NULL CHECK (scope IN ('note', 'topic', 'entity', 'episode')),
      key_hmac   BLOB NOT NULL CHECK (length(key_hmac) = 32),
      sketch     BLOB CHECK (sketch IS NULL OR length(sketch) = 48),
      reason     TEXT NOT NULL CHECK (reason IN ('forget', 'topic_wipe', 'strike'))
    ) STRICT`,
    `CREATE UNIQUE INDEX tomb_key ON tombstone(key_hmac, scope)`,
    // Hash-chained; Forget nulls payload_json and keeps payload_hash, so the chain still verifies.
    `CREATE TABLE audit_log (
      id           INTEGER PRIMARY KEY,
      at           INTEGER NOT NULL,
      actor        TEXT NOT NULL CHECK (actor IN ('user', 'hollis', 'extractor', 'consolidator', 'system')),
      action       TEXT NOT NULL,
      entity_type  TEXT NOT NULL,
      entity_uid   TEXT,
      payload_json TEXT,
      payload_hash BLOB NOT NULL,
      prev_hash    BLOB,
      row_hash     BLOB NOT NULL
    ) STRICT`,
  ],
};
