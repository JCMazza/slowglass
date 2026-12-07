/**
 * The admission gate's limits against the real InstallDO (workerd, SQLite-backed): durable single-use step
 * leases, the soft landing, session grace and the crisis bypass (SPEC-006, W5-S1b).
 * Each `isolate()` has its own spent set, exactly as a second relay isolate or colo would, and shares the
 * Durable Object. Every install id is fresh per test.
 */
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, test } from 'vitest';
import type { InstallId } from '@slowglass/contracts';
import { RELAY_LIMITS } from '../../config/limits';
import type { Env, RelayConfig } from '../core/env';
import { freshIid, SESSION, uuid7 } from '../testing/requests';
import { admitStep, type AdmissionDeps, type StepGrant, type StepInput } from './admit';
import { createSpentLeases } from './lease/index';
import { mintInstallToken } from './token/index';

const baseEnv = env as unknown as Env;
const NOW = 1_765_000_000_000;
const cfg: Pick<RelayConfig, 'environment' | 'hmacKey'> = {
  environment: 'dev',
  hmacKey: `test-only-${'k'.repeat(40)}`,
};
const install = (iid: string) => baseEnv.INSTALL.getByName(iid);

/** One relay isolate: its own spent set, the shared InstallDO. */
const isolate = (): AdmissionDeps => ({
  cfg,
  spent: createSpentLeases(),
  admit: (name, req) => install(name).admit(req),
  claim: (name, req) => install(name).claim(req),
});

/** The same isolate once the InstallDO cannot be reached. */
const withDoDown = (deps: AdmissionDeps): AdmissionDeps => ({
  ...deps,
  admit: () => Promise.reject(new Error('do unavailable')),
  claim: () => Promise.reject(new Error('do unavailable')),
});

const tokenFor = async (iid: InstallId): Promise<string> =>
  `Bearer ${await mintInstallToken(cfg, { iid, tier: 'probation', nowMs: NOW })}`;

const step1 = (authorization: string, over: Partial<StepInput> = {}): StepInput => ({
  authorization,
  turnId: uuid7(),
  sessionId: SESSION,
  step: 1,
  crisisEvidence: false,
  maxSteps: 4,
  nowMs: NOW,
  ...over,
});

async function admitted(deps: AdmissionDeps, input: StepInput): Promise<StepGrant> {
  const r = await admitStep(deps, input);
  if (!r.ok) throw new Error(`not admitted: ${r.error.kind}`);
  return r.value;
}

const next = (input: StepInput, g: StepGrant): StepInput => ({
  ...input,
  step: input.step + 1,
  lease: g.nextLease,
});

/** Settles step 1 of a turn at no cost, as the relay does after its stream: the turn is no longer in flight. */
const settled = (iid: string, turnId: string, nowMs = NOW) =>
  install(iid).settle({
    turnId,
    step: 1,
    micros: 0,
    l2Micros: 0,
    crisis: false,
    l2Crisis: false,
    tier: 'probation',
    nowMs,
  });

/** Empties the install's normal pool by settling one large step directly on the DO. */
async function drain(iid: string, toMicros: number): Promise<void> {
  const cap = RELAY_LIMITS.tiers.probation.capMicros;
  await install(iid).register({ tier: 'probation', warm: true, nowMs: NOW });
  await install(iid).settle({
    turnId: uuid7(),
    step: 1,
    micros: cap - toMicros,
    l2Micros: 0,
    crisis: false,
    l2Crisis: false,
    tier: 'probation',
    nowMs: NOW,
  });
}

const DUPLICATE = { ok: false, error: { kind: 'validation', paths: ['clientTurnId'] } };
const SOFT = { ok: false, error: { kind: 'domain', code: 'AllowanceDeferred' } };

beforeAll(async () => {
  await install(freshIid()).register({ tier: 'probation', warm: true, nowMs: NOW });
}, 60_000);

describe('durable single-use step leases', () => {
  test('SG-LIMIT-028 SG-LIMIT-025 a step-2 lease replayed on another isolate is refused: one model call per step', async () => {
    const a = isolate();
    const b = isolate();
    const first = step1(await tokenFor(freshIid()));
    const g1 = await admitted(a, first);
    const second = next(first, g1);
    const g2 = await admitted(a, second);
    expect(g2.grant.seq).toBe(2);
    // The same lease on a second isolate (nothing in its spent set) and again on the first.
    expect(await admitStep(b, second)).toMatchObject(DUPLICATE);
    expect(await admitStep(a, second)).toMatchObject(DUPLICATE);
    // The turn itself goes on: step 3 rides the lease from step 2, on either isolate.
    expect((await admitted(b, next(second, g2))).grant.seq).toBe(3);
  });

  test('SG-LIMIT-028 of parallel replays of one lease across isolates, exactly one is served', async () => {
    const first = step1(await tokenFor(freshIid()));
    const second = next(first, await admitted(isolate(), first));
    const isolates = Array.from({ length: 8 }, isolate);
    // Two requests per isolate: 16 parallel replays over 8 spent sets.
    const results = await Promise.all([...isolates, ...isolates].map((d) => admitStep(d, second)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results.filter((x) => !x.ok)) expect(r).toMatchObject(DUPLICATE);
  });

  test('SG-LIMIT-028 SG-RELAY-032 a lease whose turn has left the ring reads as expired: the device restarts at step 1', async () => {
    const deps = isolate();
    const iid = freshIid();
    const auth = await tokenFor(iid);
    const first = step1(auth);
    const g1 = await admitted(deps, first);
    await settled(iid, first.turnId);
    for (let k = 0; k < 8; k += 1) {
      const later = step1(auth);
      await admitted(deps, later);
      await settled(iid, later.turnId);
    }
    expect(await admitStep(deps, next(first, g1))).toMatchObject({
      ok: false,
      error: { kind: 'validation', paths: ['lease', 'exp'] },
    });
  });

  test('SG-LIMIT-022 SG-LIMIT-028 a crisis step is served once even when the InstallDO is unreachable', async () => {
    const up = isolate();
    const first = step1(await tokenFor(freshIid()), { crisisEvidence: true });
    const second = next(first, await admitted(up, first));
    const down = withDoDown(up);
    const [x, y] = await Promise.all([admitStep(down, second), admitStep(down, second)]);
    expect([x.ok, y.ok].sort()).toEqual([false, true]);
    const served = x.ok ? x : y;
    expect(served).toMatchObject({ ok: true, value: { crisis: true, degraded: true, holdMicros: 0 } });
  });

  test('SG-LIMIT-022 a turn admitted while the DO was down (seq 0, no row) carries on when it is back', async () => {
    const up = isolate();
    const first = step1(await tokenFor(freshIid()), { crisisEvidence: true });
    const g1 = await admitted(withDoDown(up), first);
    expect(g1).toMatchObject({ degraded: true, grant: { seq: 0 } });
    const second = next(first, g1);
    expect(await admitStep(up, second)).toMatchObject({ ok: true, value: { degraded: true } });
    expect(await admitStep(up, second)).toMatchObject(DUPLICATE);
  });

  test('SG-LIMIT-021 SG-LIMIT-028 an ordinary step is refused when the InstallDO is unreachable (503, no model call)', async () => {
    const up = isolate();
    const first = step1(await tokenFor(freshIid()));
    const second = next(first, await admitted(up, first));
    expect(await admitStep(withDoDown(up), second)).toMatchObject({
      ok: false,
      error: { kind: 'network', status: 503 },
    });
    // The refused attempt did not spend the lease.
    expect(await admitStep(up, second)).toMatchObject({ ok: true });
  });
});

describe('soft landing and session grace', () => {
  test('SG-LIMIT-007 a new session on an empty pool gets the typed soft landing with a retry time, and nothing is written', async () => {
    const iid = freshIid();
    await drain(iid, -100);
    const deps = isolate();
    const auth = await tokenFor(iid);
    const r = await admitStep(deps, step1(auth));
    expect(r).toMatchObject(SOFT);
    if (r.ok || r.error.kind !== 'domain') throw new Error('expected the soft landing');
    expect(r.error.retryAt).toBeGreaterThan(NOW);
    // No row was written: the next admitted turn (a crisis turn) is still seq 1.
    const crisis = await admitted(deps, step1(auth, { crisisEvidence: true }));
    expect(crisis.grant.seq).toBe(1);
  });

  test('SG-LIMIT-005 SG-LIMIT-006 SPEC-006/P7 a running session is never refused inside its grace; each grace turn carries the wind-down flag', async () => {
    const iid = freshIid();
    await install(iid).register({ tier: 'probation', warm: true, nowMs: NOW });
    const deps = isolate();
    const auth = await tokenFor(iid);
    const first = step1(auth);
    const opening = await admitted(deps, first);
    expect(opening.windDown).toBe(false);
    await settled(iid, first.turnId);
    await drain(iid, -500);
    for (let k = 1; k <= RELAY_LIMITS.graceTurns; k += 1) {
      const turn = step1(auth, { nowMs: NOW + k * 1_000 });
      const g = await admitted(deps, turn);
      expect(g.windDown).toBe(true);
      await settled(iid, turn.turnId, NOW + k * 1_000);
    }
    const after = step1(auth, { nowMs: NOW + 60_000 });
    expect(await admitStep(deps, after)).toMatchObject(SOFT);
    // A lease already issued is never refused for quota (SPEC-006/P5).
    const last = step1(auth, { crisisEvidence: true, nowMs: NOW + 61_000 });
    const g = await admitted(deps, last);
    expect(await admitStep(deps, next(last, g))).toMatchObject({ ok: true });
  });

  test('SG-LIMIT-014 SG-LIMIT-023 SPEC-006/P4 a crisis turn is admitted on an empty pool and keeps later turns admitted', async () => {
    const iid = freshIid();
    await drain(iid, -RELAY_LIMITS.tiers.probation.capMicros * 3);
    const deps = isolate();
    const auth = await tokenFor(iid);
    expect(await admitStep(deps, step1(auth))).toMatchObject(SOFT);
    const g = await admitted(deps, step1(auth, { crisisEvidence: true }));
    expect(g).toMatchObject({ crisis: true, windDown: false, safety: 'ok', degraded: false });
    // The install is crisis-evidenced now: the next turn needs no L0 hit to be admitted.
    expect(await admitted(deps, step1(auth, { nowMs: NOW + 1 }))).toMatchObject({ crisis: true });
  });

  test('SG-LIMIT-030 SG-LIMIT-032 an install with no row starts at the cold-start balance, not a full pool', async () => {
    const iid = freshIid();
    const deps = isolate();
    const auth = await tokenFor(iid);
    await admitted(deps, step1(auth));
    await install(iid).settle({
      turnId: uuid7(),
      step: 1,
      micros: RELAY_LIMITS.coldStartMicros,
      l2Micros: 0,
      crisis: false,
      l2Crisis: false,
      tier: 'probation',
      nowMs: NOW,
    });
    expect(await admitStep(deps, step1(auth, { sessionId: uuid7() }))).toMatchObject(SOFT);
  });
});

describe('what a lease carries to later steps', () => {
  test('SG-LIMIT-006 every step of a wind-down turn carries the wind-down flag, signed into its lease', async () => {
    const iid = freshIid();
    await install(iid).register({ tier: 'probation', warm: true, nowMs: NOW });
    const deps = isolate();
    const auth = await tokenFor(iid);
    const opening = step1(auth);
    const g0 = await admitted(deps, opening);
    // A turn inside the allowance: no step carries the flag.
    expect(await admitted(deps, next(opening, g0))).toMatchObject({ windDown: false });
    await settled(iid, opening.turnId);
    await drain(iid, -500);
    const winding = step1(auth, { nowMs: NOW + 1_000 });
    const g1 = await admitted(deps, winding);
    expect(g1.windDown).toBe(true);
    // Steps 2 and 3 (a tool-loop follow-up, a continuation) on another isolate: still winding down.
    const second = next(winding, g1);
    const g2 = await admitted(isolate(), second);
    expect(g2.windDown).toBe(true);
    expect(await admitted(isolate(), next(second, g2))).toMatchObject({ windDown: true });
  });

  test('SG-LIMIT-023 SG-SAFE-008 an L2 crisis label settled on step 1 makes steps 2..n crisis-evidenced on any isolate, though the step-1 lease has no flag', async () => {
    const iid = freshIid();
    const first = step1(await tokenFor(iid));
    const g1 = await admitted(isolate(), first);
    expect(g1.crisis).toBe(false);
    expect(g1.grant.crisis).toBeUndefined();
    // Step 1 settles after its stream: L2 labelled the message `crisis` while it ran.
    await install(iid).settle({
      turnId: first.turnId,
      step: 1,
      micros: 0,
      l2Micros: 0,
      crisis: false,
      l2Crisis: true,
      tier: 'probation',
      nowMs: NOW,
    });
    // Step 2 on another isolate, with the lease signed before the verdict.
    const second = next(first, g1);
    const g2 = await admitted(isolate(), second);
    expect(g2.crisis).toBe(true);
    expect(g2.grant.crisis).toBe(true);
    // The lease it mints carries the flag, so step 3 survives an unreachable InstallDO (SG-LIMIT-022).
    const g3 = await admitted(withDoDown(isolate()), next(second, g2));
    expect(g3).toMatchObject({ crisis: true, degraded: true });
  });

  test('SG-LIMIT-023 a later step of an ordinary turn stays ordinary: no label, no crisis evidence', async () => {
    const iid = freshIid();
    const first = step1(await tokenFor(iid));
    const g1 = await admitted(isolate(), first);
    await settled(iid, first.turnId);
    const g2 = await admitted(isolate(), next(first, g1));
    expect(g2.crisis).toBe(false);
    expect(g2.grant.crisis).toBeUndefined();
  });

  test("SG-LIMIT-038 SG-LIMIT-022 a crisis step served without the InstallDO gets seq 0, never an earlier step's seq", async () => {
    const up = isolate();
    const first = step1(await tokenFor(freshIid()), { crisisEvidence: true });
    const g1 = await admitted(up, first);
    expect(g1.grant.seq).toBeGreaterThan(0);
    const second = next(first, g1);
    const g2 = await admitted(withDoDown(up), second);
    expect(g2).toMatchObject({ crisis: true, degraded: true, grant: { seq: 0 } });
    // The turn carries on when the DO is still away, and is still served once.
    const third = next(second, g2);
    expect(await admitted(withDoDown(up), third)).toMatchObject({ degraded: true, grant: { seq: 0 } });
    expect(await admitStep(withDoDown(up), third)).toMatchObject(DUPLICATE);
  });
});
