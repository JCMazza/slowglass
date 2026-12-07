/**
 * Outbox in the encrypted DB (SPEC-030 P3, P4): real SQLite with the real migrations behind the SqlDriver port.
 */
import { SupportRef } from '@slowglass/contracts';
import { err, type SqlDriver, type SqlTx } from '@slowglass/core';
import { createFakeClock, createFakeIdGen, createSeededRandom } from '@slowglass/core/testing';
import { openTestDb, reopen, type TestDb } from '../../../../__tests__/test-db';
import { createChatStore } from './chat-store';

function storeOn(sql: SqlDriver) {
  const clock = createFakeClock();
  return {
    clock,
    store: createChatStore({ sql, clock, ids: createFakeIdGen(clock, createSeededRandom(7)) }),
  };
}

/** A driver whose transactions fail on the first statement containing `match` (disk full mid-commit). */
function failingOn(sql: SqlDriver, match: string): SqlDriver {
  return {
    ...sql,
    transaction: (work) =>
      sql.transaction((tx) => {
        const broken: SqlTx = {
          ...tx,
          run: (q, p) =>
            q.includes(match) ? Promise.resolve(err({ kind: 'storage', code: 'DiskFull' })) : tx.run(q, p),
        };
        return work(broken);
      }),
  };
}

async function count(sql: SqlDriver, table: 'message' | 'outbox' | 'draft'): Promise<number> {
  const r = await sql.first(`SELECT count(*) AS n FROM ${table}`);
  if (!r.ok || r.value === null) return -1;
  const n: unknown = r.value['n'];
  return typeof n === 'number' ? n : -1;
}

let db: TestDb;
beforeEach(async () => {
  db = await openTestDb();
});

test('SG-NET-001 P3: a committed letter writes the message and its outbox row and clears the draft together', async () => {
  const { store } = storeOn(db.sql);
  await store.saveDraft('half a thought');
  const r = await store.commitLetter({ text: 'Dear Hollis', priority: 'normal' });
  expect(r.ok).toBe(true);
  expect(await count(db.sql, 'message')).toBe(1);
  expect(await count(db.sql, 'outbox')).toBe(1);
  expect(await count(db.sql, 'draft')).toBe(0);
  const letters = await store.listLetters();
  expect(letters.ok && letters.value.map((l) => [l.body, l.turn])).toEqual([['Dear Hollis', 'queued']]);
});

test('SG-NET-002 P3: a commit that fails part way leaves no letter, no outbox row, and the draft text', async () => {
  const { store: ok } = storeOn(db.sql);
  await ok.saveDraft('do not lose me');
  const { store } = storeOn(failingOn(db.sql, 'INSERT INTO outbox'));
  const r = await store.commitLetter({ text: 'do not lose me', priority: 'normal' });
  expect(r.ok).toBe(false);
  expect(await count(db.sql, 'message')).toBe(0);
  expect(await count(db.sql, 'outbox')).toBe(0);
  const draft = await ok.loadDraft();
  expect(draft.ok && draft.value).toBe('do not lose me');
});

test('SG-NET-005 P4: after the app is killed mid-send, the letter is still there and comes back queued', async () => {
  const first = storeOn(db.sql).store;
  await first.commitLetter({ text: 'in flight', priority: 'normal' });
  const rows = await first.pending();
  if (!rows.ok) throw new Error('pending');
  await first.setTurnState(rows.value, { s: 'sending', attempt: 1, startedAt: createFakeClock().now() });
  db = await reopen(db);
  const second = storeOn(db.sql).store;
  const recovered = await second.recover();
  expect(recovered.ok && recovered.value).toBe(1);
  const letters = await second.listLetters();
  expect(letters.ok && letters.value.map((l) => [l.body, l.turn])).toEqual([['in flight', 'queued']]);
  const again = await second.pending();
  expect(again.ok && again.value.length).toBe(1);
});

test('SG-NET-005: a draft survives closing and reopening the store', async () => {
  await storeOn(db.sql).store.saveDraft('typed before the app was killed');
  db = await reopen(db);
  const draft = await storeOn(db.sql).store.loadDraft();
  expect(draft.ok && draft.value).toBe('typed before the app was killed');
});

test('SG-CHAT-004 SG-NET-011: pending turns come safety first, then in written order', async () => {
  const { store, clock } = storeOn(db.sql);
  await store.commitLetter({ text: 'one', priority: 'normal' });
  clock.advance(1000);
  await store.commitLetter({ text: 'two', priority: 'normal' });
  clock.advance(1000);
  await store.commitLetter({ text: 'three', priority: 'safety' });
  const r = await store.pending();
  expect(r.ok && r.value.map((p) => p.priority)).toEqual(['safety', 'normal', 'normal']);
});

test('SG-CHAT-003: completing a turn inserts the reply and deletes the outbox row in one step', async () => {
  const { store } = storeOn(db.sql);
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  const rows = await store.pending();
  if (!rows.ok) throw new Error('pending');
  const done = await store.completeTurn(rows.value, { text: 'Hello back.', finish: 'stop' });
  expect(done.ok).toBe(true);
  expect(await count(db.sql, 'outbox')).toBe(0);
  const letters = await store.listLetters();
  expect(letters.ok && letters.value.map((l) => [l.role, l.body, l.turn])).toEqual([
    ['user', 'hello', null],
    ['assistant', 'Hello back.', null],
  ]);
});

test('SG-CHAT-003: a reply that cannot be written leaves the letter in the outbox', async () => {
  const { store } = storeOn(db.sql);
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  const rows = await store.pending();
  if (!rows.ok) throw new Error('pending');
  const broken = storeOn(failingOn(db.sql, 'DELETE FROM outbox')).store;
  const done = await broken.completeTurn(rows.value, { text: 'lost?', finish: 'stop' });
  expect(done.ok).toBe(false);
  expect(await count(db.sql, 'outbox')).toBe(1);
  expect(await count(db.sql, 'message')).toBe(1);
});

test('SG-NET-002: a failed turn is not resent until the person asks to try again', async () => {
  const { store, clock } = storeOn(db.sql);
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  const rows = await store.pending();
  if (!rows.ok) throw new Error('pending');
  const ref = SupportRef.parse('K7M-2QX');
  await store.setTurnState(rows.value, { s: 'failed', kind: 'provider', code: 'InvalidRequest', ref });
  expect(await store.pending()).toMatchObject({ ok: true, value: [] });
  clock.advance(1);
  const again = await store.requeueFailed();
  expect(again.ok && again.value).toBe(1);
  const p = await store.pending();
  expect(p.ok && p.value.length).toBe(1);
});
