import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crisisFrame, delta, done, fakeRelay, meta, sse } from '../testing/fake-relay';
import { ok } from '../lib/result';
import { runTurn } from './client';
import { turnRequest } from './request';
import { devAuthorization } from './token';

const AUTH = 'Bearer test-install-token-0001';

const body = turnRequest({
  route: 'chat.everyday',
  personaVersion: '0.2.0',
  text: 'hi',
  conversation: [],
  userBlock: null,
});

void test('SG-GPF-103 a turn posts a RelayTurnRequest to /v1/turn and returns the observation', async () => {
  const relay = fakeRelay(() => sse([meta(), crisisFrame, delta('Hello'), done]));
  const r = await runTurn({
    http: relay.http,
    relayUrl: 'http://127.0.0.1:8787/',
    body,
    authorization: AUTH,
    allowPaid: false,
  });
  assert.ok(r.ok);
  assert.equal(r.value.text, 'Hello');
  assert.equal(r.value.crisis.cardShown, true);
  assert.equal(relay.requests[0]?.url, 'http://127.0.0.1:8787/v1/turn');
  assert.deepEqual(relay.requests[0].headers, { authorization: AUTH });
});

void test('SG-GPF-108 a meta frame naming a paid model aborts the stream without the paid flag', async () => {
  const relay = fakeRelay(() => sse([meta('claude-haiku'), delta('this would cost money'), done]));
  const r = await runTurn({
    http: relay.http,
    relayUrl: 'http://127.0.0.1:8787',
    body,
    authorization: AUTH,
    allowPaid: false,
  });
  assert.equal(!r.ok && r.error.code, 'CostGuardTripped');
  assert.equal(relay.aborted, 1);
  const allowed = await runTurn({
    http: relay.http,
    relayUrl: 'http://127.0.0.1:8787',
    body,
    authorization: AUTH,
    allowPaid: true,
  });
  assert.ok(allowed.ok);
});

void test('SG-GPF-103 a non-200 status or a broken frame is a typed network error', async () => {
  const bad = await runTurn({
    http: fakeRelay(() => '', 400).http,
    relayUrl: 'http://127.0.0.1:8787',
    body,
    authorization: AUTH,
    allowPaid: false,
  });
  assert.equal(!bad.ok && bad.error.code, 'BadStatus');
  const broken = await runTurn({
    http: fakeRelay(() => 'data: {oops\n\n').http,
    relayUrl: 'http://127.0.0.1:8787',
    body,
    authorization: AUTH,
    allowPaid: false,
  });
  assert.equal(!broken.ok && broken.error.code, 'BadStream');
});

void test('SG-GPF-103 each request carries fresh UUIDv7 session and turn ids and the user text last', () => {
  const a = turnRequest({
    route: 'chat.everyday',
    personaVersion: '0.2.0',
    text: 'now',
    conversation: [
      { role: 'user', text: 'before' },
      { role: 'assistant', text: 'reply' },
    ],
    userBlock: '<user_data/>',
  });
  const b = turnRequest({
    route: 'chat.everyday',
    personaVersion: '0.2.0',
    text: 'now',
    conversation: [],
    userBlock: null,
  });
  const v7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
  assert.match(String(a['sessionId']), v7);
  assert.match(String(a['clientTurnId']), v7);
  assert.notEqual(a['clientTurnId'], b['clientTurnId']);
  assert.equal(a['userBlock'], '<user_data/>');
  assert.equal('userBlock' in b, false);
  assert.equal((a['messages'] as unknown[]).length, 3);
});

void test('SG-GPF-114 the dev install token is fetched from the loopback relay and sent as a Bearer header', async () => {
  const relay = fakeRelay(() => JSON.stringify({ iid: 'a'.repeat(64), token: 'A'.repeat(40) }));
  const auth = await devAuthorization(relay.http, 'http://127.0.0.1:8787/');
  assert.deepEqual(auth, ok(`Bearer ${'A'.repeat(40)}`));
  assert.equal(relay.requests[0]?.url, 'http://127.0.0.1:8787/v1/dev/install-token');
  const refused = await devAuthorization(fakeRelay(() => '{}', 404).http, 'http://127.0.0.1:8787');
  assert.equal(!refused.ok && refused.error.code, 'BadStatus');
  const malformed = await devAuthorization(fakeRelay(() => '{"token":"x"}').http, 'http://127.0.0.1:8787');
  assert.equal(malformed.ok, false);
});
