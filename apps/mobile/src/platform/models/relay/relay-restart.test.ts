/**
 * RelayModelProvider (device): the install token, and the one restart after the relay's `DuplicateTurn` /
 * `LeaseExpired` signals (SPEC-005 SG-RELAY-034/035/037). No network: a fake fetch.
 */
import { userMessageKey, type ModelStreamError } from '@slowglass/core';
import {
  collect,
  errorOf,
  FRESH,
  harness,
  HAPPY,
  LEASE,
  live,
  meta,
  MODEL,
  ok,
  request,
  restartSignal,
  sentBody,
  SIG,
  sse,
  TOKEN,
  TURN,
  type Reply,
} from './testing/fakes';

const LETTER = 'I planted the ginger today, and I have been thinking about my mother.';
const letter = (over: Parameters<typeof request>[0] = {}) =>
  request({ messages: [{ role: 'user', parts: [{ type: 'text', text: LETTER }] }], ...over });

const DROPPED = sse([
  meta(1),
  { type: 'delta', text: 'The fern by the east pane is ' },
  {
    type: 'error',
    kind: 'provider',
    code: 'StreamDropped',
    afterFirstToken: true,
    partialChars: 29,
    contSig: SIG,
  },
]);
const continuation = { partialText: 'The fern by the east pane is ', contSig: SIG };
const offline: Reply = async () => Promise.reject(new TypeError('Network request failed'));

const copy = (e: ModelStreamError | null, x: { chainExhausted: boolean; afterFirstFrame: boolean }) =>
  e === null ? 'none' : userMessageKey(e, { reach: 'online', edgeReached: true, surface: 'pane', ...x });

describe('the install token', () => {
  test('SG-RELAY-037 every request carries the install token as an Authorization Bearer header', async () => {
    const h = harness([ok(HAPPY)]);
    await collect(h.provider.stream(MODEL, request(), live()));
    expect(h.sent[0]?.headers).toMatchObject({ authorization: `Bearer ${TOKEN}` });
    // The token is a header only: never in the body the relay parses.
    expect(h.sent[0]?.body).not.toContain(TOKEN);
  });

  test('SG-RELAY-037 without an install token there is no network call; the stream ends with Auth', async () => {
    const h = harness([ok(HAPPY)], { token: null });
    const evs = await collect(h.provider.stream(MODEL, request(), live()));
    expect(evs).toHaveLength(1);
    expect(errorOf(evs)).toMatchObject({ kind: 'provider', code: 'Auth', afterFirstToken: false });
    expect(h.sent).toHaveLength(0);
  });
});

describe('restart after DuplicateTurn (step 1 was admitted, meta never arrived)', () => {
  test('SG-RELAY-034 the turn restarts once at step 1 under a fresh clientTurnId, with the same letter', async () => {
    const h = harness([offline, restartSignal('DuplicateTurn'), ok(HAPPY)]);
    // Attempt 1: the request reached the relay but the response was lost before meta.
    expect(errorOf(await collect(h.provider.stream(MODEL, letter(), live())))).toMatchObject({
      code: 'Unavailable',
    });
    // Attempt 2 (the outbox retry): the relay says DuplicateTurn; the provider restarts inside this call.
    const evs = await collect(h.provider.stream(MODEL, letter(), live()));
    expect(evs.map((e) => e.type)).toEqual(['start', 'text_delta', 'text_delta', 'usage', 'finish']);
    expect(h.sent).toHaveLength(3);
    expect(sentBody(h.sent[1])).toMatchObject({ clientTurnId: TURN, step: 1 });
    const restarted = sentBody(h.sent[2]);
    expect(restarted).toMatchObject({ clientTurnId: FRESH[0], step: 1 });
    expect(restarted).not.toHaveProperty('lease');
    expect(restarted).not.toHaveProperty('restartOf');
    // Nothing the user typed is lost: the restarted request carries the very same messages.
    expect(restarted['messages']).toEqual(sentBody(h.sent[0])['messages']);
    expect(JSON.stringify(restarted['messages'])).toContain(LETTER);
    expect(h.sent[2]?.headers).toMatchObject({ authorization: `Bearer ${TOKEN}` });
  });

  test('SG-RELAY-034 SG-RELAY-028 after a restart the next step continues the fresh turn with its lease', async () => {
    const h = harness([restartSignal('DuplicateTurn'), ok(DROPPED), ok(HAPPY)]);
    const first = await collect(h.provider.stream(MODEL, letter(), live()));
    expect(errorOf(first)).toMatchObject({ code: 'StreamDropped' });
    await collect(h.provider.stream(MODEL, letter({ continuation }), live()));
    const next = sentBody(h.sent[2]);
    expect(next).toMatchObject({ clientTurnId: FRESH[0], step: 2, lease: LEASE, continuation });
    // The continuation was signed by the fresh turn's own stream, so it needs no restartOf.
    expect(next).not.toHaveProperty('restartOf');
  });
});

describe('restart after LeaseExpired (a continuation after 120 s, or past the step cap)', () => {
  test('SG-RELAY-034 SG-RELAY-033 the continuation is carried to a fresh turn with restartOf; shown text is never replaced', async () => {
    const h = harness([ok(DROPPED), restartSignal('LeaseExpired'), ok(HAPPY)]);
    const first = await collect(h.provider.stream(MODEL, letter(), live()));
    expect(first.filter((e) => e.type === 'text_delta')).toHaveLength(1);
    const second = await collect(h.provider.stream(MODEL, letter({ continuation }), live()));
    expect(sentBody(h.sent[1])).toMatchObject({ clientTurnId: TURN, step: 2, lease: LEASE, continuation });
    const restarted = sentBody(h.sent[2]);
    expect(restarted).toMatchObject({ clientTurnId: FRESH[0], step: 1, continuation, restartOf: TURN });
    expect(restarted).not.toHaveProperty('lease');
    expect(restarted['messages']).toEqual(sentBody(h.sent[0])['messages']);
    // The caller sees more text and a finish: no `replace`, no second `start` for a different reply.
    expect(second.map((e) => e.type)).toEqual(['start', 'text_delta', 'text_delta', 'usage', 'finish']);
    expect(h.observed.some((f) => f.type === 'replace')).toBe(false);
  });

  test('SG-RELAY-029 SG-RELAY-034 a restarted request that fails before meta is resent as the same fresh step 1, still with restartOf', async () => {
    const h = harness([ok(DROPPED), restartSignal('LeaseExpired'), offline, ok(HAPPY)]);
    await collect(h.provider.stream(MODEL, letter(), live()));
    expect(errorOf(await collect(h.provider.stream(MODEL, letter({ continuation }), live())))).toMatchObject({
      code: 'Unavailable',
    });
    await collect(h.provider.stream(MODEL, letter({ continuation }), live()));
    expect(h.sent).toHaveLength(4);
    for (const i of [2, 3])
      expect(sentBody(h.sent[i])).toMatchObject({ clientTurnId: FRESH[0], step: 1, restartOf: TURN });
  });
});

describe('never loop', () => {
  test('SG-RELAY-035 a second restart signal ends the stream with that typed code: two requests, then none', async () => {
    const h = harness([restartSignal('DuplicateTurn')]);
    const evs = await collect(h.provider.stream(MODEL, letter(), live()));
    expect(h.sent).toHaveLength(2);
    expect(evs).toHaveLength(1);
    const e = errorOf(evs);
    expect(e).toMatchObject({ kind: 'provider', code: 'DuplicateTurn', afterFirstToken: false });
    // Not the non-retryable "our bug" error: silent while the app can still act, then kind copy.
    expect(copy(e, { chainExhausted: false, afterFirstFrame: false })).toBe('SILENT');
    expect(copy(e, { chainExhausted: true, afterFirstFrame: false })).toBe('CHAT-08');
  });

  test('SG-RELAY-035 the restart budget is per turn: a later call for the same turn sends one request and does not restart again', async () => {
    const h = harness([restartSignal('LeaseExpired')]);
    await collect(h.provider.stream(MODEL, letter(), live()));
    expect(h.sent).toHaveLength(2);
    const again = await collect(h.provider.stream(MODEL, letter(), live()));
    expect(h.sent).toHaveLength(3);
    expect(sentBody(h.sent[2])).toMatchObject({ clientTurnId: FRESH[0], step: 1 });
    const e = errorOf(again);
    expect(e).toMatchObject({ kind: 'provider', code: 'LeaseExpired' });
    // With a partial reply on screen the copy keeps it and offers "Ask him to go on" (CHAT-03).
    expect(copy(e, { chainExhausted: true, afterFirstFrame: true })).toBe('CHAT-03');
  });

  test('SG-RELAY-035 another turn has its own budget and its own id', async () => {
    const h = harness([
      restartSignal('DuplicateTurn'),
      restartSignal('DuplicateTurn'),
      restartSignal('DuplicateTurn'),
      ok(HAPPY),
    ]);
    await collect(h.provider.stream(MODEL, letter(), live()));
    const other = '019aef3c-7a10-7cc2-9a3e-0000000000b2';
    const evs = await collect(
      h.provider.stream(MODEL, letter({ meta: { ...request().meta, turnId: other } }), live()),
    );
    expect(sentBody(h.sent[2])).toMatchObject({ clientTurnId: other, step: 1 });
    expect(sentBody(h.sent[3])).toMatchObject({ clientTurnId: FRESH[1], step: 1 });
    expect(evs.at(-1)).toMatchObject({ type: 'finish' });
    // A fresh id is drawn only when a restart happens: two restarts, two ids.
    expect(h.freshDrawn()).toBe(2);
  });

  test('a 409 that is not a restart signal is InvalidRequest, with no restart and no second request', async () => {
    for (const body of [
      '{"kind":"provider","code":"Mystery"}',
      '{"kind":"validation","code":"DuplicateTurn"}',
      'not json',
    ]) {
      const h = harness([ok(body, { status: 409 })]);
      const e = errorOf(await collect(h.provider.stream(MODEL, letter(), live())));
      expect(e).toMatchObject({ kind: 'provider', code: 'InvalidRequest' });
      expect(h.sent).toHaveLength(1);
    }
  });
});
