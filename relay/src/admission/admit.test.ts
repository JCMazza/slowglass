/**
 * The /v1/turn admission gate against the real InstallDO (workerd, SQLite-backed): SPEC-006.
 * Every install id is fresh per test, so Durable Object state never leaks between tests.
 */
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, test } from 'vitest';
import { InstallId } from '@slowglass/contracts';
import { DEV_HMAC_KEY, type Env, type RelayConfig } from '../core/env';
import type { AdmitRequest, AdmitResult, ClaimRequest, ClaimResult } from '../do/install';
import { uuid7, SESSION } from '../testing/requests';
import { admitStep, type AdmissionDeps, type StepInput } from './admit';
import { checkLease, createSpentLeases, mintLease } from './lease/index';
import { mintInstallToken } from './token/index';

const PUBLIC_DEV_HMAC_KEY = DEV_HMAC_KEY;

const baseEnv = env as unknown as Env;
const NOW = 1_765_000_000_000;
const HOUR = 3_600_000;
const cfg: Pick<RelayConfig, 'environment' | 'hmacKey'> = {
  environment: 'dev',
  hmacKey: 'test-only-relay-hmac-key-0123456789abcdef',
};

/** A fresh random install id (64 lowercase hex) per call. */
const freshIid = (): InstallId =>
  InstallId.parse(
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(''),
  );

/**
 * The real InstallDO, with call logs (names only) to prove which DO was used and how often: `calls` for
 * admits (step 1), `claims` for later steps. Each call of `realDo()` has its own spent set, as a separate
 * relay isolate would.
 */
function realDo(): AdmissionDeps & { readonly calls: string[]; readonly claims: string[] } {
  const calls: string[] = [];
  const claims: string[] = [];
  return {
    cfg,
    calls,
    claims,
    spent: createSpentLeases(),
    admit: (name: string, req: AdmitRequest): Promise<AdmitResult> => {
      calls.push(name);
      return baseEnv.INSTALL.getByName(name).admit(req);
    },
    claim: (name: string, req: ClaimRequest): Promise<ClaimResult> => {
      claims.push(name);
      return baseEnv.INSTALL.getByName(name).claim(req);
    },
  };
}

/** An InstallDO that cannot be reached, for either call. */
const downDo = (calls: string[] = []): AdmissionDeps => ({
  cfg,
  spent: createSpentLeases(),
  admit: (name) => {
    calls.push(name);
    return Promise.reject(new Error('do unavailable'));
  },
  claim: (name) => {
    calls.push(name);
    return Promise.reject(new Error('do unavailable'));
  },
});

const admitReq = (over: Partial<AdmitRequest> = {}): AdmitRequest => ({
  turnId: uuid7(),
  sessionId: SESSION,
  crisisEvidence: false,
  estMicros: 0,
  tier: 'probation',
  nowMs: NOW,
  ...over,
});

async function tokenFor(
  iid: InstallId,
  over: Partial<{ nowMs: number; ttlMs: number }> = {},
): Promise<string> {
  return `Bearer ${await mintInstallToken(cfg, { iid, tier: 'probation', nowMs: NOW, ...over })}`;
}

const step1 = (authorization: string | null, over: Partial<StepInput> = {}): StepInput => ({
  authorization,
  turnId: uuid7(),
  sessionId: SESSION,
  step: 1,
  crisisEvidence: false,
  maxSteps: 4,
  nowMs: NOW,
  ...over,
});

// The first DO call in a file loads the Worker's main module (all adapters) cold; under a parallel run that
// alone can pass the 5 s test timeout. turn.test.ts pays the same cost at import time.
beforeAll(async () => {
  await baseEnv.INSTALL.getByName(freshIid()).admit(admitReq());
}, 60_000);

describe('admitStep, step 1 (InstallDO.admit)', () => {
  test('SG-LIMIT-001 SG-LIMIT-002 SG-LIMIT-016 a valid token is admitted with a signed lease for step 2', async () => {
    const deps = realDo();
    const iid = freshIid();
    const input = step1(await tokenFor(iid));
    const r = await admitStep(deps, input);
    if (!r.ok) throw new Error('not admitted');
    expect(r.value).toMatchObject({
      grant: { v: 1, iid, turnId: input.turnId, sessionId: SESSION, seq: 1, stepsLeft: 3 },
      tier: 'probation',
      crisis: false,
      degraded: false,
    });
    expect(deps.calls).toEqual([iid]);
    const lease = await checkLease(cfg.hmacKey, r.value.nextLease, {
      turnId: input.turnId,
      sessionId: SESSION,
      step: 2,
      nowMs: NOW + 1,
      iid,
    });
    expect(lease).toMatchObject({ ok: true, value: { step: 2, stepsLeft: 2, seq: 1 } });
  });

  test('SG-LIMIT-019 the DO is named by the verified install id, never by the client sessionId', async () => {
    const deps = realDo();
    const iid = freshIid();
    const input = step1(await tokenFor(iid), { sessionId: uuid7() });
    expect((await admitStep(deps, input)).ok).toBe(true);
    expect(deps.calls).toEqual([iid]);
    // That DO now holds the turn: admitting it again there directly is a duplicate.
    const again = await baseEnv.INSTALL.getByName(iid).admit(
      admitReq({ turnId: input.turnId, sessionId: input.sessionId }),
    );
    expect(again).toEqual({ ok: false, code: 'duplicate' });
  });

  test('SG-LIMIT-018 SPEC-006/P10 an expired token gets TokenExpired and no DO call', async () => {
    const deps = realDo();
    const auth = await tokenFor(freshIid(), { nowMs: NOW - 2 * HOUR, ttlMs: HOUR });
    expect(await admitStep(deps, step1(auth))).toMatchObject({
      ok: false,
      error: { kind: 'network', code: 'TokenExpired' },
    });
    expect(deps.calls).toEqual([]);
  });

  test('SG-LIMIT-017 SG-LIMIT-020 SPEC-006/P10 missing, tampered, wrong-audience and dev-key tokens: AttestationFailed, no DO call', async () => {
    const iid = freshIid();
    const good = await tokenFor(iid);
    const wrongAud = `Bearer ${await mintInstallToken(
      { ...cfg, environment: 'production' },
      { iid, tier: 'member', nowMs: NOW },
    )}`;
    const tampered = `${good.slice(0, 20)}${good[20] === 'A' ? 'B' : 'A'}${good.slice(21)}`;
    const cases: { deps: AdmissionDeps & { calls: string[] }; auth: string | null }[] = [
      { deps: realDo(), auth: null },
      { deps: realDo(), auth: 'Bearer' },
      { deps: realDo(), auth: tampered },
      { deps: realDo(), auth: wrongAud },
    ];
    // Production relay that somehow runs on the public dev key: every token is refused (SG-LIMIT-020).
    const prodDev = { environment: 'production', hmacKey: PUBLIC_DEV_HMAC_KEY } as const;
    const prodDeps = { ...realDo(), cfg: prodDev };
    const prodToken = `Bearer ${await mintInstallToken(prodDev, { iid, tier: 'probation', nowMs: NOW })}`;
    cases.push({ deps: prodDeps, auth: prodToken });
    for (const c of cases) {
      const r = await admitStep(c.deps, step1(c.auth, { crisisEvidence: true }));
      expect(r).toMatchObject({ ok: false, error: { kind: 'network', code: 'AttestationFailed' } });
      expect(c.deps.calls).toEqual([]);
    }
  });

  test('SG-LIMIT-013 SG-RELAY-016 a replayed clientTurnId is rejected and changes nothing (idempotent)', async () => {
    const deps = realDo();
    const auth = await tokenFor(freshIid());
    const input = step1(auth);
    expect(await admitStep(deps, input)).toMatchObject({ ok: true, value: { grant: { seq: 1 } } });
    for (const crisisEvidence of [false, true]) {
      expect(await admitStep(deps, { ...input, crisisEvidence })).toEqual({
        ok: false,
        error: {
          kind: 'validation',
          code: 'SchemaMismatch',
          boundary: 'worker-request',
          paths: ['clientTurnId'],
        },
      });
    }
    // The replays bumped nothing: the next new turn gets seq 2, not 4.
    expect(await admitStep(deps, step1(auth))).toMatchObject({ ok: true, value: { grant: { seq: 2 } } });
  });

  test('SG-LIMIT-019 SPEC-006/P9 two installs are isolated, even with the same clientTurnId and sessionId', async () => {
    const deps = realDo();
    const [a, b] = [freshIid(), freshIid()];
    const [ta, tb] = [await tokenFor(a), await tokenFor(b)];
    const shared = { turnId: uuid7(), sessionId: SESSION };
    const ra = await admitStep(deps, step1(ta, shared));
    const rb = await admitStep(deps, step1(tb, shared));
    expect(ra).toMatchObject({ ok: true, value: { grant: { iid: a, seq: 1 } } });
    expect(rb).toMatchObject({ ok: true, value: { grant: { iid: b, seq: 1 } } });
    // Several more turns and a replay on A never move B's seq.
    for (let i = 0; i < 5; i++) await admitStep(deps, step1(ta));
    expect((await admitStep(deps, step1(ta, shared))).ok).toBe(false);
    expect(await admitStep(deps, step1(tb))).toMatchObject({
      ok: true,
      value: { grant: { iid: b, seq: 2 } },
    });
    expect(await admitStep(deps, step1(ta))).toMatchObject({
      ok: true,
      value: { grant: { iid: a, seq: 7 } },
    });
  });
});

describe('admitStep, crisis turns', () => {
  test('SG-LIMIT-014 SG-LIMIT-023 a relay-evidenced crisis turn is admitted and keeps the install crisis-evidenced for 72 h', async () => {
    const deps = realDo();
    const iid = freshIid();
    const auth = await tokenFor(iid, { ttlMs: 100 * HOUR });
    expect(await admitStep(deps, step1(auth, { crisisEvidence: true }))).toMatchObject({
      ok: true,
      value: { crisis: true, degraded: false, grant: { seq: 1 } },
    });
    const later = await admitStep(deps, step1(auth, { nowMs: NOW + 71 * HOUR }));
    expect(later).toMatchObject({ ok: true, value: { crisis: true } });
    const after = await admitStep(deps, step1(auth, { nowMs: NOW + 73 * HOUR }));
    expect(after).toMatchObject({ ok: true, value: { crisis: false } });
  });

  test('SG-LIMIT-023 SG-LIMIT-003 a turn admitted on a live crisisUntil stays crisis-evidenced on later steps (the lease carries it)', async () => {
    const deps = realDo();
    const iid = freshIid();
    const auth = await tokenFor(iid, { ttlMs: 100 * HOUR });
    expect((await admitStep(deps, step1(auth, { crisisEvidence: true }))).ok).toBe(true);
    // A later turn with no L0 hit on its message: crisis only through the install's crisisUntil.
    const first = step1(auth, { nowMs: NOW + HOUR });
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    expect(r1.value).toMatchObject({ crisis: true, grant: { crisis: true } });
    const r2 = await admitStep(deps, { ...first, step: 2, lease: r1.value.nextLease });
    if (!r2.ok) throw new Error('step 2 refused');
    expect(r2.value).toMatchObject({ crisis: true, grant: { crisis: true } });
    const r3 = await admitStep(deps, { ...first, step: 3, lease: r2.value.nextLease });
    expect(r3).toMatchObject({ ok: true, value: { crisis: true } });
    expect(deps.calls).toEqual([iid, iid]);
    expect(deps.claims).toEqual([iid, iid]);
    // An ordinary turn's lease does not carry crisis, so its later steps are not crisis-evidenced.
    const plain = realDo();
    const other = step1(await tokenFor(freshIid()));
    const p1 = await admitStep(plain, other);
    if (!p1.ok) throw new Error('not admitted');
    expect(p1.value.grant).not.toHaveProperty('crisis');
    const p2 = await admitStep(plain, { ...other, step: 2, lease: p1.value.nextLease });
    expect(p2).toMatchObject({ ok: true, value: { crisis: false } });
  });

  test('SG-LIMIT-022 SG-LIMIT-014 when the InstallDO is unreachable a crisis turn is still admitted; an ordinary one is not', async () => {
    const calls: string[] = [];
    const down = downDo(calls);
    const auth = await tokenFor(freshIid());
    const crisis = await admitStep(down, step1(auth, { crisisEvidence: true }));
    if (!crisis.ok) throw new Error('crisis turn refused');
    expect(crisis.value).toMatchObject({ crisis: true, degraded: true, grant: { seq: 0, stepsLeft: 3 } });
    expect(typeof crisis.value.nextLease).toBe('string');
    expect(await admitStep(down, step1(auth))).toEqual({
      ok: false,
      error: { kind: 'network', code: 'HttpStatus', status: 503 },
    });
    expect(calls).toHaveLength(2);
  });
});

describe('admitStep, crisis turns on an expired token (O decision)', () => {
  const expiredFor = (iid: InstallId): Promise<string> =>
    tokenFor(iid, { nowMs: NOW - 2 * HOUR, ttlMs: HOUR });

  test('SG-LIMIT-024 SG-LIMIT-014 an L0 crisis turn on an expired but genuine token is admitted with a degraded lease', async () => {
    const deps = realDo();
    const iid = freshIid();
    const input = step1(await expiredFor(iid), { crisisEvidence: true });
    const r = await admitStep(deps, input);
    if (!r.ok) throw new Error('crisis turn refused');
    expect(r.value).toMatchObject({ crisis: true, degraded: true, grant: { iid, seq: 1, crisis: true } });
    // Admitted on the install's own DO (so the safety bucket can meter it), and still deduped.
    expect(deps.calls).toEqual([iid]);
    expect((await admitStep(deps, input)).ok).toBe(false);
    const lease = await checkLease(cfg.hmacKey, r.value.nextLease, {
      turnId: input.turnId,
      sessionId: SESSION,
      step: 2,
      nowMs: NOW + 1,
      iid,
    });
    expect(lease).toMatchObject({ ok: true, value: { step: 2, crisis: true } });
  });

  test('SG-LIMIT-024 SG-LIMIT-023 later steps ride the signed crisis flag in the lease when the token expires mid-turn', async () => {
    const deps = realDo();
    const iid = freshIid();
    // Step 1 on a valid token with a live crisisUntil (no L0 hit on this message).
    const live = await tokenFor(iid, { ttlMs: 3 * HOUR });
    expect((await admitStep(deps, step1(live, { crisisEvidence: true }))).ok).toBe(true);
    const first = step1(live, { nowMs: NOW + HOUR });
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    expect(r1.value).toMatchObject({ crisis: true, degraded: false });
    // The token has expired by step 2; the message itself has no L0 hit. The lease's flag admits it.
    const later = { ...first, step: 2, lease: r1.value.nextLease, authorization: await expiredFor(iid) };
    const r2 = await admitStep(deps, later);
    expect(r2).toMatchObject({ ok: true, value: { crisis: true, degraded: true } });
    expect(deps.calls).toEqual([iid, iid]);
  });

  test('SG-LIMIT-018 SG-LIMIT-024 SPEC-006/P10 an expired token without relay crisis evidence is refused on every step, with no DO call', async () => {
    const deps = realDo();
    const iid = freshIid();
    const valid = await tokenFor(iid);
    const first = step1(valid);
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    const expiredAuth = await expiredFor(iid);
    const tokenExpired = { ok: false, error: { kind: 'network', code: 'TokenExpired' } };
    expect(await admitStep(deps, step1(expiredAuth))).toMatchObject(tokenExpired);
    // An ordinary turn's lease carries no crisis flag, so step 2 on an expired token is refused too,
    // whether the lease is good, missing or forged.
    const step2 = { ...first, step: 2, authorization: expiredAuth };
    expect(await admitStep(deps, { ...step2, lease: r1.value.nextLease })).toMatchObject(tokenExpired);
    expect(await admitStep(deps, step2)).toMatchObject(tokenExpired);
    expect(await admitStep(deps, { ...step2, lease: 'A'.repeat(64) })).toMatchObject(tokenExpired);
    expect(deps.calls).toEqual([iid]);
  });

  test('SG-LIMIT-017 SG-LIMIT-024 SPEC-006/P10 crisis evidence never rescues a missing, malformed, forged or wrong-audience token', async () => {
    const iid = freshIid();
    const expiredAuth = await expiredFor(iid);
    const forged = `${expiredAuth.slice(0, 20)}${expiredAuth[20] === 'A' ? 'B' : 'A'}${expiredAuth.slice(21)}`;
    const otherKey = `Bearer ${await mintInstallToken(
      { environment: 'dev', hmacKey: 'another-relay-key-0123456789abcdefghij' },
      { iid, tier: 'probation', nowMs: NOW - 2 * HOUR, ttlMs: HOUR },
    )}`;
    const wrongAud = `Bearer ${await mintInstallToken(
      { ...cfg, environment: 'production' },
      { iid, tier: 'probation', nowMs: NOW - 2 * HOUR, ttlMs: HOUR },
    )}`;
    for (const authorization of [null, 'Bearer', 'Bearer !!!', forged, otherKey, wrongAud]) {
      const deps = realDo();
      const r = await admitStep(deps, step1(authorization, { crisisEvidence: true }));
      expect(r).toMatchObject({ ok: false, error: { kind: 'network', code: 'AttestationFailed' } });
      expect(deps.calls).toEqual([]);
    }
  });

  test('SG-LIMIT-024 SG-LIMIT-022 an expired token and an unreachable InstallDO together still admit a crisis turn', async () => {
    const r = await admitStep(downDo(), step1(await expiredFor(freshIid()), { crisisEvidence: true }));
    expect(r).toMatchObject({ ok: true, value: { crisis: true, degraded: true, grant: { seq: 0 } } });
  });
});

describe('admitStep, later steps (lease, one claim)', () => {
  test('SG-LIMIT-003 SG-LIMIT-016 SG-LIMIT-028 step 2 rides the lease with a valid token: one claim, its own seq', async () => {
    const deps = realDo();
    const iid = freshIid();
    const auth = await tokenFor(iid);
    const first = step1(auth);
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    const r2 = await admitStep(deps, { ...first, step: 2, lease: r1.value.nextLease, nowMs: NOW + 1_000 });
    expect(r2).toMatchObject({ ok: true, value: { grant: { iid, seq: 2, stepsLeft: 2 }, degraded: false } });
    expect(deps.calls).toEqual([iid]);
    expect(deps.claims).toEqual([iid]);
  });

  test('SG-LIMIT-021 SG-LIMIT-017 a lease used by another install, or without a token, is refused', async () => {
    const deps = realDo();
    const [a, b] = [freshIid(), freshIid()];
    const first = step1(await tokenFor(a));
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    const stolen = { ...first, step: 2, lease: r1.value.nextLease, authorization: await tokenFor(b) };
    expect(await admitStep(deps, stolen)).toMatchObject({
      ok: false,
      error: { kind: 'validation', paths: ['lease', 'binding'] },
    });
    expect(await admitStep(deps, { ...stolen, authorization: null })).toMatchObject({
      ok: false,
      error: { kind: 'network', code: 'AttestationFailed' },
    });
    expect(await admitStep(deps, { ...first, step: 2 })).toMatchObject({
      ok: false,
      error: { kind: 'validation', paths: ['lease'] },
    });
    expect(deps.calls).toEqual([a]);
    // A lease that fails its checks never reaches the InstallDO.
    expect(deps.claims).toEqual([]);
  });
});

describe('admitStep, later steps: single use and refusal order', () => {
  test('SG-LIMIT-025 a step-n lease is served once: a replay is refused as a duplicate and mints nothing', async () => {
    const deps = realDo();
    const iid = freshIid();
    const first = step1(await tokenFor(iid));
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    const step2 = { ...first, step: 2, lease: r1.value.nextLease, nowMs: NOW + 1_000 };
    const r2 = await admitStep(deps, step2);
    if (!r2.ok) throw new Error('step 2 not admitted');
    const replays = await Promise.all([1, 2, 3].map(() => admitStep(deps, step2)));
    for (const r of replays)
      expect(r).toEqual({
        ok: false,
        error: {
          kind: 'validation',
          code: 'SchemaMismatch',
          boundary: 'worker-request',
          paths: ['clientTurnId'],
        },
      });
    // The one served step 2 still continues: its step-3 lease works once, then it is spent too.
    const step3 = { ...first, step: 3, lease: r2.value.nextLease, nowMs: NOW + 2_000 };
    expect(await admitStep(deps, step3)).toMatchObject({ ok: true, value: { grant: { stepsLeft: 1 } } });
    expect(await admitStep(deps, step3)).toMatchObject({ ok: false, error: { paths: ['clientTurnId'] } });
    expect(deps.calls).toEqual([iid]);
  });

  test('SG-LIMIT-025 parallel requests on one lease: exactly one is served', async () => {
    const deps = realDo();
    const first = step1(await tokenFor(freshIid()));
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    const step2 = { ...first, step: 2, lease: r1.value.nextLease };
    const all = await Promise.all(Array.from({ length: 8 }, () => admitStep(deps, step2)));
    expect(all.filter((r) => r.ok)).toHaveLength(1);
  });

  test('SG-LIMIT-025 a refused step does not spend its lease', async () => {
    const deps = realDo();
    const [a, b] = [freshIid(), freshIid()];
    const first = step1(await tokenFor(a));
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    const step2 = { ...first, step: 2, lease: r1.value.nextLease };
    expect((await admitStep(deps, { ...step2, authorization: await tokenFor(b) })).ok).toBe(false);
    expect((await admitStep(deps, { ...step2, authorization: null })).ok).toBe(false);
    expect((await admitStep(deps, step2)).ok).toBe(true);
  });

  test('SG-LIMIT-025 the spent set is bounded: the oldest entry leaves first', () => {
    const spent = createSpentLeases(2);
    expect(['a', 'b', 'a', 'c'].map((k) => spent.spend(k))).toEqual([true, true, false, true]);
    // 'a' was evicted by 'c'; 'b' and 'c' are still held.
    expect(['b', 'c', 'a'].map((k) => spent.spend(k))).toEqual([false, false, true]);
  });

  test('SG-LIMIT-027 SG-LIMIT-021 an expired lease that is misbound or for another step is a binding or step failure, never an expiry', async () => {
    const [iid, other] = [freshIid(), freshIid()];
    const turnId = uuid7();
    const want = { turnId, sessionId: SESSION, step: 2, nowMs: NOW, iid };
    const base = {
      v: 1 as const,
      iid,
      turnId,
      sessionId: SESSION,
      stepsLeft: 2,
      step: 2,
      seq: 1,
      exp: NOW - 1,
    };
    const paths = async (over: Partial<typeof base>): Promise<readonly string[] | null> => {
      const r = await checkLease(cfg.hmacKey, await mintLease(cfg.hmacKey, { ...base, ...over }), want);
      return r.ok ? null : r.error.paths;
    };
    expect(await paths({})).toEqual(['lease', 'exp']);
    expect(await paths({ exp: 0 })).toEqual(['lease', 'exp']);
    expect(await paths({ turnId: uuid7() })).toEqual(['lease', 'binding']);
    expect(await paths({ sessionId: uuid7() })).toEqual(['lease', 'binding']);
    expect(await paths({ iid: other })).toEqual(['lease', 'binding']);
    expect(await paths({ step: 3 })).toEqual(['lease', 'step']);
    expect(await paths({ exp: NOW + 1 })).toBeNull();
  });
});
