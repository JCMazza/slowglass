/**
 * Schema v0 on real SQLite (node:sqlite has FTS5). The SQLCipher build applies the same SQL on the device
 * (dev drill). Checksums pin every shipped migration: editing one fails here; append a new migration instead.
 */
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, test } from 'vitest';
import { CONSENT_EVENT_DDL } from '@slowglass/contracts/privacy';
import {
  checkJournal,
  foreignKeysDeclareOnDelete,
  isAdditiveStatement,
  LATEST_SCHEMA_VERSION,
  MIGRATIONS,
  migrationsAreContiguous,
} from './index';
import { splitDdl } from './types';

/** sha256 of each migration's whitespace-normalised statements joined by ";". Add a line only for a NEW migration. */
const SHIPPED: Readonly<Record<string, string>> = {
  '1': 'd38935150640f4d71ed0984adb38de1051d6d2b3a7fe21dda9db79e3cb9261b6', // M0
  '2': '155028a8758ab67da821b0c83a4083ec10506e096305e9e067e92edba65eeff5', // W2-S1
  '3': '9fbbcc7f3ee86a84834af33f684f036a62d83b7f155432d61244c1e54b569d5a', // W2-S1
  '4': '0ea7ece8d1fccee86815df38b0c67bb7aa9f79d5a027c3beee9da2dcfff8d66f', // W2-S1
  '5': 'c895e6db786ed06fccdc5fd692676d4964d025069819c60b8874d266e121d9e0', // W2-S1
};

const checksum = (statements: readonly string[]) =>
  createHash('sha256')
    .update(statements.map((s) => s.replace(/\s+/gu, ' ').trim()).join(';'))
    .digest('hex');

function migrated(upTo = LATEST_SCHEMA_VERSION): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const m of MIGRATIONS.slice(0, upTo)) for (const s of m.statements) db.prepare(s).run();
  return db;
}

describe('migration journal', () => {
  test('SG-STORE-010 SG-STORE-024 SG-STORE-026 the shipped journal is contiguous, additive and declares every ON DELETE', () => {
    expect(migrationsAreContiguous(MIGRATIONS)).toBe(true);
    expect(checkJournal(MIGRATIONS)).toBe(true);
    expect(migrationsAreContiguous([{ version: 2, name: 'gap', minCompatible: 1, statements: [] }])).toBe(
      false,
    );
  });

  test('SG-STORE-023 shipped migrations are immutable (checksums pinned)', () => {
    const actual = Object.fromEntries(MIGRATIONS.map((m) => [m.version, checksum(m.statements)]));
    expect(actual).toEqual(SHIPPED);
  });

  test('SG-STORE-024 additive statements are recognised; destructive ones raise min_compatible', () => {
    expect(isAdditiveStatement('CREATE TABLE a (x INTEGER) STRICT')).toBe(true);
    expect(isAdditiveStatement('ALTER TABLE a ADD COLUMN y TEXT')).toBe(true);
    expect(isAdditiveStatement("ALTER TABLE a ADD COLUMN y TEXT NOT NULL DEFAULT ''")).toBe(true);
    expect(isAdditiveStatement('ALTER TABLE a ADD COLUMN y TEXT NOT NULL')).toBe(false);
    expect(isAdditiveStatement('DROP TABLE a')).toBe(false);
    expect(isAdditiveStatement('ALTER TABLE a RENAME TO b')).toBe(false);
    const drop = { version: 6, name: 'drop', minCompatible: 1, statements: ['DROP TABLE draft'] };
    expect(checkJournal([...MIGRATIONS, drop])).toBe(false);
    expect(checkJournal([...MIGRATIONS, { ...drop, minCompatible: 6 }])).toBe(true);
    expect(checkJournal([...MIGRATIONS, { ...drop, minCompatible: 0 }])).toBe(false);
  });

  test('SG-STORE-026 a foreign key without ON DELETE is refused', () => {
    expect(foreignKeysDeclareOnDelete('a INTEGER REFERENCES b(id)')).toBe(false);
    expect(foreignKeysDeclareOnDelete('a INTEGER REFERENCES b(id) ON DELETE CASCADE')).toBe(true);
    // Shapes the pattern does not recognise are refused, never skipped.
    expect(foreignKeysDeclareOnDelete('a INTEGER REFERENCES b (id)')).toBe(false);
    expect(foreignKeysDeclareOnDelete('a INTEGER REFERENCES b')).toBe(false);
    expect(foreignKeysDeclareOnDelete('a INTEGER references b(id)')).toBe(false);
    expect(foreignKeysDeclareOnDelete('a INTEGER REFERENCES b (id) ON DELETE SET NULL')).toBe(true);
    expect(
      foreignKeysDeclareOnDelete('a INTEGER REFERENCES b(id) ON DELETE CASCADE, c INTEGER REFERENCES d(id)'),
    ).toBe(false);
  });
});

describe('schema v0 on SQLite', () => {
  test('SG-STORE-025 creates the v0 tables, all STRICT, with a clean foreign-key check', () => {
    const db = migrated();
    const tables = db
      .prepare(
        "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'fts_%' ORDER BY name",
      )
      .all() as { name: string; sql: string }[];
    expect(tables.map((t) => t.name)).toEqual([
      'audit_log',
      'consent_event',
      'crisis_tally',
      'disclosure_daily',
      'domain_event',
      'draft',
      'entity',
      'entity_alias',
      'ext_state',
      'field_note',
      'message',
      'meta',
      'outbox',
      'outbox_lane',
      'privacy_state',
      'report_receipt',
      'session',
      'setting',
      'tombstone',
      'turn_context',
    ]);
    for (const t of tables) expect(t.sql, t.name).toMatch(/\)\s*STRICT(, WITHOUT ROWID)?$/u);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  test('SG-LED-001 the consent ledger is exactly the contracts DDL', () => {
    const sql = (MIGRATIONS[1]?.statements ?? []).join('\n');
    for (const s of splitDdl(CONSENT_EVENT_DDL)) expect(sql).toContain(s);
  });

  test('SG-STORE-017 fts_note follows field_note through triggers and has secure-delete on', () => {
    const db = migrated();
    db.prepare(
      "INSERT INTO entity (uid, kind, display_name, created_at, updated_at) VALUES ('e1', 'person', 'Mara', 1, 1)",
    ).run();
    const ins =
      db.prepare(`INSERT INTO field_note (uid, lineage_uid, subject_entity_id, predicate, cardinality, text,
      kind, sensitivity, provenance, source_kind, recorded_at, updated_at)
      VALUES (?, 'l1', 1, 'lives_in', 'one', ?, 'person', 'normal', 'typed', 'chat', 1, 1)`);
    ins.run('n1', 'Mara lives in Denver');
    const hit = () => db.prepare("SELECT rowid FROM fts_note WHERE fts_note MATCH 'denver'").all();
    expect(hit()).toHaveLength(1);
    db.prepare("UPDATE field_note SET text = 'Mara lives in Boise' WHERE uid = 'n1'").run();
    expect(hit()).toHaveLength(0);
    db.prepare("DELETE FROM field_note WHERE uid = 'n1'").run();
    expect(db.prepare("SELECT rowid FROM fts_note WHERE fts_note MATCH 'boise'").all()).toHaveLength(0);
    expect(db.prepare("SELECT v FROM fts_note_config WHERE k = 'secure-delete'").get()).toEqual({ v: 1 });
  });

  test('SG-STORE-025 provenance, tombstone and outbox constraints hold', () => {
    const db = migrated();
    db.prepare(
      "INSERT INTO entity (uid, kind, display_name, created_at, updated_at) VALUES ('e1', 'self', 'Me', 1, 1)",
    ).run();
    const note = (uid: string, prov: string) =>
      db
        .prepare(
          `INSERT INTO field_note (uid, lineage_uid, subject_entity_id, predicate, cardinality, text, kind,
          sensitivity, provenance, source_kind, recorded_at, updated_at)
          VALUES (?, ?, 1, 'likes', 'many', 'tea', 'preference', 'normal', ?, 'chat', 1, 1)`,
        )
        .run(uid, uid, prov);
    expect(() => note('a', 'pasted')).not.toThrow();
    expect(() => note('b', 'rumour')).toThrow(/CHECK/u);
    expect(() =>
      db
        .prepare(
          "INSERT INTO tombstone (created_at, scope, key_hmac, reason) VALUES (1, 'note', ?, 'forget')",
        )
        .run(new Uint8Array(31)),
    ).toThrow(/CHECK/u);
    expect(() =>
      db
        .prepare(
          "INSERT INTO outbox (id, lane, kind, payload, state, next_at, created_at) VALUES ('o', 'chat', 'turn', x'00', 'pending', 0, 0)",
        )
        .run(),
    ).not.toThrow();
    expect(db.prepare('SELECT priority, step FROM outbox').get()).toEqual({ priority: 'normal', step: 1 });
  });

  test('SG-STORE-025 deleting a session cascades to its messages and their receipts', () => {
    const db = migrated();
    db.prepare(
      "INSERT INTO session (uid, conversation_id, started_at, tz, updated_at) VALUES ('s', 'c', 1, 'UTC', 1)",
    ).run();
    db.prepare(
      `INSERT INTO message (uid, session_id, role, body, created_at, expires_at, updated_at)
      VALUES ('m', 1, 'assistant', 'hi', 1, 2, 1)`,
    ).run();
    db.prepare("INSERT INTO turn_context (assistant_msg_uid, created_at) VALUES ('m', 1)").run();
    db.prepare('DELETE FROM session').run();
    expect(db.prepare('SELECT count(*) AS n FROM turn_context').get()).toEqual({ n: 0 });
  });

  test('SG-STORE-018 an older build (v3 journal) can still write its own tables in a v-latest DB', () => {
    const db = migrated();
    expect(() =>
      db
        .prepare("INSERT INTO draft (conversation_id, parts_json, updated_at, rev) VALUES ('c', '[]', 1, 1)")
        .run(),
    ).not.toThrow();
    expect(() =>
      db.prepare("INSERT INTO setting (key, value_json, updated_at) VALUES ('k', '1', 1)").run(),
    ).not.toThrow();
  });
});
