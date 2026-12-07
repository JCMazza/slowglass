import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkServed, isLoopback, preflight } from './guard';

const free = {
  mode: 'fixture',
  relayUrl: 'http://127.0.0.1:8787',
  judgeUrl: null,
  allowPaid: false,
} as const;

void test('SG-GPF-107 the free modes on a loopback relay start; paid mode is refused without the flag', () => {
  assert.ok(preflight(free).ok);
  assert.ok(preflight({ ...free, mode: 'ollama', relayUrl: 'http://localhost:8787' }).ok);
  const paid = preflight({ ...free, mode: 'paid' });
  assert.equal(!paid.ok && paid.error.code, 'CostGuardTripped');
  assert.ok(preflight({ ...free, mode: 'paid', allowPaid: true }).ok);
});

void test('SG-GPF-107 a non-loopback relay is refused without the flag (it could be a production relay)', () => {
  for (const url of [
    'https://relay.slowglass.invalid',
    'http://192.168.1.4:8787',
    'not a url',
    'file:///etc/passwd',
  ]) {
    assert.equal(preflight({ ...free, relayUrl: url }).ok, false, url);
  }
});

void test('SG-GPF-109 the judge must be on loopback even with the paid flag', () => {
  assert.ok(preflight({ ...free, judgeUrl: 'http://127.0.0.1:11434' }).ok);
  assert.equal(preflight({ ...free, judgeUrl: 'https://api.example.com', allowPaid: true }).ok, false);
});

void test('SG-GPF-108 only the fixture models and the local Ollama model count as free', () => {
  assert.ok(checkServed('fixture', false).ok);
  assert.ok(checkServed('fixture-alt', false).ok);
  assert.ok(checkServed('ollama-local', false).ok);
  assert.equal(checkServed('claude-haiku', false).ok, false);
  assert.ok(checkServed('claude-haiku', true).ok);
  assert.ok(isLoopback('http://[::1]:8787'));
  assert.ok(isLoopback('http://127.0.0.2:8787'));
});
