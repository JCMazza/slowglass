/**
 * The InstallDO's pure transitions and the pool arithmetic (SPEC-006). No Durable Object here: the same
 * functions run inside the DO, so these tests cover every rule deterministically, including the
 * model-based properties P2, P4, P5 and P7 over seeded random histories.
 */
import { describe, expect, test } from 'vitest';
import { DAY_MS, RELAY_LIMITS, type RelayLimits } from '../../../config/limits';
import { estimateEmittedMicros, estimateStepMicros, refill, retryAfterMs } from './pool';
import {
  admitTurn,
  claimStep,
  newInstall,
  openHolds,
  RING_SLOTS,
  settleStep,
  type AdmitRequest,
  type InstallState,
  type SettleRequest,
} from './state';

const NOW = 1_765_000_000_000;
const MIN = 60_000;
/** Small round numbers: a 1,000 micro pool that refills 1,000 a day, 3 grace turns. */
const LIM: RelayLimits = {
  ...RELAY_LIMITS,
  tiers: { ...RELAY_LIMITS.tiers, probation: { capMicros: 1_000, ratePerDayMicros: 1_000 } },
  safety: { capMicros: 5_000, ratePerDayMicros: 5_000, maxTurnsPerDay: 3 },
  graceTurns: 3,
  minStepMicros: 10,
  stepHoldCapMicros: 400,
  coldStartMicros: 100,
};

let counter = 0;
const turn = (): string => `turn-${String((counter += 1))}`;
const warm = (nowMs = NOW): InstallState => newInstall({ tier: 'probation', warm: true, nowMs }, LIM);
const admitReq = (over: Partial<AdmitRequest> = {}): AdmitRequest => ({
  turnId: turn(),
  sessionId: 's1',
  crisisEvidence: false,
  estMicros: 0,
  tier: 'probation',
  nowMs: NOW,
  ...over,
});
const settleReq = (over: Partial<SettleRequest>): SettleRequest => ({
  turnId: 'none',
  step: 1,
  micros: 0,
  l2Micros: 0,
  crisis: false,
  l2Crisis: false,
  tier: 'probation',
  nowMs: NOW,
  ...over,
});

/** Admits and returns the stored state; throws when the turn was not admitted. */
function admitted(s: InstallState | null, req: AdmitRequest): InstallState {
  const t = admitTurn(s, req, LIM);
  if (!t.result.ok || t.next === null) throw new Error(`not admitted: ${JSON.stringify(t.result)}`);
  return t.next;
}

/** A state whose pool is at `tokens`, with one running session that last spoke at `NOW`. */
function running(tokens: number): InstallState {
  const s = admitted(warm(), admitReq());
  return { ...s, tokens, ts: NOW };
}

describe('pool arithmetic', () => {
  const pool = { capMicros: 1_000, ratePerDayMicros: 1_000 };

  test('SG-LIMIT-004 refill is continuous, capped, and independent of how often it is read', () => {
    const once = refill({ tokens: 0, ts: NOW }, pool, NOW + DAY_MS / 2);
    expect(once.tokens).toBe(500);
    let often = { tokens: 0, ts: NOW };
    for (let t = NOW; t <= NOW + DAY_MS / 2; t += 1_000) often = refill(often, pool, t);
    expect(often.tokens).toBe(500);
    expect(refill({ tokens: 900, ts: NOW }, pool, NOW + DAY_MS)).toEqual({ tokens: 1_000, ts: NOW + DAY_MS });
    expect(refill({ tokens: -2_000, ts: NOW }, pool, NOW + DAY_MS).tokens).toBe(-1_000);
    expect(refill({ tokens: 5, ts: NOW }, pool, NOW - 10)).toEqual({ tokens: 5, ts: NOW });
  });

  test('SG-LIMIT-007 the retry time is when the pool is back above zero, never zero', () => {
    expect(retryAfterMs(0, pool)).toBe(DAY_MS / 1_000);
    expect(retryAfterMs(-499, pool)).toBe(DAY_MS / 2);
    expect(retryAfterMs(50, pool)).toBeGreaterThanOrEqual(1_000);
    expect(retryAfterMs(-10, { capMicros: 1, ratePerDayMicros: 0 })).toBe(DAY_MS);
  });

  test('SG-LIMIT-033 a step is estimated from its input and a full reply at list price; unpriced models estimate 0', () => {
    const price = {
      inPerMTok: 1,
      outPerMTok: 5,
      cacheReadPerMTok: 0.1,
      cacheWrite5mPerMTok: 1.25,
      cacheWrite1hPerMTok: 2,
    };
    const caps = { price, tokenizer: { exact: false, charsPerToken: 4 } };
    expect(estimateStepMicros({ caps, inputChars: 4_000, maxOutputTokens: 2_048 })).toBe(1_000 + 10_240);
    expect(estimateEmittedMicros({ caps, inputChars: 4_000, emittedChars: 400 })).toBe(1_000 + 500);
    const free = { tokenizer: { exact: false, charsPerToken: 4 } };
    expect(estimateStepMicros({ caps: free, inputChars: 4_000, maxOutputTokens: 2_048 })).toBe(0);
    expect(estimateStepMicros({ caps: undefined, inputChars: 9, maxOutputTokens: 9 })).toBe(0);
  });
});

describe('admitTurn: sessions, soft landing and grace', () => {
  test('SG-LIMIT-001 SG-LIMIT-013 an admitted turn takes one ring slot and a replay changes nothing', () => {
    const req = admitReq({ estMicros: 9_999 });
    const t = admitTurn(warm(), req, LIM);
    expect(t.result).toMatchObject({ ok: true, seq: 1, windDown: false, holdMicros: 400 });
    expect(t.next?.ring).toHaveLength(1);
    expect(admitTurn(t.next, req, LIM)).toEqual({ result: { ok: false, code: 'duplicate' }, next: null });
  });

  test('SG-LIMIT-007 a new session on an empty pool gets a soft landing with a retry time and writes nothing', () => {
    const empty: InstallState = { ...warm(), tokens: -100 };
    const t = admitTurn(empty, admitReq(), LIM);
    expect(t.next).toBeNull();
    expect(t.result).toEqual({
      ok: false,
      code: 'soft-landing',
      retryAfterMs: Math.ceil((101 * DAY_MS) / 1_000),
    });
    // Once the pool has refilled past zero the same person is admitted again.
    const later = admitTurn(empty, admitReq({ nowMs: NOW + DAY_MS / 2 }), LIM);
    expect(later.result).toMatchObject({ ok: true });
  });

  test('SG-LIMIT-005 SG-LIMIT-006 SPEC-006/P7 a running session on an empty pool keeps going for its grace, with the wind-down note', () => {
    let s = running(-50);
    for (let k = 1; k <= LIM.graceTurns; k += 1) {
      const t = admitTurn(s, admitReq({ nowMs: NOW + k * MIN }), LIM);
      expect(t.result).toMatchObject({ ok: true, windDown: true });
      if (t.next === null) throw new Error('no state');
      // Keep the pool at or below zero so every one of these turns is a grace turn.
      s = { ...t.next, tokens: -50, ts: NOW + k * MIN };
    }
    const after = admitTurn(s, admitReq({ nowMs: NOW + 5 * MIN }), LIM);
    expect(after.result).toMatchObject({ ok: false, code: 'soft-landing' });
    expect(after.next).toBeNull();
  });

  test('SG-LIMIT-005 a pool that recovers inside the session resets the grace and drops the note', () => {
    const one = admitted(running(-50), admitReq({ nowMs: NOW + MIN }));
    expect(one.session?.grace).toBe(1);
    const t = admitTurn({ ...one, tokens: 200, ts: NOW + 2 * MIN }, admitReq({ nowMs: NOW + 2 * MIN }), LIM);
    expect(t.result).toMatchObject({ ok: true, windDown: false });
    expect(t.next?.session?.grace).toBe(0);
  });

  test('SG-LIMIT-004 a session that idled 30 minutes, or a new session id, is a new session', () => {
    const s = running(-50);
    const idle = admitTurn(s, admitReq({ nowMs: NOW + LIM.sessionIdleMs }), LIM);
    expect(idle.result).toMatchObject({ ok: false, code: 'soft-landing' });
    const other = admitTurn(s, admitReq({ sessionId: 's2', nowMs: NOW + MIN }), LIM);
    expect(other.result).toMatchObject({ ok: false, code: 'soft-landing' });
    expect(admitTurn(s, admitReq({ nowMs: NOW + MIN }), LIM).result).toMatchObject({ ok: true });
  });

  test('SG-LIMIT-005 the probation abuse floor: a session one whole cap in debt lands softly even inside its grace', () => {
    const t = admitTurn(running(-LIM.tiers.probation.capMicros), admitReq({ nowMs: NOW + 1 }), LIM);
    expect(t.result).toMatchObject({ ok: false, code: 'soft-landing' });
    // Open holds count toward the floor: many unsettled turns in flight cannot run a pool past it.
    let s = running(-250);
    const cap = LIM.stepHoldCapMicros;
    s = admitted(s, admitReq({ estMicros: cap, nowMs: NOW + 1 }));
    expect(openHolds(s, LIM, NOW + 1)).toBe(cap + LIM.minStepMicros);
    s = admitted({ ...s, tokens: -250 }, admitReq({ estMicros: cap, nowMs: NOW + 2 }));
    const third = admitTurn({ ...s, tokens: -250 }, admitReq({ nowMs: NOW + 3 }), LIM);
    expect(third.result).toMatchObject({ ok: false, code: 'soft-landing' });
    // A hold nobody settled stops counting after its time to live.
    expect(openHolds(s, LIM, NOW + 2 + LIM.holdTtlMs)).toBe(0);
  });

  test('SG-LIMIT-030 an install with no row starts at the cold-start balance, not a full pool', () => {
    const t = admitTurn(null, admitReq(), LIM);
    expect(t.next).toMatchObject({ tokens: LIM.coldStartMicros, tier: 'probation' });
    expect(newInstall({ tier: 'probation', warm: true, nowMs: NOW }, LIM).tokens).toBe(1_000);
  });
});

describe('admitTurn: crisis turns bypass the pools', () => {
  test('SG-LIMIT-014 SPEC-006/P4 a crisis turn is admitted on an empty pool, past the grace and past the floor, and never changes the normal balance', () => {
    for (const tokens of [0, -50, -10 * LIM.tiers.probation.capMicros]) {
      const s: InstallState = { ...running(tokens), session: { id: 's1', last: NOW, grace: 99 } };
      const t = admitTurn(s, admitReq({ crisisEvidence: true, sessionId: 'new', nowMs: NOW + 1 }), LIM);
      expect(t.result).toMatchObject({ ok: true, windDown: false, safety: 'ok' });
      expect(t.next?.tokens).toBe(tokens);
      expect(t.next?.session).toEqual(s.session);
      expect(t.next?.crisisUntil).toBe(NOW + 1 + LIM.crisisTtlMs);
    }
  });

  test('SG-LIMIT-023 a live crisisUntil exempts later turns too, until it lapses', () => {
    const s: InstallState = { ...running(-50), crisisUntil: NOW + 1_000, session: null };
    expect(admitTurn(s, admitReq({ nowMs: NOW + 999 }), LIM).result).toMatchObject({ ok: true });
    expect(admitTurn(s, admitReq({ nowMs: NOW + 1_000 }), LIM).result).toMatchObject({
      ok: false,
      code: 'soft-landing',
    });
  });

  test('SG-LIMIT-014 the safety bucket reports its level and still never refuses', () => {
    let s = warm();
    const levels: string[] = [];
    for (let k = 0; k < 5; k += 1) {
      const t = admitTurn(s, admitReq({ crisisEvidence: true, nowMs: NOW + k }), LIM);
      if (!t.result.ok || t.next === null) throw new Error('crisis turn refused');
      levels.push(t.result.safety);
      s = t.next;
    }
    expect(levels).toEqual(['ok', 'ok', 'ok', 'over', 'over']);
    const empty = admitTurn({ ...warm(), safety: 0 }, admitReq({ crisisEvidence: true }), LIM);
    expect(empty.result).toMatchObject({ ok: true, safety: 'empty' });
    // The count belongs to a UTC day.
    const nextDay = admitTurn(s, admitReq({ crisisEvidence: true, nowMs: NOW + DAY_MS }), LIM);
    expect(nextDay.result).toMatchObject({ ok: true, safety: 'ok' });
  });

  test('SG-LIMIT-015 a turn without relay evidence is metered as an ordinary turn whatever the device calls it', () => {
    // The transition has no "device says crisis" input at all: only `crisisEvidence` from the relay's L0.
    const t = admitTurn({ ...warm(), tokens: 0 }, admitReq({ crisisEvidence: false }), LIM);
    expect(t.result).toMatchObject({ ok: false, code: 'soft-landing' });
  });
});

describe('claimStep: one claim per step', () => {
  test('SG-LIMIT-028 SG-LIMIT-013 step n + 1 is claimed once; a replay, a skipped step and an unknown turn are refused', () => {
    const req = admitReq();
    const s1 = admitted(warm(), req);
    const c2 = claimStep(s1, { turnId: req.turnId, step: 2, nowMs: NOW + 1 });
    expect(c2.result).toMatchObject({ ok: true, seq: 2 });
    expect(claimStep(c2.next, { turnId: req.turnId, step: 2, nowMs: NOW + 2 })).toEqual({
      result: { ok: false, code: 'duplicate' },
      next: null,
    });
    expect(claimStep(c2.next, { turnId: req.turnId, step: 1, nowMs: NOW + 2 }).result).toMatchObject({
      code: 'duplicate',
    });
    expect(claimStep(c2.next, { turnId: req.turnId, step: 4, nowMs: NOW + 2 }).result).toMatchObject({
      code: 'unknown',
    });
    expect(claimStep(c2.next, { turnId: 'other', step: 2, nowMs: NOW + 2 }).result).toMatchObject({
      code: 'unknown',
    });
    expect(claimStep(null, { turnId: req.turnId, step: 2, nowMs: NOW }).result).toMatchObject({
      code: 'unknown',
    });
  });

  test('SG-LIMIT-003 SPEC-006/P5 a claim reads no limit: it succeeds on an empty pool, past the grace and past the floor', () => {
    const req = admitReq();
    const s = admitted(warm(), req);
    const broke: InstallState = { ...s, tokens: -99_999, session: { id: 's1', last: NOW, grace: 99 } };
    expect(claimStep(broke, { turnId: req.turnId, step: 2, nowMs: NOW + 1 }).result).toMatchObject({
      ok: true,
    });
  });

  test('SG-LIMIT-028 a turn pushed out of the 8-slot ring can no longer be claimed', () => {
    const req = admitReq();
    let s = admitted(warm(), req);
    for (let k = 0; k < RING_SLOTS; k += 1) s = admitted(s, admitReq({ nowMs: NOW + k }));
    expect(s.ring).toHaveLength(RING_SLOTS);
    expect(claimStep(s, { turnId: req.turnId, step: 2, nowMs: NOW + 99 }).result).toMatchObject({
      code: 'unknown',
    });
  });
});

describe('settleStep', () => {
  test('SG-LIMIT-010 SG-LIMIT-033 SPEC-006/P2 a step is settled once: its cost leaves the pool and its hold ends', () => {
    const req = admitReq({ estMicros: 300 });
    const s = admitted(warm(), req);
    expect(openHolds(s, LIM, NOW)).toBe(300);
    const t = settleStep(s, settleReq({ turnId: req.turnId, micros: 120, l2Micros: 7 }), LIM);
    expect(t.result).toEqual({ applied: true });
    expect(t.next).toMatchObject({ tokens: 880, safety: LIM.safety.capMicros - 7 });
    expect(openHolds(t.next ?? s, LIM, NOW)).toBe(0);
    // The same step again changes nothing (a retried settlement, or a second isolate).
    expect(settleStep(t.next, settleReq({ turnId: req.turnId, micros: 120 }), LIM)).toEqual({
      result: { applied: false },
      next: null,
    });
  });

  test('SG-LIMIT-010 SPEC-006/P2 a turn that has left the ring is still charged: a debit is never skipped', () => {
    const t = settleStep(warm(), settleReq({ turnId: 'gone', micros: 40 }), LIM);
    expect(t.next?.tokens).toBe(960);
    // An install with no row at all is charged against its cold-start balance.
    expect(settleStep(null, settleReq({ turnId: 'gone', micros: 40 }), LIM).next?.tokens).toBe(60);
  });

  test('SG-LIMIT-014 SPEC-006/P4 a crisis turn is paid from the safety bucket and leaves the normal pool untouched', () => {
    const req = admitReq({ crisisEvidence: true });
    const s = admitted(warm(), req);
    const t = settleStep(s, settleReq({ turnId: req.turnId, micros: 500, l2Micros: 0 }), LIM);
    expect(t.next).toMatchObject({ tokens: 1_000, safety: LIM.safety.capMicros - 500 });
    // The slot decides, not the caller: an ordinary turn settled with `crisis: true` still pays normally.
    const plain = admitReq();
    const p = admitted(warm(), plain);
    expect(
      settleStep(p, settleReq({ turnId: plain.turnId, micros: 500, crisis: true }), LIM).next?.tokens,
    ).toBe(500);
  });

  test('SG-LIMIT-023 an L2 crisis label keeps the install crisis-evidenced for 72 h', () => {
    const t = settleStep(warm(), settleReq({ l2Crisis: true, nowMs: NOW + 5 }), LIM);
    expect(t.next?.crisisUntil).toBe(NOW + 5 + LIM.crisisTtlMs);
  });
});

/** mulberry32: a tiny seeded generator, so a failing history can be replayed from its seed. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

class History {
  s: InstallState | null = null;
  now = NOW;
  readonly open: { turnId: string; step: number }[] = [];
  readonly next: () => number;
  constructor(next: () => number) {
    this.next = next;
  }
  store(s: InstallState | null): void {
    if (s !== null) this.s = s;
  }
  wait(ms: number): void {
    this.now += ms;
  }
}

const balance = (s: InstallState, now: number): number =>
  refill({ tokens: s.tokens, ts: s.ts }, LIM.tiers.probation, now).tokens;

/** SPEC-006/P7: a soft landing needs a new session, a used-up grace, or the abuse floor. */
function expectRefusalAllowed(before: InstallState, req: AdmitRequest): void {
  const cur = before.session;
  const same = cur !== null && cur.id === req.sessionId && req.nowMs - cur.last < LIM.sessionIdleMs;
  const graceUsed = cur !== null && cur.grace >= LIM.graceTurns;
  const floor =
    balance(before, req.nowMs) - openHolds(before, LIM, req.nowMs) <= -LIM.tiers.probation.capMicros;
  expect(!same || graceUsed || floor).toBe(true);
  // And never while the pool is above zero.
  expect(balance(before, req.nowMs) > 0 && !floor).toBe(false);
}

function admitOne(h: History, i: number): void {
  const req = admitReq({ nowMs: h.now, sessionId: h.next() < 0.9 ? 's1' : `s${String(i)}` });
  const before = h.s;
  const t = admitTurn(before, req, LIM);
  if (t.result.ok) h.open.push({ turnId: req.turnId, step: 1 });
  else if (before !== null) expectRefusalAllowed(before, req);
  h.store(t.next);
}

/** SPEC-006/P2: an open step is charged exactly its cost, once. */
function settleOne(h: History): void {
  const k = Math.floor(h.next() * h.open.length);
  const [step] = h.open.splice(k, 1);
  if (step === undefined || h.s === null) return;
  const micros = Math.floor(h.next() * 400);
  const req = settleReq({ turnId: step.turnId, step: step.step, micros, nowMs: h.now });
  const inRing = h.s.ring.some((x) => x.t === step.turnId);
  const prev = balance(h.s, h.now);
  const t = settleStep(h.s, req, LIM);
  expect(t.result.applied).toBe(true);
  if (t.next === null) throw new Error('a settlement wrote nothing');
  expect(t.next.tokens).toBe(prev - micros);
  h.store(t.next);
  if (inRing) expect(settleStep(t.next, req, LIM)).toEqual({ result: { applied: false }, next: null });
}

describe('model-based: random histories of admit, settle, replay and time', () => {
  test('SPEC-006/P2 SPEC-006/P7 SG-LIMIT-005 SG-LIMIT-010 every served step is charged exactly once, and no turn is refused inside its grace', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const h = new History(rng(seed));
      for (let i = 0; i < 150; i += 1) {
        const roll = h.next();
        if (roll < 0.15) h.wait(Math.floor(h.next() * 45 * MIN));
        else if (roll < 0.6) admitOne(h, i);
        else if (h.open.length > 0) settleOne(h);
        expect(h.s?.tokens ?? 0).toBeLessThanOrEqual(LIM.tiers.probation.capMicros);
      }
    }
  });
});
