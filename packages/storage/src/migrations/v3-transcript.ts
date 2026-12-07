/**
 * v3 transcript, receipts, outbox and drafts (SPEC-009 schema v0). Owner: W2.
 * Sources: 06 §6.3; ALGORITHMS H12 (outbox) and H13 (transcript paging); SPEC-025 §6.1 (letter parts,
 * checkpoints, `raw_tail`, chat-lane columns, `outbox_lane`, `draft`); SPEC-023 (`sentence_receipts`, corrections).
 * Off-the-record turns are never inserted, so there is no off-record flag.
 */
import type { Migration } from './types';

export const V3_TRANSCRIPT: Migration = {
  version: 3,
  name: 'transcript-outbox',
  minCompatible: 1,
  statements: [
    `CREATE TABLE session (
      id              INTEGER PRIMARY KEY,
      uid             TEXT NOT NULL UNIQUE,
      conversation_id TEXT NOT NULL,
      started_at      INTEGER NOT NULL,
      ended_at        INTEGER,
      tz              TEXT NOT NULL,
      summarized_at   INTEGER,
      rev             INTEGER NOT NULL DEFAULT 1,
      updated_at      INTEGER NOT NULL
    ) STRICT`,
    `CREATE INDEX session_conversation ON session(conversation_id, started_at DESC)`,
    // body: shown text. parts_json: user letters' ordered typed/pasted parts (SG-INJ-004). raw_tail: assistant
    // partials only; never displayed, exported or backed up; NULL on complete or expiry (SG-NET-044).
    `CREATE TABLE message (
      id               INTEGER PRIMARY KEY,
      uid              TEXT NOT NULL UNIQUE,
      session_id       INTEGER NOT NULL REFERENCES session(id) ON DELETE CASCADE,
      role             TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      body             TEXT NOT NULL,
      parts_json       TEXT,
      client_msg_id    TEXT UNIQUE,
      client_turn_id   TEXT,
      provider         TEXT,
      model_id         TEXT,
      finish           TEXT,
      corrections_json TEXT,
      reported         INTEGER NOT NULL DEFAULT 0 CHECK (reported IN (0, 1)),
      written_at       INTEGER,
      created_at       INTEGER NOT NULL,
      expires_at       INTEGER NOT NULL,
      ckpt_seq         INTEGER,
      ckpt_cuts        TEXT,
      ckpt_ck          TEXT,
      ckpt_exp         INTEGER,
      raw_tail         TEXT,
      rev              INTEGER NOT NULL DEFAULT 1,
      updated_at       INTEGER NOT NULL
    ) STRICT`,
    `CREATE INDEX message_page ON message(session_id, created_at DESC, id DESC)`,
    `CREATE INDEX message_expiry ON message(expires_at)`,
    `CREATE TABLE turn_context (
      assistant_msg_uid TEXT PRIMARY KEY NOT NULL REFERENCES message(uid) ON DELETE CASCADE,
      note_ids_json     TEXT NOT NULL DEFAULT '[]',
      episode_ids_json  TEXT NOT NULL DEFAULT '[]',
      thread_ids_json   TEXT NOT NULL DEFAULT '[]',
      sentence_receipts TEXT,
      persona_version   TEXT,
      prompt_hash       BLOB,
      provider          TEXT,
      model_id          TEXT,
      route             TEXT,
      schema_ver        INTEGER NOT NULL DEFAULT 1,
      created_at        INTEGER NOT NULL
    ) STRICT, WITHOUT ROWID`,
    // H12: payload is message ids, never text; last_error is a taxonomy code only. Ack = DELETE.
    `CREATE TABLE outbox (
      seq             INTEGER PRIMARY KEY,
      id              TEXT NOT NULL UNIQUE,
      lane            TEXT NOT NULL,
      kind            TEXT NOT NULL,
      payload         BLOB NOT NULL,
      state           TEXT NOT NULL CHECK (state IN ('pending', 'inflight', 'dead')),
      attempts        INTEGER NOT NULL DEFAULT 0,
      next_at         INTEGER NOT NULL,
      lease_until     INTEGER,
      last_error      TEXT,
      conversation_id TEXT,
      client_turn_id  TEXT,
      step            INTEGER NOT NULL DEFAULT 1,
      turn_state      TEXT,
      state_json      TEXT,
      priority        TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'safety')),
      written_at_min  INTEGER,
      created_at      INTEGER NOT NULL
    ) STRICT`,
    `CREATE INDEX outbox_ready ON outbox(lane, priority, state, next_at)`,
    `CREATE TABLE outbox_lane (
      lane         TEXT PRIMARY KEY NOT NULL,
      paused_until INTEGER,
      pause_k      INTEGER NOT NULL DEFAULT 0
    ) STRICT`,
    `CREATE TABLE draft (
      conversation_id TEXT PRIMARY KEY NOT NULL,
      parts_json      TEXT NOT NULL,
      updated_at      INTEGER NOT NULL,
      rev             INTEGER NOT NULL
    ) STRICT`,
  ],
};
