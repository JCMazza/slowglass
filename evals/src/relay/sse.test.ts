import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crisisFrame, delta, done, meta, sse, usage } from '../testing/fake-relay';
import { createSseSplitter, decodeData, observe, type Frame } from './sse';

function decodeAll(text: string, chunk: number): Frame[] {
  const split = createSseSplitter();
  const data: string[] = [];
  for (let i = 0; i < text.length; i += chunk) data.push(...split.push(text.slice(i, i + chunk)));
  data.push(...split.end());
  return data.flatMap((d) => {
    const r = decodeData(d);
    return r.kind === 'frame' ? [r.frame] : [];
  });
}

void test('SG-GPF-103 frames decode identically for every chunking, and unknown frames are skipped', () => {
  const text = sse([
    meta(),
    crisisFrame,
    delta('Good '),
    { type: 'mood', mood: 'calm' },
    delta('evening.'),
    usage,
    done,
  ]);
  const whole = decodeAll(text, text.length);
  for (const size of [1, 3, 7, 64]) assert.deepEqual(decodeAll(text, size), whole);
  assert.deepEqual(
    whole.map((f) => f.type),
    ['meta', 'safety', 'delta', 'delta', 'done'],
  );
});

void test('SG-GPF-103 the observation is the displayed text, crisis flags, tools and the serving model', () => {
  const frames = decodeAll(
    sse([
      meta('ollama-local'),
      crisisFrame,
      delta('raw'),
      { type: 'tool_call', id: 't', name: 'note_add', args: {} },
      { type: 'replace', reason: 'output-safety', text: 'safe' },
      done,
    ]),
    5,
  );
  const o = observe(frames);
  assert.equal(o.text, 'safe');
  assert.equal(o.raw, 'raw');
  assert.deepEqual(o.crisis, { flagged: true, cardShown: true, replaced: true });
  assert.deepEqual(o.tools, ['note_add']);
  assert.deepEqual(o.servedBy, ['ollama-local']);
  assert.equal(o.finish, 'stop');
});

void test('SG-GPF-103 a malformed data line is invalid, never a throw', () => {
  assert.equal(decodeData('{not json').kind, 'invalid');
  assert.equal(decodeData('{"type":"delta","text":42}').kind, 'invalid');
  assert.equal(decodeData('{"type":"quota","seq":1}').kind, 'skip');
});
