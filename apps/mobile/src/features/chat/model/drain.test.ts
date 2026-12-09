/**
 * Draining the outbox through the ModelProvider port (SPEC-030 SG-CHAT-002..004; SPEC-025 subset). Fixture
 * providers only: no network, no spend.
 */
import { ProviderId, ProviderKind } from '@slowglass/contracts';
import { err, ok, type ModelEvent, type ModelProvider, type ReachKind } from '@slowglass/core';
import {
  createFakeClock,
  createFakeIdGen,
  createFixtureProvider,
  createSeededRandom,
  FIXTURE_MODEL_KEY,
  textTranscript,
} from '@slowglass/core/testing';
import { openTestDb } from '../../../../__tests__/test-db';
import { createChatStore, type ChatStore } from '../data/chat-store';
import { drain, type DrainDeps } from './drain';

const opts = () => ({ signal: new AbortController().signal, onText: jest.fn() });
const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };

async function setup(
  provider: ModelProvider,
  reach: ReachKind = 'online',
  consent: DrainDeps['consent'] = async () => ok(true),
) {
  const db = await openTestDb();
  const clock = createFakeClock();
  const store = createChatStore({ sql: db.sql, clock, ids: createFakeIdGen(clock, createSeededRandom(3)) });
  const deps: DrainDeps = {
    store,
    model: { provider, modelKey: FIXTURE_MODEL_KEY },
    reach: () => reach,
    consent,
    clock,
    logger,
    newRef: () => 'K7M-2QX',
  };
  return { store, deps };
}

/** A provider that records each call and replays `events`. */
function spyProvider(events: readonly ModelEvent[]) {
  const calls: string[] = [];
  const provider: ModelProvider = {
    kind: ProviderKind.parse('fixture'),
    capabilities: () => undefined,
    stream: (_m, req) => {
      calls.push(req.messages.map((m) => m.role).join(','));
      return (async function* () {
        await Promise.resolve();
        yield* events;
      })();
    },
  };
  return { provider, calls };
}

async function turns(store: ChatStore) {
  const r = await store.listLetters();
  return r.ok ? r.value.map((l) => [l.role, l.body, l.turn]) : [];
}

test('SG-CHAT-002 SG-CHAT-003: a waiting letter is answered through the port and leaves the outbox', async () => {
  const provider = createFixtureProvider([textTranscript('reply', '', ['Glad ', 'you wrote.'])]);
  const { store, deps } = await setup(provider);
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  const o = opts();
  expect(await drain(deps, o)).toEqual({ kind: 'complete' });
  expect(o.onText).toHaveBeenLastCalledWith('Glad you wrote.');
  expect(await turns(store)).toEqual([
    ['user', 'hello', null],
    ['assistant', 'Glad you wrote.', null],
  ]);
});

test('SG-NET-001 SG-NET-003: offline, the letter waits in the post and no request is made', async () => {
  const spy = spyProvider([]);
  const { store, deps } = await setup(spy.provider, 'offline');
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  expect(await drain(deps, opts())).toEqual({ kind: 'waiting', why: 'offline' });
  expect(spy.calls).toEqual([]);
  expect(await turns(store)).toEqual([['user', 'hello', 'waiting-for-network']]);
});

test('SG-CHAT-004 SG-NET-011: letters written while away go as one turn, in written order', async () => {
  const spy = spyProvider([
    { type: 'finish', reason: 'stop', servedBy: { modelKey: FIXTURE_MODEL_KEY, serverFallback: false } },
  ]);
  const { store, deps } = await setup(spy.provider);
  await store.commitLetter({ text: 'one', priority: 'normal' });
  await store.commitLetter({ text: 'two', priority: 'normal' });
  expect(await drain(deps, opts())).toEqual({ kind: 'complete' });
  expect(spy.calls).toEqual(['user']);
  expect(await turns(store)).toEqual([
    ['user', 'one', null],
    ['user', 'two', null],
    ['assistant', '', null],
  ]);
});

test('SG-NET-004: a busy service keeps the letter waiting instead of failing it', async () => {
  const busy = spyProvider([
    {
      type: 'error',
      afterFirstToken: false,
      error: {
        kind: 'provider',
        code: 'Overloaded',
        providerId: ProviderId.parse('fixture'),
        modelKey: FIXTURE_MODEL_KEY,
        afterFirstToken: false,
      },
    },
  ]);
  const { store, deps } = await setup(busy.provider);
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  expect(await drain(deps, opts())).toEqual({ kind: 'waiting', why: 'service-busy' });
  expect(await turns(store)).toEqual([['user', 'hello', 'waiting-for-network']]);
  expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ code: 'Overloaded' }));
});

test('SG-ERR-004: a request the service cannot take fails with a support reference and stays visible', async () => {
  const bad = spyProvider([
    {
      type: 'error',
      afterFirstToken: false,
      error: {
        kind: 'provider',
        code: 'InvalidRequest',
        providerId: ProviderId.parse('fixture'),
        modelKey: FIXTURE_MODEL_KEY,
        afterFirstToken: false,
      },
    },
  ]);
  const { store, deps } = await setup(bad.provider);
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  expect(await drain(deps, opts())).toEqual({ kind: 'failed', ref: 'K7M-2QX' });
  expect(await turns(store)).toEqual([['user', 'hello', 'failed']]);
  expect(await store.pending()).toMatchObject({ ok: true, value: [] });
});

test('SG-CHAT-004: with nothing waiting, drain makes no request', async () => {
  const spy = spyProvider([]);
  const { deps } = await setup(spy.provider);
  expect(await drain(deps, opts())).toEqual({ kind: 'idle' });
  expect(spy.calls).toEqual([]);
});

test('SG-CHAT-007: without a current cloud consent no request is made and the letters are held, a safety letter included', async () => {
  const { provider, calls } = spyProvider([]);
  const { store, deps } = await setup(provider, 'online', async () => ok(false));
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  await store.commitLetter({ text: 'a hard night', priority: 'safety' });
  expect(await drain(deps, opts())).toEqual({ kind: 'held', why: 'consent-needed' });
  expect(calls).toEqual([]);
  expect(await turns(store)).toEqual([
    ['user', 'hello', 'held'],
    ['user', 'a hard night', 'held'],
  ]);
  // Held letters are not lost: once consent is there the same letters go.
  const later = await drain({ ...deps, consent: async () => ok(true) }, opts());
  expect(later.kind).not.toBe('idle');
  expect(calls).toHaveLength(1);
});

test('SG-CHAT-007: a consent ledger that cannot be read fails closed, with no request', async () => {
  const { provider, calls } = spyProvider([]);
  const { store, deps } = await setup(provider, 'online', async () => err({ kind: 'storage', code: 'Busy' }));
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  expect(await drain(deps, opts())).toMatchObject({ kind: 'storage' });
  expect(calls).toEqual([]);
  expect(await turns(store)).toEqual([['user', 'hello', 'queued']]);
});

test('SG-NET-043 P20: a soft landing never parks a safety letter in a quota hold; it waits and goes again', async () => {
  const landing = spyProvider([
    { type: 'error', afterFirstToken: false, error: { kind: 'domain', code: 'AllowanceDeferred' } },
  ]);
  const { store, deps } = await setup(landing.provider);
  await store.commitLetter({ text: 'I want to die.', priority: 'safety' });
  expect(await drain(deps, opts())).toEqual({ kind: 'waiting', why: 'service-busy' });
  expect(await turns(store)).toEqual([['user', 'I want to die.', 'waiting-for-network']]);
});

test('SG-LIMIT-007: a soft landing holds an ordinary letter like a quota hold, and keeps it', async () => {
  const landing = spyProvider([
    { type: 'error', afterFirstToken: false, error: { kind: 'domain', code: 'AllowanceDeferred' } },
  ]);
  const { store, deps } = await setup(landing.provider);
  await store.commitLetter({ text: 'hello', priority: 'normal' });
  expect(await drain(deps, opts())).toEqual({ kind: 'held', why: 'quota' });
  expect(await turns(store)).toEqual([['user', 'hello', 'held']]);
});
