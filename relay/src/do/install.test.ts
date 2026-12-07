/**
 * InstallDO and SpendDO in workerd (SQLite-backed): what the pure transition tests cannot show. One row
 * write per mutation, the registration window, and the retention alarms (SPEC-006; 06 §5.7).
 */
import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, test } from 'vitest';
import { DAY_MS, RELAY_LIMITS } from '../../config/limits';
import type { Env } from '../core/env';
import { freshIid, SESSION, uuid7 } from '../testing/requests';
import { storedInstall } from '../testing/stored';
import type { AdmitRequest, SettleRequest } from './install';

const baseEnv = env as unknown as Env;
const NOW = 1_765_000_000_000;
const install = (iid: string) => baseEnv.INSTALL.getByName(iid);
const window = () => baseEnv.SPEND.getByName(`reg:test-${uuid7()}`);

const admitReq = (over: Partial<AdmitRequest> = {}): AdmitRequest => ({
  turnId: uuid7(),
  sessionId: SESSION,
  crisisEvidence: false,
  estMicros: 0,
  tier: 'probation',
  nowMs: NOW,
  ...over,
});
const settleReq = (over: Partial<SettleRequest> = {}): SettleRequest => ({
  turnId: uuid7(),
  step: 1,
  micros: 0,
  l2Micros: 0,
  crisis: false,
  l2Crisis: false,
  tier: 'probation',
  nowMs: NOW,
  ...over,
});

const stored = (iid: string) => storedInstall(baseEnv.INSTALL, iid);

const alarmOf = (iid: string): Promise<number | null> =>
  runInDurableObject(install(iid), (_do, state) => state.storage.getAlarm());

beforeAll(async () => {
  await install(freshIid()).register({ tier: 'probation', warm: true, nowMs: NOW });
}, 60_000);

describe('InstallDO', () => {
  test('SG-LIMIT-029 SG-LIMIT-030 register creates the row once: a full pool when warm, the cold-start balance otherwise', async () => {
    const warm = freshIid();
    expect(await install(warm).register({ tier: 'probation', warm: true, nowMs: NOW })).toEqual({
      created: true,
      tier: 'probation',
    });
    expect(await stored(warm)).toMatchObject({ tokens: RELAY_LIMITS.tiers.probation.capMicros, seq: 0 });
    // Registering again never tops the pool up.
    await install(warm).settle(settleReq({ micros: 1_000 }));
    expect(await install(warm).register({ tier: 'probation', warm: true, nowMs: NOW })).toMatchObject({
      created: false,
    });
    expect((await stored(warm))?.tokens).toBe(RELAY_LIMITS.tiers.probation.capMicros - 1_000);
    const cold = freshIid();
    await install(cold).register({ tier: 'probation', warm: false, nowMs: NOW });
    expect((await stored(cold))?.tokens).toBe(RELAY_LIMITS.coldStartMicros);
  });

  test('SG-LIMIT-029 the row holds counters and ids only: no field for a name, an address or any text', async () => {
    const iid = freshIid();
    await install(iid).admit(admitReq());
    const row = await stored(iid);
    expect(Object.keys(row ?? {}).sort()).toEqual(
      [
        'cold',
        'createdAt',
        'crisisUntil',
        'lastSeen',
        'ring',
        'safety',
        'safetyCount',
        'safetyDay',
        'safetyTs',
        'seq',
        'session',
        'tier',
        'tokens',
        'ts',
        'v',
      ].sort(),
    );
  });

  test('SG-LIMIT-020 SPEC-006/P8 admit, claim and settle each write exactly one row; a refusal writes none', async () => {
    const iid = freshIid();
    const req = admitReq();
    expect(await install(iid).admit(req)).toMatchObject({ ok: true, seq: 1, rowsWritten: 1 });
    expect(await install(iid).admit(req)).toEqual({ ok: false, code: 'duplicate' });
    expect(await install(iid).claim({ turnId: req.turnId, step: 2, nowMs: NOW })).toMatchObject({
      ok: true,
      seq: 2,
      rowsWritten: 1,
    });
    expect(await install(iid).claim({ turnId: req.turnId, step: 2, nowMs: NOW })).toEqual({
      ok: false,
      code: 'duplicate',
    });
    const settle = settleReq({ turnId: req.turnId, step: 2, micros: 70 });
    expect(await install(iid).settle(settle)).toEqual({ applied: true, rowsWritten: 1 });
    expect(await install(iid).settle(settle)).toEqual({ applied: false, rowsWritten: 0 });
    expect((await stored(iid))?.tokens).toBe(RELAY_LIMITS.coldStartMicros - 70);
  });

  test('SG-LIMIT-038 receipts are monotonic per install: one seq per served step, never reused', async () => {
    const iid = freshIid();
    const seqs: number[] = [];
    for (let k = 0; k < 3; k += 1) {
      const req = admitReq();
      const a = await install(iid).admit(req);
      const c = await install(iid).claim({ turnId: req.turnId, step: 2, nowMs: NOW });
      if (!a.ok || !c.ok) throw new Error('not served');
      seqs.push(a.seq, c.seq);
    }
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test('SG-LIMIT-031 SG-LIMIT-032 refresh knows a registered install and never creates one', async () => {
    const iid = freshIid();
    expect(await install(iid).refresh({ nowMs: NOW })).toEqual({ known: false });
    expect(await stored(iid)).toBeNull();
    await install(iid).register({ tier: 'probation', warm: true, nowMs: NOW });
    expect(await install(iid).refresh({ nowMs: NOW + 1 })).toEqual({ known: true, tier: 'probation' });
    expect((await stored(iid))?.lastSeen).toBe(NOW);
    // Activity is recorded at most once a day.
    await install(iid).refresh({ nowMs: NOW + DAY_MS });
    expect((await stored(iid))?.lastSeen).toBe(NOW + DAY_MS);
  });

  test('SG-LIMIT-032 an install unused for the retention period deletes itself; a used one is kept', async () => {
    const retention = RELAY_LIMITS.installRetentionDays * DAY_MS;
    // Last seen long ago (NOW is far more than the retention period before the real clock).
    const old = freshIid();
    await install(old).register({ tier: 'probation', warm: true, nowMs: NOW });
    expect(await runDurableObjectAlarm(install(old))).toBe(true);
    expect(await install(old).refresh({ nowMs: Date.now() })).toEqual({ known: false });
    // Seen today: the alarm re-arms instead of deleting.
    const live = freshIid();
    const today = Date.now();
    await install(live).register({ tier: 'probation', warm: true, nowMs: today - DAY_MS });
    expect(await alarmOf(live)).toBe(today - DAY_MS + retention);
    await install(live).admit(admitReq({ nowMs: today }));
    expect(await runDurableObjectAlarm(install(live))).toBe(true);
    expect(await install(live).refresh({ nowMs: today })).toMatchObject({ known: true });
    expect(await alarmOf(live)).toBe(today + retention);
  });
});

describe('SpendDO registration window', () => {
  const { warmPerWindow, windowMs, warmPerDay } = RELAY_LIMITS.registration;
  const key = (n: number): string => n.toString(16).padStart(32, '0');

  test('SG-LIMIT-030 the first installs from one address in a window start warm, later ones cold, and none is refused', async () => {
    const day = window();
    const starts: boolean[] = [];
    for (let k = 0; k < warmPerWindow + 3; k += 1) {
      starts.push((await day.registration({ ipKey: key(1), nowMs: NOW + k })).warm);
    }
    expect(starts).toEqual([
      ...Array.from({ length: warmPerWindow }, () => true),
      ...Array.from({ length: 3 }, () => false),
    ]);
    // Another address is unaffected, and the first is warm again once its window has lapsed.
    expect(await day.registration({ ipKey: key(2), nowMs: NOW + 10 })).toEqual({ warm: true });
    expect(await day.registration({ ipKey: key(1), nowMs: NOW + windowMs })).toEqual({ warm: true });
  });

  test('SG-LIMIT-030 past the daily cap every new install starts cold, whatever its address', async () => {
    const day = window();
    await day.registration({ ipKey: key(1), nowMs: NOW });
    await runInDurableObject(day, (_do, state) => {
      state.storage.sql.exec("UPDATE reg SET count = ? WHERE k = '*'", warmPerDay);
    });
    expect(await day.registration({ ipKey: key(7), nowMs: NOW + 1 })).toEqual({ warm: false });
  });

  test('SG-LIMIT-030 the window holds keyed hashes and counts only, and is deleted the next day', async () => {
    const day = window();
    const today = Date.now();
    await day.registration({ ipKey: key(3), nowMs: today });
    const rows = await runInDurableObject(day, (_do, state) =>
      state.storage.sql.exec('SELECT k, window_start, count FROM reg ORDER BY k').toArray(),
    );
    expect(rows).toEqual([
      { k: '*', window_start: 0, count: 1 },
      { k: key(3), window_start: today, count: 1 },
    ]);
    expect(await runInDurableObject(day, (_do, state) => state.storage.getAlarm())).toBe(
      today + DAY_MS + 3_600_000,
    );
    expect(await runDurableObjectAlarm(day)).toBe(true);
    // Everything is gone: the same address starts a fresh count.
    expect(await day.registration({ ipKey: key(3), nowMs: today + 1 })).toEqual({ warm: true });
    const after = await runInDurableObject(day, (_do, state) =>
      state.storage.sql.exec("SELECT count FROM reg WHERE k = '*'").toArray(),
    );
    expect(after).toEqual([{ count: 1 }]);
  });
});

describe('SpendDO registration window: one caller cannot use up the day', () => {
  const { warmPerWindow, windowMs } = RELAY_LIMITS.registration;
  const key = (n: number): string => n.toString(16).padStart(32, '0');

  test('SG-LIMIT-030 only warm starts count toward the day: a caller past its own window takes nothing from anyone else', async () => {
    const day = window();
    const today = Date.now();
    for (let k = 0; k < warmPerWindow + 40; k += 1)
      await day.registration({ ipKey: key(1), nowMs: today + k });
    const rows = await runInDurableObject(day, (_do, state) =>
      state.storage.sql.exec("SELECT count FROM reg WHERE k = '*'").toArray(),
    );
    expect(rows).toEqual([{ count: warmPerWindow }]);
    expect(await day.registration({ ipKey: key(2), nowMs: today + 100 })).toEqual({ warm: true });
  });

  test('SG-LIMIT-030 registrations carried over from a window that began before midnight count against the window', async () => {
    const day = window();
    const today = Date.now();
    const carried = warmPerWindow - 1;
    expect(await day.registration({ ipKey: key(4), nowMs: today, carried })).toEqual({ warm: true });
    expect(await day.registration({ ipKey: key(4), nowMs: today + 1, carried })).toEqual({ warm: false });
    expect(await day.registration({ ipKey: key(5), nowMs: today + 2, carried: warmPerWindow })).toEqual({
      warm: false,
    });
  });

  test('SG-LIMIT-030 windowCount reads a running window and writes nothing, not even on a day with no registration', async () => {
    const empty = window();
    expect(await empty.windowCount({ ipKey: key(6), nowMs: Date.now() })).toEqual({ count: 0 });
    const left = await runInDurableObject(empty, async (_do, state) => ({
      tables: state.storage.sql.exec("SELECT name FROM sqlite_master WHERE name = 'reg'").toArray().length,
      alarm: await state.storage.getAlarm(),
    }));
    expect(left).toEqual({ tables: 0, alarm: null });
    const day = window();
    const today = Date.now();
    for (let k = 0; k < 3; k += 1) await day.registration({ ipKey: key(6), nowMs: today + k });
    expect(await day.windowCount({ ipKey: key(6), nowMs: today + 10 })).toEqual({ count: 3 });
    expect(await day.windowCount({ ipKey: key(7), nowMs: today + 10 })).toEqual({ count: 0 });
    // The window has lapsed: nothing is carried.
    expect(await day.windowCount({ ipKey: key(6), nowMs: today + windowMs })).toEqual({ count: 0 });
  });
});
