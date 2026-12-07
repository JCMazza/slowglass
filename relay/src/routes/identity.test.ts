/**
 * /v1/challenge, /v1/register and /v1/refresh in workerd (SPEC-006 SG-LIMIT-011, SG-LIMIT-029..032): the
 * real Worker entry for the whole flow, and the handlers with a fake clock for the time rules. There is no
 * account anywhere in this flow: the only input is a relay-signed challenge.
 */
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, test } from 'vitest';
import { ChallengeResponse, RefreshResponse, RegisterResponse } from '@slowglass/contracts';
import { createFakeClock, createMemorySink, createTestLogger } from '@slowglass/core/testing';
import { DAY_MS, RELAY_LIMITS } from '../../config/limits';
import { mintInstallToken, verifyInstallToken } from '../admission/index';
import { parseEnv, type Env } from '../core/env';
import worker from '../index';
import { freshIid, turnBody, uuid7 } from '../testing/requests';
import { storedInstall } from '../testing/stored';
import { handleChallenge } from './challenge';
import { handleRefresh, type RefreshDeps } from './refresh';
import { addressBlock, handleRegister, type RegisterDeps } from './register';

const baseEnv = env as unknown as Env;
const fixtureEnv: Env = { ...baseEnv, LLM_MODE: 'fixture' };
const parsed = parseEnv(fixtureEnv);
if (!parsed.ok) throw new Error('env');
const cfg = parsed.value;
const NOW = 1_765_000_000_000;
const BASE = 'http://relay.test';

/** A distinct caller address per call, so tests never share a registration window or a pre-filter key. */
let callers = 0;
const address = (): string => {
  callers += 1;
  return `198.51.100.${String(callers % 250)}:${uuid7()}`;
};

interface Call {
  readonly method?: 'GET' | 'POST';
  readonly body?: unknown;
  readonly auth?: string;
  readonly ip?: string;
}

function request(path: string, c: Call = {}): Request {
  const headers = new Headers({ 'cf-connecting-ip': c.ip ?? address() });
  if (c.auth !== undefined) headers.set('authorization', c.auth);
  const init: RequestInit = { method: c.method ?? 'POST', headers };
  if (c.body !== undefined) init.body = typeof c.body === 'string' ? c.body : JSON.stringify(c.body);
  return new Request(`${BASE}${path}`, init);
}

async function call(path: string, c: Call = {}): Promise<Response> {
  const exec = createExecutionContext();
  const res = await worker.fetch(request(path, c), fixtureEnv, exec);
  const text = await res.text();
  await waitOnExecutionContext(exec);
  return new Response(text, { status: res.status, headers: res.headers });
}

async function challenge(ip?: string): Promise<string> {
  const res = await call('/v1/challenge', { method: 'GET', ...(ip === undefined ? {} : { ip }) });
  return ChallengeResponse.parse(await res.json()).challenge;
}

async function register(ip?: string): Promise<RegisterResponse> {
  const o = ip === undefined ? {} : { ip };
  const res = await call('/v1/register', { body: { v: 1, challenge: await challenge(ip) }, ...o });
  expect(res.status).toBe(200);
  return RegisterResponse.parse(await res.json());
}

const stored = (iid: string) => storedInstall(baseEnv.INSTALL, iid);

/** Handler dependencies with a fake clock and a memory log; DO calls go to the real Durable Objects. */
function deps(startMs = NOW) {
  const clock = createFakeClock(startMs);
  const sink = createMemorySink();
  const d: RegisterDeps & RefreshDeps = {
    cfg,
    clock,
    log: createTestLogger(sink, clock),
    registration: (day, req) => baseEnv.SPEND.getByName(`${day}:${uuid7()}`).registration(req),
    windowCount: (day, req) => baseEnv.SPEND.getByName(`${day}:${uuid7()}`).windowCount(req),
    registerInstall: (name, req) => baseEnv.INSTALL.getByName(name).register(req),
    refreshInstall: (name, req) => baseEnv.INSTALL.getByName(name).refresh(req),
  };
  return { d, clock, sink };
}

beforeAll(async () => {
  await register();
}, 60_000);

describe('GET /v1/challenge', () => {
  test('SG-LIMIT-029 a challenge is handed out with its lifetime; nothing identifies the caller and nothing is stored', async () => {
    const res = await call('/v1/challenge', { method: 'GET' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toBeNull();
    const body = ChallengeResponse.parse(await res.json());
    expect(body.expiresInMs).toBe(RELAY_LIMITS.token.challengeTtlMs);
    // Two challenges differ (16 random bytes each).
    expect(await challenge()).not.toBe(body.challenge);
  });

  test('SG-LIMIT-029 the identity routes answer only their own method', async () => {
    expect((await call('/v1/challenge', { method: 'POST' })).status).toBe(405);
    expect((await call('/v1/register', { method: 'GET' })).status).toBe(405);
    expect((await call('/v1/refresh', { method: 'GET' })).status).toBe(405);
  });
});

describe('POST /v1/register', () => {
  test('SG-LIMIT-011 SG-LIMIT-029 register mints a random anonymous install on the probation tier, with no account and no user input', async () => {
    const a = await register();
    const b = await register();
    expect(a.installId).toMatch(/^[0-9a-f]{64}$/);
    expect(a.installId).not.toBe(b.installId);
    expect(a).toMatchObject({ tier: 'probation', ttlMs: RELAY_LIMITS.token.ttlMs });
    const verified = await verifyInstallToken(cfg, `Bearer ${a.token}`, Date.now());
    expect(verified).toMatchObject({ ok: true, value: { iid: a.installId, tier: 'probation' } });
    // The install exists, with a full pool.
    expect(await stored(a.installId)).toMatchObject({
      tier: 'probation',
      tokens: RELAY_LIMITS.tiers.probation.capMicros,
    });
  });

  test('SG-LIMIT-029 SG-LIMIT-016 the token from register is admitted on /v1/turn straight away', async () => {
    const { token } = await register();
    const res = await call('/v1/turn', { body: turnBody(), auth: `Bearer ${token}` });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('"type":"done"');
  });

  test('SG-LIMIT-029 the body is strict: an email, a phone number or any other field is rejected, never stored', async () => {
    const c = await challenge();
    for (const extra of [{ email: 'someone@example.test' }, { phone: '5550100' }, { name: 'x' }]) {
      const res = await call('/v1/register', { body: { v: 1, challenge: c, ...extra } });
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ kind: 'validation', code: 'SchemaMismatch' });
    }
    expect((await call('/v1/register', { body: '{not json' })).status).toBe(400);
    expect((await call('/v1/register', { body: { v: 1 } })).status).toBe(400);
    expect((await call('/v1/register', { body: 'x'.repeat(49 * 1024) })).status).toBe(413);
  });

  test('SG-LIMIT-029 a challenge this relay did not sign, or one older than five minutes, is refused', async () => {
    const forged = `${await challenge()}x`;
    const res = await call('/v1/register', { body: { v: 1, challenge: forged } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ kind: 'validation', code: 'SchemaMismatch', paths: ['challenge'] });
    const { d, clock } = deps();
    const issued = ChallengeResponse.parse(await (await handleChallenge(request('/v1/challenge'), d)).json());
    clock.advance(RELAY_LIMITS.token.challengeTtlMs + 1);
    const late = await handleRegister(
      request('/v1/register', { body: { v: 1, challenge: issued.challenge } }),
      d,
    );
    expect(late.status).toBe(400);
    // A fresh one is accepted on the same clock.
    const again = ChallengeResponse.parse(await (await handleChallenge(request('/v1/challenge'), d)).json());
    const good = await handleRegister(
      request('/v1/register', { body: { v: 1, challenge: again.challenge } }),
      d,
    );
    expect(good.status).toBe(200);
  });

  test('SG-LIMIT-011 attestation evidence is accepted and ignored in build #1: still probation, never a refusal', async () => {
    const body = {
      v: 1,
      challenge: await challenge(),
      attestation: { platform: 'android', integrityToken: 'A'.repeat(64) },
    };
    const res = await call('/v1/register', { body });
    expect(res.status).toBe(200);
    expect(RegisterResponse.parse(await res.json()).tier).toBe('probation');
  });

  test('SG-LIMIT-030 many installs from one address are all registered; past the window they start cold', async () => {
    const ip = address();
    const { warmPerWindow } = RELAY_LIMITS.registration;
    const tokens: number[] = [];
    for (let k = 0; k < warmPerWindow + 2; k += 1) {
      const r = await register(ip);
      tokens.push((await stored(r.installId))?.tokens ?? -1);
    }
    const warm = RELAY_LIMITS.tiers.probation.capMicros;
    const cold = RELAY_LIMITS.coldStartMicros;
    expect(tokens).toEqual([...Array.from({ length: warmPerWindow }, () => warm), cold, cold]);
  });

  test('SG-LIMIT-030 registration works when the window or the InstallDO is unreachable: the install starts cold', async () => {
    const { d, sink } = deps(Date.now());
    const down: RegisterDeps = {
      ...d,
      registration: () => Promise.reject(new Error('down')),
      registerInstall: () => Promise.reject(new Error('down')),
    };
    const issued = ChallengeResponse.parse(await (await handleChallenge(request('/v1/challenge'), d)).json());
    const res = await handleRegister(
      request('/v1/register', { body: { v: 1, challenge: issued.challenge } }),
      down,
    );
    expect(res.status).toBe(200);
    const body = RegisterResponse.parse(await res.json());
    // No row was made; the first turn creates it at the cold-start balance.
    const turn = await call('/v1/turn', { body: turnBody(), auth: `Bearer ${body.token}` });
    expect(turn.status).toBe(200);
    expect((await stored(body.installId))?.tokens).toBeLessThanOrEqual(RELAY_LIMITS.coldStartMicros);
    // The failure is logged as kind + code only.
    expect(sink.records).toEqual([expect.objectContaining({ level: 'error', kind: 'network' })]);
  });

  test('SG-LIMIT-030 the flood pre-filter answers a short typed 429 and never blocks when it is absent or failing', async () => {
    const { d } = deps(Date.now());
    const seen: string[] = [];
    const over: RegisterDeps = {
      ...d,
      preFilter: (route, key) => {
        seen.push(`${route}:${key}`);
        return Promise.resolve(false);
      },
    };
    const res = await handleRegister(request('/v1/register', { body: {}, ip: '203.0.113.9' }), over);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(await res.json()).toEqual({ kind: 'network', code: 'HttpStatus' });
    expect((await handleChallenge(request('/v1/challenge', { method: 'GET' }), over)).status).toBe(429);
    // The key is a keyed hash, never the address.
    expect(seen[0]).toMatch(/^register:[0-9a-f]{32}$/);
    expect(seen.join(' ')).not.toContain('203.0.113.9');
    const failing: RegisterDeps = { ...d, preFilter: () => Promise.reject(new Error('binding down')) };
    expect((await handleChallenge(request('/v1/challenge', { method: 'GET' }), failing)).status).toBe(200);
  });

  test('SG-LIMIT-029 a successful registration logs nothing: no id, no address, no token', async () => {
    const { d, sink } = deps(Date.now());
    const issued = ChallengeResponse.parse(await (await handleChallenge(request('/v1/challenge'), d)).json());
    const res = await handleRegister(
      request('/v1/register', { body: { v: 1, challenge: issued.challenge } }),
      d,
    );
    expect(res.status).toBe(200);
    expect(sink.records).toEqual([]);
  });
});

describe('POST /v1/refresh', () => {
  const NOT_ATTESTED = { kind: 'network', code: 'AttestationFailed' };

  test('SG-LIMIT-031 a valid token is renewed for the same install with no body and no user action', async () => {
    const reg = await register();
    const res = await call('/v1/refresh', { auth: `Bearer ${reg.token}` });
    expect(res.status).toBe(200);
    const body = RefreshResponse.parse(await res.json());
    expect(body).toMatchObject({ tier: 'probation', ttlMs: RELAY_LIMITS.token.ttlMs });
    const verified = await verifyInstallToken(cfg, `Bearer ${body.token}`, Date.now());
    expect(verified).toMatchObject({ ok: true, value: { iid: reg.installId } });
  });

  test('SG-LIMIT-031 an expired but genuine token is renewed inside the refresh window and refused beyond it', async () => {
    const { d, clock } = deps(Date.now());
    const issued = ChallengeResponse.parse(await (await handleChallenge(request('/v1/challenge'), d)).json());
    const reg = RegisterResponse.parse(
      await (
        await handleRegister(request('/v1/register', { body: { v: 1, challenge: issued.challenge } }), d)
      ).json(),
    );
    const auth = `Bearer ${reg.token}`;
    const { ttlMs, refreshWindowMs } = RELAY_LIMITS.token;
    // Expired, and at the very end of the window.
    clock.advance(ttlMs + refreshWindowMs);
    const inside = await handleRefresh(request('/v1/refresh', { auth }), d);
    expect(inside.status).toBe(200);
    const renewed = RefreshResponse.parse(await inside.json());
    expect(renewed.expiresAt).toBe(clock.now() + ttlMs);
    clock.advance(1);
    const beyond = await handleRefresh(request('/v1/refresh', { auth }), d);
    expect(beyond.status).toBe(401);
    expect(await beyond.json()).toEqual(NOT_ATTESTED);
    // The renewed token is still good: a person away for weeks never sees anything.
    expect((await handleRefresh(request('/v1/refresh', { auth: `Bearer ${renewed.token}` }), d)).status).toBe(
      200,
    );
  });

  test('SG-LIMIT-017 SG-LIMIT-031 a missing, malformed or forged token is not attested', async () => {
    const reg = await register();
    for (const auth of [undefined, 'Bearer nope', `Bearer ${reg.token}x`, reg.token]) {
      const res = await call('/v1/refresh', auth === undefined ? {} : { auth });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual(NOT_ATTESTED);
    }
  });

  test('SG-LIMIT-032 a genuine token for an install the relay no longer knows is not renewed and creates nothing', async () => {
    const { d } = deps(Date.now());
    const iid = freshIid();
    const auth = `Bearer ${await mintInstallToken(cfg, { iid, tier: 'probation', nowMs: Date.now() })}`;
    const res = await handleRefresh(request('/v1/refresh', { auth }), d);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(NOT_ATTESTED);
    expect(await d.refreshInstall(iid, { nowMs: Date.now() })).toEqual({ known: false });
  });

  test('SG-LIMIT-031 when the InstallDO is unreachable the answer is 503 and the device keeps its token', async () => {
    const { d } = deps(Date.now());
    const reg = await register();
    const down: RefreshDeps = { ...d, refreshInstall: () => Promise.reject(new Error('down')) };
    const res = await handleRefresh(request('/v1/refresh', { auth: `Bearer ${reg.token}` }), down);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ kind: 'network', code: 'HttpStatus' });
  });

  test('SG-LIMIT-031 an install that refreshes daily keeps its row alive (activity is recorded once a day)', async () => {
    const { d, clock } = deps(Date.now());
    const reg = await register();
    const before = (await stored(reg.installId))?.lastSeen ?? 0;
    clock.advance(DAY_MS + 60_000);
    const res = await handleRefresh(request('/v1/refresh', { auth: `Bearer ${reg.token}` }), d);
    expect(res.status).toBe(200);
    expect((await stored(reg.installId))?.lastSeen).toBeGreaterThanOrEqual(before + DAY_MS);
  });
});

describe('the registration window is per network block and does not reset at midnight', () => {
  const { warmPerWindow, windowMs } = RELAY_LIMITS.registration;
  const WARM = RELAY_LIMITS.tiers.probation.capMicros;
  const COLD = RELAY_LIMITS.coldStartMicros;
  const group = (): string => uuid7().replaceAll('-', '').slice(-4);

  test('SG-LIMIT-030 an IPv6 address is counted as its /64; an IPv4 address as itself', () => {
    expect(addressBlock('2001:db8:abcd:12:1::1')).toBe('2001:db8:abcd:12::/64');
    expect(addressBlock('2001:0DB8:ABCD:0012:ffff:ffff:ffff:ffff')).toBe('2001:db8:abcd:12::/64');
    expect(addressBlock('2001:db8:abcd:13::1')).toBe('2001:db8:abcd:13::/64');
    expect(addressBlock('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(addressBlock('[2001:db8::1]')).toBe('2001:db8:0:0::/64');
    expect(addressBlock('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(addressBlock('::1')).toBe('0:0:0:0::/64');
    expect(addressBlock('203.0.113.7')).toBe('203.0.113.7');
    expect(addressBlock('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(addressBlock('unknown')).toBe('unknown');
  });

  test('SG-LIMIT-030 installs registered from many addresses of one IPv6 /64 share one window: past it they start cold', async () => {
    const prefix = `2001:db8:${group()}:${group()}`;
    const tokens: number[] = [];
    for (let k = 0; k < warmPerWindow + 2; k += 1) {
      const r = await register(`${prefix}:${group()}:${group()}::${String(k + 1)}`);
      tokens.push((await stored(r.installId))?.tokens ?? -1);
    }
    expect(tokens).toEqual([...Array.from({ length: warmPerWindow }, () => WARM), COLD, COLD]);
    // The /64 next door is another caller.
    const other = await register(`2001:db8:${group()}:${group()}::1`);
    expect((await stored(other.installId))?.tokens).toBe(WARM);
  });

  test('SG-LIMIT-030 a window that began before UTC midnight is still counted after it', async () => {
    // A midnight after today, so no alarm of the day instances is due while the test runs.
    const midnight = (Math.floor(Date.now() / DAY_MS) + 3) * DAY_MS;
    const { d, clock } = deps(midnight - 20 * 60_000);
    const run = uuid7();
    const shared: RegisterDeps = {
      ...d,
      registration: (day, req) => baseEnv.SPEND.getByName(`${day}:${run}`).registration(req),
      windowCount: (day, req) => baseEnv.SPEND.getByName(`${day}:${run}`).windowCount(req),
    };
    const startOf = async (ip: string): Promise<number> => {
      const issued = ChallengeResponse.parse(
        await (await handleChallenge(request('/v1/challenge'), d)).json(),
      );
      const body = { v: 1, challenge: issued.challenge };
      const res = await handleRegister(request('/v1/register', { body, ip }), shared);
      expect(res.status).toBe(200);
      return (await stored(RegisterResponse.parse(await res.json()).installId))?.tokens ?? -1;
    };
    const ip = `2001:db8:${group()}:${group()}::7`;
    for (let k = 0; k < warmPerWindow; k += 1) expect(await startOf(ip)).toBe(WARM);
    // 00:05 the next day: the same caller is still inside its hour, so it starts cold. Nobody else does.
    clock.set(midnight + 5 * 60_000);
    expect(await startOf(ip)).toBe(COLD);
    expect(await startOf(`2001:db8:${group()}:${group()}::7`)).toBe(WARM);
    // Once the window that began at 23:40 has lapsed, nothing is carried over.
    const other = `198.51.100.${String(1 + (Date.now() % 200))}`;
    clock.set(midnight - 10 * 60_000);
    for (let k = 0; k < warmPerWindow; k += 1) await startOf(other);
    clock.set(midnight - 10 * 60_000 + windowMs);
    expect(await startOf(other)).toBe(WARM);
  });

  test('SG-LIMIT-030 if the day before cannot be read, registration still works and nothing is carried', async () => {
    const midnight = (Math.floor(Date.now() / DAY_MS) + 5) * DAY_MS;
    const { d } = deps(midnight + 60_000);
    const down: RegisterDeps = { ...d, windowCount: () => Promise.reject(new Error('down')) };
    const issued = ChallengeResponse.parse(await (await handleChallenge(request('/v1/challenge'), d)).json());
    const res = await handleRegister(
      request('/v1/register', { body: { v: 1, challenge: issued.challenge } }),
      down,
    );
    expect(res.status).toBe(200);
    expect((await stored(RegisterResponse.parse(await res.json()).installId))?.tokens).toBe(WARM);
  });
});
