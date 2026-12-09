/** Notebook writes on real SQLite with the v4 notebook schema (SPEC-035; memory-contracts lifecycle). */
import { createHmac } from 'node:crypto';
import { ok, type SqlDriver } from '@slowglass/core';
import { createFakeClock } from '@slowglass/core/testing';
import { openTestDb } from '../../../../__tests__/test-db';
import { createIdGen } from '../../../shared/lib/index';
import { createTombstoneHasher, type TombstoneHasher } from '../model/tombstone-key';
import {
  amendNote,
  amendProblem,
  forgetNote,
  isTombstoned,
  NOTE_MAX,
  setPressed,
  strikeNote,
} from './notebook-actions';
import { listCurrentNotes, listStruckNotes } from './notebook-store';

const KEY = new Uint8Array(32).fill(7);
const hmac = (key: Uint8Array, data: Uint8Array) =>
  new Uint8Array(createHmac('sha256', key).update(data).digest());

function hasher(): { readonly hash: TombstoneHasher; readonly reads: () => number } {
  let reads = 0;
  const hash = createTombstoneHasher({
    key: async () => {
      reads += 1;
      return ok(KEY);
    },
    hmacSha256: hmac,
  });
  return { hash, reads: () => reads };
}

async function seedNote(
  sql: SqlDriver,
  n: { readonly uid: string; readonly text: string; readonly predicate?: string; readonly object?: string },
): Promise<void> {
  await sql.run(
    "INSERT OR IGNORE INTO entity (id, uid, kind, display_name, created_at, updated_at) VALUES (1, 'e-self', 'self', 'You', 0, 0)",
  );
  const r = await sql.run(
    `INSERT INTO field_note (uid, lineage_uid, subject_entity_id, predicate, cardinality, object_text, text, kind,
       sensitivity, provenance, source_kind, recorded_at, updated_at)
     VALUES (?, ?, 1, ?, 'one', ?, ?, 'fact', 'normal', 'pasted', 'letter', 1000, 1000)`,
    [n.uid, n.uid, n.predicate ?? 'has_pet', n.object ?? null, n.text],
  );
  if (!r.ok) throw new Error(`seed failed: ${r.error.code}`);
}

async function setup() {
  const db = await openTestDb();
  const clock = createFakeClock();
  const ids = createIdGen(clock);
  const h = hasher();
  return {
    sql: db.sql,
    clock,
    h,
    amendDeps: { sql: db.sql, clock, newUid: () => ids.uuidv7() },
    tombDeps: { sql: db.sql, clock, hash: h.hash },
  };
}

async function rows(sql: SqlDriver, q: string, p: readonly (string | number)[] = []) {
  const r = await sql.all(q, p);
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

/** Every row of every table, every column, checked for `needle` (deletion coverage, memory invariant 5). */
async function tablesHolding(sql: SqlDriver, needle: string): Promise<readonly string[]> {
  const tables = await rows(
    sql,
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  const hits: string[] = [];
  for (const t of tables) {
    const name = String(t['name']);
    const cols = await rows(sql, `SELECT name FROM pragma_table_info('${name}')`);
    for (const c of cols) {
      const col = String(c['name']);
      const found = await rows(sql, `SELECT 1 FROM "${name}" WHERE CAST("${col}" AS TEXT) LIKE ? LIMIT 1`, [
        `%${needle}%`,
      ]);
      if (found.length > 0) hits.push(`${name}.${col}`);
    }
  }
  return hits;
}

test('SG-MEM-021: Amend supersedes the current version and adds an ink, user-locked, typed version in the same lineage', async () => {
  const s = await setup();
  await seedNote(s.sql, { uid: 'n1', text: 'Has a cat called Pip.', object: 'cat Pip' });
  s.clock.advance(5000);
  const r = await amendNote(s.amendDeps, 'n1', '  Has a dog called Pip.  ');
  expect(r.ok).toBe(true);
  const next = r.ok ? r.value : '';
  const all = await rows(
    s.sql,
    'SELECT id, uid, lineage_uid, text, ink, user_locked, provenance, object_text, superseded_at, superseded_by, status FROM field_note ORDER BY id',
  );
  expect(all).toHaveLength(2);
  const [old, cur] = all;
  expect(old?.['superseded_at']).toBe(s.clock.now());
  expect(old?.['superseded_by']).toBe(cur?.['id']);
  expect(cur).toMatchObject({
    uid: next,
    lineage_uid: 'n1',
    text: 'Has a dog called Pip.',
    ink: 'ink',
    user_locked: 1,
    provenance: 'typed',
    object_text: null,
    superseded_at: null,
    status: 'active',
  });
  const list = await listCurrentNotes(s.sql);
  expect(list.ok && list.value.map((n) => n.text)).toEqual(['Has a dog called Pip.']);
});

test('SG-MEM-021 P2: any run of amends leaves exactly one current version per lineage', async () => {
  const s = await setup();
  await seedNote(s.sql, { uid: 'a', text: 'Note a', predicate: 'p_a' });
  await seedNote(s.sql, { uid: 'b', text: 'Note b', predicate: 'p_b' });
  let heads: Record<string, string> = { a: 'a', b: 'b' };
  let seed = 11;
  for (let i = 0; i < 30; i++) {
    seed = (seed * 48271) % 2147483647;
    const lineage = seed % 2 === 0 ? 'a' : 'b';
    s.clock.advance(1);
    const r = await amendNote(s.amendDeps, heads[lineage] ?? '', `Note ${lineage} v${String(i)}`);
    if (!r.ok) throw new Error('amend failed');
    heads = { ...heads, [lineage]: r.value };
  }
  const current = await rows(
    s.sql,
    "SELECT lineage_uid, COUNT(*) AS n FROM field_note WHERE status = 'active' AND superseded_at IS NULL GROUP BY lineage_uid",
  );
  expect(current).toEqual([
    { lineage_uid: 'a', n: 1 },
    { lineage_uid: 'b', n: 1 },
  ]);
});

test('SG-MEM-022: empty or over-long amendments are refused and nothing is written', async () => {
  expect(amendProblem('   ')).toBe('empty');
  expect(amendProblem('x'.repeat(NOTE_MAX + 1))).toBe('long');
  expect(amendProblem('x'.repeat(NOTE_MAX))).toBeNull();
  const s = await setup();
  await seedNote(s.sql, { uid: 'n1', text: 'Grows tomatoes.' });
  expect((await amendNote(s.amendDeps, 'n1', '  ')).ok).toBe(false);
  expect((await amendNote(s.amendDeps, 'n1', 'y'.repeat(NOTE_MAX + 1))).ok).toBe(false);
  expect(await rows(s.sql, 'SELECT text FROM field_note')).toEqual([{ text: 'Grows tomatoes.' }]);
});

test('SG-MEM-023 SG-MEM-020: Press sets pressed on the current version, and pressed notes list first', async () => {
  const s = await setup();
  await seedNote(s.sql, { uid: 'old', text: 'Older note.', predicate: 'p1' });
  await s.sql.run('UPDATE field_note SET recorded_at = 1 WHERE uid = ?', ['old']);
  await seedNote(s.sql, { uid: 'new', text: 'Newer note.', predicate: 'p2' });
  expect((await setPressed(s, 'old', true)).ok).toBe(true);
  const list = await listCurrentNotes(s.sql);
  expect(list.ok && list.value.map((n) => [n.uid, n.pressed])).toEqual([
    ['old', true],
    ['new', false],
  ]);
  expect((await setPressed(s, 'old', false)).ok).toBe(true);
  const missing = await setPressed(s, 'nope', true);
  expect(!missing.ok && missing.error.code).toBe('NoteNotFound');
});

test('SG-MEM-024 SG-MEM-027 P3: Strike crosses out every version and tombstones each fact it held', async () => {
  const s = await setup();
  await seedNote(s.sql, { uid: 'n1', text: 'Has a cat.', object: 'cat' });
  s.clock.advance(10);
  const amended = await amendNote(s.amendDeps, 'n1', 'Has a dog.');
  const head = amended.ok ? amended.value : '';
  await setPressed(s, head, true);
  const r = await strikeNote(s.tombDeps, head);
  expect(r.ok && r.value).toBe(2);
  expect(await rows(s.sql, 'SELECT DISTINCT status, pressed FROM field_note')).toEqual([
    { status: 'struck', pressed: 0 },
  ]);
  const struck = await listStruckNotes(s.sql);
  expect(struck.ok && struck.value.map((n) => n.text)).toEqual(['Has a dog.']);
  const current = await listCurrentNotes(s.sql);
  expect(current.ok && current.value).toEqual([]);
  expect(await rows(s.sql, 'SELECT scope, reason, length(key_hmac) AS len FROM tombstone')).toEqual([
    { scope: 'note', reason: 'strike', len: 32 },
    { scope: 'note', reason: 'strike', len: 32 },
  ]);
  // Both the original fact and the amended one are blocked, whatever the spacing or case.
  const blocked = (object: string) =>
    isTombstoned(s.sql, s.h.hash, { subject: 'e-self', predicate: 'has_pet', object });
  expect(await blocked('cat')).toEqual(ok(true));
  expect(await blocked('  HAS a   dog. ')).toEqual(ok(true));
  expect(await blocked('a parrot')).toEqual(ok(false));
  expect(s.h.reads()).toBe(1);
});

test('SG-MEM-025 SG-MEM-026 P1: Forget removes every version from every table, keeps the audit hash, and leaves only a keyed tombstone', async () => {
  const s = await setup();
  await seedNote(s.sql, { uid: 'n1', text: 'Swims at Zanzibarquokka pond.', object: 'Zanzibarquokka pond' });
  s.clock.advance(10);
  const amended = await amendNote(s.amendDeps, 'n1', 'Swims at Zanzibarquokka lido.');
  const head = amended.ok ? amended.value : '';
  await seedNote(s.sql, { uid: 'keep', text: 'Reads by the window.', predicate: 'reads' });
  for (const uid of ['n1', head]) {
    await s.sql.run(
      `INSERT INTO audit_log (at, actor, action, entity_type, entity_uid, payload_json, payload_hash, row_hash)
       VALUES (1, 'user', 'amend', 'field_note', ?, ?, x'01', x'02')`,
      [uid, JSON.stringify({ text: 'Zanzibarquokka' })],
    );
  }
  expect(await tablesHolding(s.sql, 'Zanzibarquokka')).not.toEqual([]);

  const r = await forgetNote(s.tombDeps, head);
  expect(r.ok && r.value).toBe(2);
  expect(await tablesHolding(s.sql, 'Zanzibarquokka')).toEqual([]);
  expect(await rows(s.sql, "SELECT rowid FROM fts_note WHERE fts_note MATCH 'zanzibarquokka'")).toEqual([]);
  expect(await rows(s.sql, 'SELECT payload_json, hex(payload_hash) AS h FROM audit_log')).toEqual([
    { payload_json: null, h: '01' },
    { payload_json: null, h: '01' },
  ]);
  expect(await rows(s.sql, 'SELECT uid FROM field_note')).toEqual([{ uid: 'keep' }]);
  expect(await rows(s.sql, 'SELECT reason FROM tombstone')).toEqual([
    { reason: 'forget' },
    { reason: 'forget' },
  ]);
  expect(
    await isTombstoned(s.sql, s.h.hash, {
      subject: 'e-self',
      predicate: 'has_pet',
      object: 'zanzibarquokka pond',
    }),
  ).toEqual(ok(true));
});

test('SG-MEM-025: forgetting a struck note upgrades its tombstone to forget, never the other way', async () => {
  const s = await setup();
  await seedNote(s.sql, { uid: 'n1', text: 'Has a cat.', object: 'cat' });
  await strikeNote(s.tombDeps, 'n1');
  expect((await forgetNote(s.tombDeps, 'n1')).ok).toBe(true);
  expect(await rows(s.sql, 'SELECT reason FROM tombstone')).toEqual([{ reason: 'forget' }]);
  const missing = await forgetNote(s.tombDeps, 'n1');
  expect(!missing.ok && missing.error.code).toBe('NoteNotFound');
});

test('SG-MEM-026: a tombstone write needs the key; without it nothing changes', async () => {
  const s = await setup();
  await seedNote(s.sql, { uid: 'n1', text: 'Has a cat.' });
  const locked = {
    ...s.tombDeps,
    hash: createTombstoneHasher({
      key: async () => ({
        ok: false as const,
        error: { kind: 'storage' as const, code: 'DeviceLocked' as const },
      }),
      hmacSha256: hmac,
    }),
  };
  expect((await forgetNote(locked, 'n1')).ok).toBe(false);
  expect((await strikeNote(locked, 'n1')).ok).toBe(false);
  expect(await rows(s.sql, 'SELECT status FROM field_note')).toEqual([{ status: 'active' }]);
  expect(await rows(s.sql, 'SELECT id FROM tombstone')).toEqual([]);
});
