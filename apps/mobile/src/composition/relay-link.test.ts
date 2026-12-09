/**
 * The relay link as the composition root wires it: install token store → token source → fetch wrapper →
 * relay provider, against a scripted fake relay (SPEC-005 SG-RELAY-045..047, SPEC-006 SG-LIMIT-034..037).
 * No network. The same graph runs against a real `wrangler dev` in `__live__/relay-link.live.ts`.
 * Fake tokens are built at runtime; nothing here looks like a secret.
 */
import { ModelKey, RouteId, TurnId, type SseFrame } from '@slowglass/contracts';
import {
  userMessageKey,
  type CallContext,
  type ModelEvent,
  type ModelRequest,
  type ModelStreamError,
} from '@slowglass/core';
import {
  createFakeAbort,
  createFakeClock,
  createFakeIdGen,
  createMemorySink,
  createSeededRandom,
  createTestLogger,
  type FakeClock,
} from '@slowglass/core/testing';
import { PERSONA_VERSION } from '../config/app-config';
import { createMemoryInstallTokenStore } from '../platform/attest/index';
import { response, sse } from '../platform/models/relay/testing/fakes';
import {
  createRelayLink,
  createSessionClock,
  IDENTITY_TIMEOUT_MS,
  SESSION_IDLE_MS,
  type RelayFetch,
} from './relay-link';

const ORIGIN = 'http://localhost:8787';
const TTL = 24 * 3_600_000;
const START = 1_765_000_000_000;
const MODEL = ModelKey.parse('relay');

interface Sent {
  readonly path: string;
  readonly method: string;
  readonly auth: string | null;
  readonly body: Readonly<Record<string, unknown>>;
}
type Scripted = { readonly status: number; readonly body: string } | 'offline' | 'silent';

const reply = (frames: readonly SseFrame[]): string => sse(frames);
const turnReply = (turnId: unknown, step: unknown): string =>
  reply([
    {
      type: 'meta',
      turnId: TurnId.parse(turnId),
      step: typeof step === 'number' ? step : 1,
      servedBy: { modelKey: ModelKey.parse('fixture'), serverFallback: false },
      lease: 'bGVhc2UtdG9rZW4tc2lnbmVkLWJ5LXJlbGF5',
      stepsLeft: 3,
    },
    { type: 'delta', text: 'Good evening.' },
    { type: 'quota', seq: 1, receipt: 'cmVjZWlwdC10b2tlbi0wMDE' },
    { type: 'done', finishReason: 'stop', contSig: 'Y29udGludWF0aW9uLXNpZw' },
  ]);

/** A relay that registers `tok-<n>` tokens, answers turns with a short reply, and records every request. */
function fakeRelay(clock: FakeClock) {
  const sent: Sent[] = [];
  const script = new Map<string, Scripted[]>();
  const state = { tokens: 0, installs: 0 };
  const grant = () => {
    state.tokens += 1;
    const token = `tok-${String(state.tokens)}-${'t'.repeat(24)}`;
    return { token, tier: 'probation', ttlMs: TTL, expiresAt: clock.now() + TTL };
  };
  const json = (body: unknown): Scripted => ({ status: 200, body: JSON.stringify(body) });
  const answer = (s: Sent): Scripted => {
    const scripted = script.get(s.path)?.shift();
    if (scripted !== undefined) return scripted;
    if (s.path === '/v1/challenge') return json({ challenge: 'c'.repeat(40), expiresInMs: 300_000 });
    if (s.path === '/v1/register') {
      state.installs += 1;
      return json({ installId: state.installs.toString(16).padStart(64, '0'), ...grant() });
    }
    if (s.path === '/v1/refresh') return json(grant());
    return { status: 200, body: turnReply(s.body['clientTurnId'], s.body['step']) };
  };
  const fetch: RelayFetch = (url, init) => {
    const parsed: unknown = init.body === undefined ? {} : JSON.parse(init.body);
    const body = typeof parsed === 'object' && parsed !== null ? { ...parsed } : {};
    const s: Sent = {
      path: url.slice(ORIGIN.length),
      method: init.method,
      auth: init.headers['authorization'] ?? null,
      body,
    };
    sent.push(s);
    const r = answer(s);
    if (r === 'silent') return new Promise(() => undefined); // accepts, never answers, ignores abort
    return r === 'offline'
      ? Promise.reject(new TypeError('Network request failed'))
      : Promise.resolve(response(r.body, { status: r.status }));
  };
  const next = (path: string, ...replies: Scripted[]): void => {
    script.set(path, [...(script.get(path) ?? []), ...replies]);
  };
  return { fetch, sent, next, calls: () => sent.map((s) => `${s.method} ${s.path}`) };
}

function setup() {
  const clock = createFakeClock(START);
  const idGen = createFakeIdGen(clock, createSeededRandom(7));
  const relay = fakeRelay(clock);
  const tokens = createMemoryInstallTokenStore();
  const link = createRelayLink({
    origin: ORIGIN,
    personaVersion: PERSONA_VERSION,
    fetch: relay.fetch,
    tokens,
    clock,
    idGen,
    model: MODEL,
  });
  if (!link.ok) throw new Error('the link did not build');
  const ctx = (): CallContext => ({
    signal: createFakeAbort().signal,
    deadlineMs: 5000,
    clock,
    log: createTestLogger(createMemorySink(), clock),
    consent: [],
  });
  const request = (): ModelRequest => ({
    system: [],
    messages: [{ role: 'user', parts: [{ type: 'text', text: 'Good evening.' }] }],
    maxOutputTokens: 512,
    meta: {
      route: RouteId.parse('chat.everyday'),
      sensitivity: 'none',
      turnId: TurnId.parse(idGen.uuidv7()),
      background: false,
    },
  });
  const say = async (): Promise<ModelEvent[]> => {
    const out: ModelEvent[] = [];
    for await (const e of link.value.provider.stream(link.value.model, request(), ctx())) out.push(e);
    return out;
  };
  return { clock, idGen, relay, tokens, link: link.value, say };
}

const errorOf = (evs: readonly ModelEvent[]): ModelStreamError | null => {
  const last = evs.at(-1);
  return last?.type === 'error' ? last.error : null;
};
const UNAUTHORIZED = (code: string): Scripted => ({
  status: 401,
  body: JSON.stringify({ kind: 'network', code }),
});

describe('the anonymous install pass, end to end through the link', () => {
  test('SG-LIMIT-034 SG-RELAY-045 the first turn registers silently, then streams on that token; the pass is kept', async () => {
    const { relay, tokens, link, say } = setup();
    expect(relay.sent).toHaveLength(0); // nothing at start-up
    const evs = await say();
    expect(relay.calls()).toEqual(['GET /v1/challenge', 'POST /v1/register', 'POST /v1/turn']);
    expect(relay.sent[2]?.auth).toMatch(/^Bearer tok-1-/);
    expect(evs.map((e) => e.type)).toEqual(['start', 'text_delta', 'finish']);
    // The register body is the challenge and nothing else: no name, email, phone or device identifier.
    expect(relay.sent[1]?.body).toEqual({ v: 1, challenge: 'c'.repeat(40) });
    expect(await tokens.load()).toMatchObject({ ok: true, value: { tier: 'probation', receivedAt: START } });
    expect(await link.installTier()).toBe('probation');
  });

  test('SG-LIMIT-034 the second turn reuses the pass: no second registration', async () => {
    const { relay, say } = setup();
    await say();
    await say();
    expect(relay.calls().filter((c) => c.endsWith('/v1/register'))).toHaveLength(1);
    expect(relay.sent.at(-1)?.auth).toMatch(/^Bearer tok-1-/);
  });

  test('SG-LIMIT-035 past four fifths of its lifetime the pass is refreshed before the turn goes out', async () => {
    const { clock, relay, say } = setup();
    await say();
    clock.advance(TTL * 0.8);
    const evs = await say();
    expect(relay.calls().slice(3)).toEqual(['POST /v1/refresh', 'POST /v1/turn']);
    expect(relay.sent[3]?.auth).toMatch(/^Bearer tok-1-/);
    expect(relay.sent[4]?.auth).toMatch(/^Bearer tok-2-/);
    expect(evs.at(-1)?.type).toBe('finish');
  });

  test('SG-LIMIT-036 a 401 TokenExpired on a turn is repaired and the same turn retried once; the person sees a reply', async () => {
    const { relay, say } = setup();
    await say();
    relay.next('/v1/turn', UNAUTHORIZED('TokenExpired'));
    const evs = await say();
    expect(relay.calls().slice(3)).toEqual(['POST /v1/turn', 'POST /v1/refresh', 'POST /v1/turn']);
    expect(relay.sent[5]?.auth).toMatch(/^Bearer tok-2-/);
    // Same turn, same step: nothing typed is lost and nothing is sent twice under a new id.
    expect(relay.sent[5]?.body).toEqual(relay.sent[3]?.body);
    expect(evs.at(-1)?.type).toBe('finish');
  });

  test('SG-LIMIT-037 offline: no sign-in, no identity error; the turn ends as an ordinary "cannot reach" provider error', async () => {
    const { relay, tokens, link, say } = setup();
    relay.next('/v1/challenge', 'offline');
    relay.next('/v1/turn', 'offline');
    const e = errorOf(await say());
    expect(e).toMatchObject({ kind: 'provider', code: 'Unavailable' });
    expect(relay.sent.at(-1)?.auth).toBeNull();
    expect(await tokens.load()).toEqual({ ok: true, value: null });
    expect(await link.installTier()).toBeNull();
  });
});

test('a relay that never answers the identity exchange cannot keep a turn sending: it ends as "cannot reach"', async () => {
  jest.useFakeTimers();
  try {
    const { relay, say } = setup();
    relay.next('/v1/challenge', 'silent');
    relay.next('/v1/turn', 'offline');
    const pending = say();
    await jest.advanceTimersByTimeAsync(IDENTITY_TIMEOUT_MS);
    // Either end keeps the letter in the post (outcome.ts); the point is that the turn ends at all.
    const e = errorOf(await pending);
    expect(e?.kind).toBe('provider');
    expect(['Timeout', 'Unavailable']).toContain(e?.kind === 'provider' ? e.code : null);
  } finally {
    jest.useRealTimers();
  }
});

describe('the soft landing through the link', () => {
  test('SG-RELAY-044 an empty allowance lands softly: LIM-03 for this probation install, with the time to come back', async () => {
    const { relay, link, say } = setup();
    await say();
    const landing: SseFrame = {
      type: 'error',
      kind: 'domain',
      code: 'AllowanceDeferred',
      afterFirstToken: false,
      retryAfterMs: 60_000,
    };
    relay.next('/v1/turn', { status: 200, body: reply([landing]) });
    const e = errorOf(await say());
    expect(e).toEqual({ kind: 'domain', code: 'AllowanceDeferred', retryAt: START + 60_000 });
    const probation = (await link.installTier()) === 'probation';
    const key =
      e === null
        ? null
        : userMessageKey(e, {
            reach: 'online',
            edgeReached: true,
            surface: 'pane',
            chainExhausted: true,
            afterFirstFrame: false,
            probation,
          });
    expect(key).toBe('LIM-03');
  });
});

describe('frames and sessions', () => {
  test('SG-RELAY-026 onFrame hands every frame to its listeners until they unsubscribe', async () => {
    const { link, say } = setup();
    const seen: string[] = [];
    const off = link.onFrame((_turnId, f) => seen.push(f.type));
    await say();
    expect(seen).toEqual(['meta', 'delta', 'quota', 'done']);
    off();
    await say();
    expect(seen).toHaveLength(4);
  });

  test('SG-RELAY-046 turns less than 30 minutes apart share a session; after 30 quiet minutes a new one starts', async () => {
    const { clock, relay, say } = setup();
    await say();
    clock.advance(SESSION_IDLE_MS - 1);
    await say();
    clock.advance(SESSION_IDLE_MS);
    await say();
    const turns = relay.sent.filter((s) => s.path === '/v1/turn').map((s) => s.body);
    expect(turns[1]?.['sessionId']).toBe(turns[0]?.['sessionId']);
    expect(turns[1]?.['sessionStartedAt']).toBe(START);
    expect(turns[2]?.['sessionId']).not.toBe(turns[0]?.['sessionId']);
    expect(turns[2]?.['sessionStartedAt']).toBe(START + 2 * SESSION_IDLE_MS - 1);
  });

  test('SG-RELAY-046 a device clock that jumps backwards starts a new session instead of a negative age', () => {
    const clock = createFakeClock(START);
    const session = createSessionClock(clock, createFakeIdGen(clock, createSeededRandom(3)));
    const first = session();
    clock.set(START - 5_000);
    const second = session();
    expect(second.sessionId).not.toBe(first.sessionId);
    expect(second.sessionStartedAt).toBe(START - 5_000);
  });
});

test('SG-RELAY-047 a malformed origin is a typed validation error, never a throw', () => {
  const clock = createFakeClock(START);
  const link = createRelayLink({
    origin: 'not a url',
    personaVersion: PERSONA_VERSION,
    fetch: () => Promise.reject(new TypeError('unused')),
    tokens: createMemoryInstallTokenStore(),
    clock,
    idGen: createFakeIdGen(clock, createSeededRandom(1)),
    model: MODEL,
  });
  expect(link.ok ? null : link.error.kind).toBe('validation');
});
