/**
 * The device's anonymous install identity against a fake relay (SPEC-006 SG-LIMIT-034..037): register on
 * first use, silent refresh, one retry on a 401, and no path that asks the person for anything.
 * Fake tokens are built at runtime; nothing here looks like a secret.
 */
import { EpochMs, InstallId } from '@slowglass/contracts';
import { err, ok, type StorageError } from '@slowglass/core';
import { createFakeClock } from '@slowglass/core/testing';
import {
  createInstallTokenSource,
  createMemoryInstallTokenStore,
  INSTALL_TOKEN_PENDING,
  REGISTER_MIN_INTERVAL_MS,
  withInstallToken,
  type IdentityInit,
  type InstallTokenStore,
  type StoredInstallToken,
  type TokenFetchResponse,
} from './index';

const ORIGIN = 'https://relay.test';
const TTL = 24 * 3_600_000;
const START = 1_765_000_000_000;

interface Sent {
  readonly path: string;
  readonly method: string;
  readonly auth: string | null;
  readonly body: string | null;
}

type Reply = { readonly status: number; readonly body: unknown } | 'offline';

/**
 * A fake relay: hands out `tok-<n>` tokens for `iid-<n>` installs, and records every request. `script`
 * overrides the answer of the next request to a path, once.
 */
function fakeRelay(clock: { now(): number }) {
  const sent: Sent[] = [];
  const script = new Map<string, Reply[]>();
  const state = { installs: 0, tokens: 0 };
  const token = (): string => {
    state.tokens += 1;
    return `tok-${String(state.tokens)}-${'t'.repeat(24)}`;
  };
  const grant = () => ({ token: token(), tier: 'probation', ttlMs: TTL, expiresAt: clock.now() + TTL });
  const answer = (path: string): Reply => {
    const scripted = script.get(path)?.shift();
    if (scripted !== undefined) return scripted;
    if (path === '/v1/challenge')
      return { status: 200, body: { challenge: 'c'.repeat(40), expiresInMs: 300_000 } };
    if (path === '/v1/register') {
      state.installs += 1;
      const installId = state.installs.toString(16).padStart(64, '0');
      return { status: 200, body: { installId, ...grant() } };
    }
    if (path === '/v1/refresh') return { status: 200, body: grant() };
    return { status: 200, body: 'data: {"type":"done"}\n\n' };
  };
  const respond = (r: Exclude<Reply, 'offline'>): TokenFetchResponse => {
    const text = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    return { status: r.status, headers: { get: () => null }, body: null, text: () => Promise.resolve(text) };
  };
  const fetch = (url: string, init: IdentityInit): Promise<TokenFetchResponse> => {
    const path = url.slice(ORIGIN.length);
    sent.push({
      path,
      method: init.method,
      auth: init.headers['authorization'] ?? null,
      body: init.body ?? null,
    });
    const r = answer(path);
    return r === 'offline'
      ? Promise.reject(new TypeError('Network request failed'))
      : Promise.resolve(respond(r));
  };
  const next = (path: string, ...replies: Reply[]): void => {
    script.set(path, [...(script.get(path) ?? []), ...replies]);
  };
  return { fetch, sent, next, paths: () => sent.map((s) => s.path) };
}

function setup(store: InstallTokenStore = createMemoryInstallTokenStore()) {
  const clock = createFakeClock(START);
  const relay = fakeRelay(clock);
  const source = createInstallTokenSource({ fetch: relay.fetch, store, clock, origin: `${ORIGIN}/` });
  return { clock, relay, store, source };
}

const held = (over: Partial<StoredInstallToken> = {}): StoredInstallToken => ({
  v: 1,
  installId: InstallId.parse('ab'.repeat(32)),
  token: `stored-${'s'.repeat(24)}`,
  tier: 'probation',
  receivedAt: EpochMs.parse(START),
  ttlMs: TTL,
  ...over,
});

const value = async (p: Promise<{ ok: boolean; value?: string }>): Promise<string> => {
  const r = await p;
  if (!r.ok || r.value === undefined) throw new Error('expected a token');
  return r.value;
};

const UNAUTHORIZED = (code: string): Reply => ({ status: 401, body: { kind: 'network', code } });
const TURN: IdentityInit = {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${INSTALL_TOKEN_PENDING}` },
  body: '{"step":1}',
};

describe('createInstallTokenSource', () => {
  test('SG-LIMIT-034 the first use fetches a challenge, registers, and stores the token; no input is asked for or sent', async () => {
    const { relay, source, store } = setup();
    expect(source.current()).toBeNull();
    const token = await value(source.token());
    expect(relay.sent.map((s) => `${s.method} ${s.path}`)).toEqual([
      'GET /v1/challenge',
      'POST /v1/register',
    ]);
    // The register body is the challenge and nothing else: no name, email, phone or device identifier.
    expect(JSON.parse(relay.sent[1]?.body ?? '')).toEqual({ v: 1, challenge: 'c'.repeat(40) });
    expect(relay.sent.every((s) => s.auth === null)).toBe(true);
    expect(source.current()).toBe(token);
    const saved = await store.load();
    expect(saved).toMatchObject({
      ok: true,
      value: { token, tier: 'probation', receivedAt: START, ttlMs: TTL },
    });
  });

  test('SG-LIMIT-034 a stored token is used as it is: no request on the next launch', async () => {
    const stored = held();
    const { relay, source } = setup(createMemoryInstallTokenStore(stored));
    expect(await value(source.token())).toBe(stored.token);
    expect(await value(source.token())).toBe(stored.token);
    expect(relay.sent).toEqual([]);
  });

  test('SG-LIMIT-034 concurrent first uses share one registration', async () => {
    const { relay, source } = setup();
    const tokens = await Promise.all([source.token(), source.token(), source.token()].map(value));
    expect(new Set(tokens).size).toBe(1);
    expect(relay.paths()).toEqual(['/v1/challenge', '/v1/register']);
  });

  test('SG-LIMIT-035 a token past four fifths of its life is refreshed silently before it is used', async () => {
    const stored = held();
    const { clock, relay, source, store } = setup(createMemoryInstallTokenStore(stored));
    clock.advance(TTL * 0.8 - 1);
    expect(await value(source.token())).toBe(stored.token);
    expect(relay.sent).toEqual([]);
    clock.advance(1);
    const fresh = await value(source.token());
    expect(fresh).not.toBe(stored.token);
    expect(relay.sent).toEqual([
      { path: '/v1/refresh', method: 'POST', auth: `Bearer ${stored.token}`, body: null },
    ]);
    // The same install, a new token, timed from the device clock.
    expect(await store.load()).toMatchObject({
      ok: true,
      value: { installId: stored.installId, token: fresh, receivedAt: clock.now() },
    });
    expect(await value(source.token())).toBe(fresh);
    expect(relay.sent).toHaveLength(1);
  });

  test('SG-LIMIT-035 a token long expired (weeks away) is still renewed by refresh, without a new registration', async () => {
    const { clock, relay, source } = setup(createMemoryInstallTokenStore(held()));
    clock.advance(30 * TTL);
    await value(source.token());
    expect(relay.paths()).toEqual(['/v1/refresh']);
  });

  test('SG-LIMIT-035 a device clock that jumped backwards triggers one refresh, not an error', async () => {
    const { clock, relay, source } = setup(createMemoryInstallTokenStore(held()));
    clock.set(START - 5 * TTL);
    await value(source.token());
    expect(relay.paths()).toEqual(['/v1/refresh']);
  });

  test('SG-LIMIT-035 when the relay cannot be reached for a refresh, the token in hand is sent anyway', async () => {
    const stored = held();
    const { clock, relay, source } = setup(createMemoryInstallTokenStore(stored));
    clock.advance(2 * TTL);
    relay.next('/v1/refresh', 'offline');
    expect(await value(source.token())).toBe(stored.token);
    relay.next('/v1/refresh', { status: 503, body: { kind: 'network', code: 'HttpStatus' } });
    expect(await value(source.token())).toBe(stored.token);
  });

  test('SG-LIMIT-035 SG-LIMIT-032 when the relay no longer knows the install, the device registers again by itself', async () => {
    const stored = held();
    const { clock, relay, source, store } = setup(createMemoryInstallTokenStore(stored));
    clock.advance(40 * TTL);
    relay.next('/v1/refresh', UNAUTHORIZED('AttestationFailed'));
    const token = await value(source.token());
    expect(relay.paths()).toEqual(['/v1/refresh', '/v1/challenge', '/v1/register']);
    const saved = await store.load();
    expect(saved).toMatchObject({ ok: true, value: { token } });
    expect(saved.ok && saved.value?.installId).not.toBe(stored.installId);
  });

  test('SG-LIMIT-037 registration failures are typed values, never a throw and never a prompt', async () => {
    const { relay, source } = setup();
    relay.next('/v1/challenge', 'offline');
    expect(await source.token()).toEqual({ ok: false, error: { kind: 'network', code: 'Offline' } });
    relay.next('/v1/challenge', { status: 429, body: { kind: 'network', code: 'HttpStatus' } });
    expect(await source.token()).toEqual({
      ok: false,
      error: { kind: 'network', code: 'HttpStatus', status: 429 },
    });
    relay.next('/v1/register', { status: 200, body: { nonsense: true } });
    expect(await source.token()).toEqual({ ok: false, error: { kind: 'network', code: 'ProtocolError' } });
    expect(source.current()).toBeNull();
    // The next try simply works.
    await value(source.token());
  });

  test('SG-LIMIT-034 SG-LIMIT-037 a secure store that cannot be read does not register a second identity; one that cannot be written still works this launch', async () => {
    const locked: StorageError = { kind: 'storage', code: 'DeviceLocked' };
    const unreadable: InstallTokenStore = {
      ...createMemoryInstallTokenStore(),
      load: () => Promise.resolve(err(locked)),
    };
    const a = setup(unreadable);
    expect(await a.source.token()).toEqual({ ok: false, error: locked });
    expect(a.relay.sent).toEqual([]);
    const unwritable: InstallTokenStore = {
      ...createMemoryInstallTokenStore(),
      load: () => Promise.resolve(ok(null)),
      save: () => Promise.resolve(err(locked)),
    };
    const b = setup(unwritable);
    const token = await value(b.source.token());
    expect(await value(b.source.token())).toBe(token);
    expect(b.relay.paths()).toEqual(['/v1/challenge', '/v1/register']);
  });
});

describe('withInstallToken', () => {
  test('SG-LIMIT-036 SG-LIMIT-016 every relay request carries the current token; the caller placeholder never leaves the device', async () => {
    const { relay, source } = setup();
    const fetch = withInstallToken(source, relay.fetch);
    const res = await fetch(`${ORIGIN}/v1/turn`, TURN);
    expect(res.status).toBe(200);
    const turn = relay.sent.at(-1);
    expect(turn).toMatchObject({
      path: '/v1/turn',
      auth: `Bearer ${source.current() ?? ''}`,
      body: TURN.body,
    });
    expect(JSON.stringify(relay.sent)).not.toContain(INSTALL_TOKEN_PENDING);
  });

  test('SG-LIMIT-036 SG-LIMIT-018 on 401 TokenExpired the token is refreshed and the request retried exactly once', async () => {
    const stored = held();
    const { relay, source } = setup(createMemoryInstallTokenStore(stored));
    const fetch = withInstallToken(source, relay.fetch);
    relay.next('/v1/turn', UNAUTHORIZED('TokenExpired'));
    const res = await fetch(`${ORIGIN}/v1/turn`, TURN);
    expect(res.status).toBe(200);
    expect(relay.paths()).toEqual(['/v1/turn', '/v1/refresh', '/v1/turn']);
    expect(relay.sent[0]?.auth).toBe(`Bearer ${stored.token}`);
    expect(relay.sent[2]).toMatchObject({ auth: `Bearer ${source.current() ?? ''}`, body: TURN.body });
    expect(source.current()).not.toBe(stored.token);
  });

  test('SG-LIMIT-036 a second 401 after the retry is returned as it is: one retry, never a loop', async () => {
    const { relay, source } = setup(createMemoryInstallTokenStore(held()));
    const fetch = withInstallToken(source, relay.fetch);
    relay.next('/v1/turn', UNAUTHORIZED('TokenExpired'), UNAUTHORIZED('TokenExpired'));
    const res = await fetch(`${ORIGIN}/v1/turn`, TURN);
    expect(res.status).toBe(401);
    expect(relay.paths()).toEqual(['/v1/turn', '/v1/refresh', '/v1/turn']);
  });

  test('SG-LIMIT-036 SG-LIMIT-017 on 401 AttestationFailed the device registers again and retries once; at most one registration a minute', async () => {
    const { clock, relay, source } = setup(createMemoryInstallTokenStore(held()));
    const fetch = withInstallToken(source, relay.fetch);
    relay.next('/v1/turn', UNAUTHORIZED('AttestationFailed'));
    expect((await fetch(`${ORIGIN}/v1/turn`, TURN)).status).toBe(200);
    expect(relay.paths()).toEqual(['/v1/turn', '/v1/challenge', '/v1/register', '/v1/turn']);
    // The relay keeps refusing (a broken build): no install farm, the 401 is handed back readable.
    relay.next('/v1/turn', UNAUTHORIZED('AttestationFailed'));
    const again = await fetch(`${ORIGIN}/v1/turn`, TURN);
    expect(again.status).toBe(401);
    expect(JSON.parse(await again.text())).toEqual({ kind: 'network', code: 'AttestationFailed' });
    expect(relay.paths().filter((p) => p === '/v1/register')).toHaveLength(1);
    clock.advance(REGISTER_MIN_INTERVAL_MS);
    relay.next('/v1/turn', UNAUTHORIZED('AttestationFailed'));
    expect((await fetch(`${ORIGIN}/v1/turn`, TURN)).status).toBe(200);
    expect(relay.paths().filter((p) => p === '/v1/register')).toHaveLength(2);
  });

  test('SG-LIMIT-036 two requests refused at once share one refresh', async () => {
    const stored = held();
    const { relay, source } = setup(createMemoryInstallTokenStore(stored));
    const fetch = withInstallToken(source, relay.fetch);
    relay.next('/v1/turn', UNAUTHORIZED('TokenExpired'), UNAUTHORIZED('TokenExpired'));
    const both = await Promise.all([fetch(`${ORIGIN}/v1/turn`, TURN), fetch(`${ORIGIN}/v1/turn`, TURN)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(relay.paths().filter((p) => p === '/v1/refresh')).toHaveLength(1);
  });

  test('SG-LIMIT-037 with no token to be had the request goes out without one, and a transport failure stays the caller’s to map', async () => {
    const { relay, source } = setup();
    const fetch = withInstallToken(source, relay.fetch);
    relay.next('/v1/challenge', { status: 503, body: {} });
    relay.next('/v1/turn', UNAUTHORIZED('AttestationFailed'));
    const res = await fetch(`${ORIGIN}/v1/turn`, TURN);
    expect(res.status).toBe(401);
    expect(relay.sent.at(-1)).toMatchObject({ path: '/v1/turn', auth: null });
    // Offline: the wrapper adds no error of its own.
    relay.next('/v1/challenge', 'offline');
    relay.next('/v1/turn', 'offline');
    await expect(fetch(`${ORIGIN}/v1/turn`, TURN)).rejects.toThrow('Network request failed');
  });

  test('SG-LIMIT-036 a 401 that is not about the token, and every other status, passes through untouched', async () => {
    const { relay, source } = setup(createMemoryInstallTokenStore(held()));
    const fetch = withInstallToken(source, relay.fetch);
    relay.next('/v1/turn', { status: 401, body: 'not json' });
    const odd = await fetch(`${ORIGIN}/v1/turn`, TURN);
    expect(odd.status).toBe(401);
    expect(await odd.text()).toBe('not json');
    relay.next('/v1/turn', { status: 409, body: { kind: 'provider', code: 'DuplicateTurn' } });
    expect((await fetch(`${ORIGIN}/v1/turn`, TURN)).status).toBe(409);
    expect(relay.paths()).toEqual(['/v1/turn', '/v1/turn']);
  });
});
