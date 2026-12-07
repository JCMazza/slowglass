/**
 * The /v1/turn admission gate against the real InstallDO (workerd, SQLite-backed): SPEC-006 W5-S1a.
 * Every install id is fresh per test, so Durable Object state never leaks between tests.
 */
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, test } from 'vitest';
import { InstallId } from '@slowglass/contracts';
import type { Env, RelayConfig } from '../core/env';
import type { AdmitRequest, AdmitResult } from '../do/install';
import { uuid7, SESSION } from '../testing/requests';
import { admitStep, type AdmissionDeps, type StepInput } from './admit';
import { checkLease } from './lease/index';
import { mintInstallToken, PUBLIC_DEV_HMAC_KEY } from './token/index';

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

/** Real InstallDO admits, with a call log (names only) to prove which DO was used and how often. */
function realDo(): AdmissionDeps & { readonly calls: string[] } {
  const calls: string[] = [];
  return {
    cfg,
    calls,
    admit: (name: string, req: AdmitRequest): Promise<AdmitResult> => {
      calls.push(name);
      return baseEnv.INSTALL.getByName(name).admit(req);
    },
  };
}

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
  await baseEnv.INSTALL.getByName(freshIid()).admit({
    turnId: uuid7(),
    step: 1,
    sessionId: SESSION,
    crisisEvidence: false,
    nowMs: NOW,
  });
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
    const again = await baseEnv.INSTALL.getByName(iid).admit({
      turnId: input.turnId,
      step: 1,
      sessionId: input.sessionId,
      crisisEvidence: false,
      nowMs: NOW,
    });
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

  test('SG-LIMIT-023 SG-LIMIT-003 a turn admitted on a live crisisUntil stays crisis-evidenced on later steps (no DO call)', async () => {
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
    const down: AdmissionDeps = {
      cfg,
      admit: (name) => {
        calls.push(name);
        return Promise.reject(new Error('do unavailable'));
      },
    };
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

describe('admitStep, later steps (lease, 0 DO calls)', () => {
  test('SG-LIMIT-003 SG-LIMIT-016 step 2 rides the lease with a valid token and makes no DO call', async () => {
    const deps = realDo();
    const iid = freshIid();
    const auth = await tokenFor(iid);
    const first = step1(auth);
    const r1 = await admitStep(deps, first);
    if (!r1.ok) throw new Error('not admitted');
    const r2 = await admitStep(deps, { ...first, step: 2, lease: r1.value.nextLease, nowMs: NOW + 1_000 });
    expect(r2).toMatchObject({ ok: true, value: { grant: { iid, seq: 1, stepsLeft: 2 }, degraded: false } });
    expect(deps.calls).toEqual([iid]);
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
  });
});
