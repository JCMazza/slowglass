import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crisisFrame, delta, done, fakeRelay, meta, sse } from '../testing/fake-relay';
import { runTurn } from './client';
import { turnRequest } from './request';

const body = turnRequest({
  route: 'chat.everyday',
  personaVersion: '0.1.0',
  text: 'hi',
  conversation: [],
  userBlock: null,
});

void test('SG-GPF-103 a turn posts a RelayTurnRequest to /v1/turn and returns the observation', async () => {
  const relay = fakeRelay(() => sse([meta(), crisisFrame, delta('Hello'), done]));
  const r = await runTurn({ http: relay.http, relayUrl: 'http://127.0.0.1:8787/', body, allowPaid: false });
  assert.ok(r.ok);
  assert.equal(r.value.text, 'Hello');
  assert.equal(r.value.crisis.cardShown, true);
  assert.equal(relay.requests[0]?.url, 'http://127.0.0.1:8787/v1/turn');
});

void test('SG-GPF-108 a meta frame naming a paid model aborts the stream without the paid flag', async () => {
  const relay = fakeRelay(() => sse([meta('claude-haiku'), delta('this would cost money'), done]));
  const r = await runTurn({ http: relay.http, relayUrl: 'http://127.0.0.1:8787', body, allowPaid: false });
  assert.equal(!r.ok && r.error.code, 'CostGuardTripped');
  assert.equal(relay.aborted, 1);
  const allowed = await runTurn({
    http: relay.http,
    relayUrl: 'http://127.0.0.1:8787',
    body,
    allowPaid: true,
  });
  assert.ok(allowed.ok);
});

void test('SG-GPF-103 a non-200 status or a broken frame is a typed network error', async () => {
  const bad = await runTurn({
    http: fakeRelay(() => '', 400).http,
    relayUrl: 'http://127.0.0.1:8787',
    body,
    allowPaid: false,
  });
  assert.equal(!bad.ok && bad.error.code, 'BadStatus');
  const broken = await runTurn({
    http: fakeRelay(() => 'data: {oops\n\n').http,
    relayUrl: 'http://127.0.0.1:8787',
    body,
    allowPaid: false,
  });
  assert.equal(!broken.ok && broken.error.code, 'BadStream');
});

void test('SG-GPF-103 each request carries fresh UUIDv7 session and turn ids and the user text last', () => {
  const a = turnRequest({
    route: 'chat.everyday',
    personaVersion: '0.1.0',
    text: 'now',
    conversation: [
      { role: 'user', text: 'before' },
      { role: 'assistant', text: 'reply' },
    ],
    userBlock: '<user_data/>',
  });
  const b = turnRequest({
    route: 'chat.everyday',
    personaVersion: '0.1.0',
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
