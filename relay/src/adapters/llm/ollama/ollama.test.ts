import { describe, expect, test } from 'vitest';
import {
  checkModelEventInvariants,
  createFakeAbort,
  runModelProviderConformance,
} from '@slowglass/core/testing';
import { bytes, collect, deps, liveCtx, makeCtx, OLLAMA, textRequest } from '../../../testing/ctx';
import { create, createOllamaProvider, encodeOllama, OllamaDecoder } from './index';
import { chunkedResponse, RECORDED_TEXT, RECORDED_TOOL } from './testing/recorded';

const BASE = { baseUrl: 'http://localhost:11434' };

describe('encode', () => {
  test('one system message, thinking off, usage requested, tools sorted, no tool_choice', () => {
    const req = textRequest('hi', {
      system: [{ id: 'persona', text: 'You are Hollis.', stability: 'frozen' }],
      tools: [
        { name: 'zeta', description: 'z', inputSchema: { type: 'object' }, strict: false },
        { name: 'alpha', description: 'a', inputSchema: { type: 'object' }, strict: false },
      ],
      toolChoice: { name: 'alpha' },
      sampling: { temperature: 0.3 },
    });
    const body = encodeOllama(req, [], OLLAMA);
    expect(body.model).toBe('qwen3.5:4b');
    expect(body.messages.filter((m) => m.role === 'system')).toHaveLength(1);
    expect(body.messages[0]?.content).toContain('You are Hollis.');
    expect(body.reasoning_effort).toBe('none');
    expect(body.stream_options).toEqual({ include_usage: true });
    expect(body.temperature).toBe(0.3);
    expect(body.tools?.map((t) => JSON.stringify(t).includes('"alpha"'))).toEqual([true, false]);
    expect('tool_choice' in body).toBe(false);
    expect(body.max_tokens).toBe(512);
  });
});

describe('decode: recorded local streams', () => {
  const decodeIn = (raw: string, size: number) => {
    const s = new OllamaDecoder(OLLAMA);
    const all = bytes(raw);
    const events = [];
    for (let i = 0; i < all.length; i += size) {
      const r = s.feed(all.slice(i, i + size), i + size >= all.length);
      expect(r.protocolError).toBe(false);
      events.push(...r.events);
    }
    return events;
  };

  test.each([1, 7, 4096])('text stream is chunk-size independent (chunk %i)', (size) => {
    const evs = decodeIn(RECORDED_TEXT, size);
    expect(checkModelEventInvariants(evs)).toEqual([]);
    expect(evs.map((e) => (e.type === 'text_delta' ? e.text : '')).join('')).toBe(
      'Hello, green fern friend.',
    );
    expect(evs.find((e) => e.type === 'usage')).toMatchObject({ input: 30, output: 7 });
    expect(evs.at(-1)).toMatchObject({ type: 'finish', reason: 'stop' });
  });

  test('tool call: start, fragment, one parse at the end, finish tool_calls', () => {
    const evs = decodeIn(RECORDED_TOOL, 13);
    expect(checkModelEventInvariants(evs)).toEqual([]);
    expect(evs.find((e) => e.type === 'tool_call_start')).toMatchObject({ name: 'note_add' });
    expect(evs.find((e) => e.type === 'tool_call_end')).toMatchObject({
      args: { text: 'I like ginger tea.' },
    });
    expect(evs.at(-1)).toMatchObject({ type: 'finish', reason: 'tool_calls' });
  });

  test('a payload that is not a chunk is a protocol error', () => {
    const r = new OllamaDecoder(OLLAMA).feed(bytes('data: {"choices": 3}\n\n'), true);
    expect(r.protocolError).toBe(true);
  });
});

describe('provider with an injected fetch', () => {
  const provider = (respond: () => Promise<Response>) => createOllamaProvider(BASE, deps([OLLAMA], respond));

  test('passes the conformance kit', async () => {
    const p = provider(async () => Promise.resolve(chunkedResponse(RECORDED_TEXT)));
    await expect(
      runModelProviderConformance(p, OLLAMA.modelKey, { reqs: { text: textRequest() }, makeCtx }),
    ).resolves.toEqual([]);
  });

  test('connection refused (Ollama not running) → Unavailable before the first token (fallbackable)', async () => {
    const p = provider(async () => Promise.reject(new TypeError('fetch failed')));
    const evs = await collect(p.stream(OLLAMA.modelKey, textRequest(), liveCtx()));
    expect(evs).toEqual([expect.objectContaining({ type: 'error', afterFirstToken: false })]);
    expect(evs[0]).toMatchObject({ error: { code: 'Unavailable' } });
  });

  test('404 (model not pulled) → Unavailable; 503 → Overloaded', async () => {
    const at = async (status: number) =>
      collect(
        provider(async () => Promise.resolve(new Response('{}', { status }))).stream(
          OLLAMA.modelKey,
          textRequest(),
          liveCtx(),
        ),
      );
    expect((await at(404))[0]).toMatchObject({ error: { code: 'Unavailable' } });
    expect((await at(503))[0]).toMatchObject({ error: { code: 'Overloaded' } });
  });

  test('a cut after the first token → StreamDropped with afterFirstToken', async () => {
    const cut = RECORDED_TEXT.indexOf('data:', RECORDED_TEXT.indexOf(' green')) + 10;
    const p = provider(async () => Promise.resolve(chunkedResponse(RECORDED_TEXT, { cutAfter: cut })));
    const evs = await collect(p.stream(OLLAMA.modelKey, textRequest(), liveCtx()));
    expect(evs.some((e) => e.type === 'text_delta')).toBe(true);
    expect(evs.at(-1)).toMatchObject({
      type: 'error',
      afterFirstToken: true,
      error: { code: 'StreamDropped' },
    });
  });

  test('abort mid-stream → one cancelled terminal event', async () => {
    const ac = createFakeAbort();
    const p = provider(async () => Promise.resolve(chunkedResponse(RECORDED_TEXT)));
    const evs = [];
    for await (const e of p.stream(OLLAMA.modelKey, textRequest(), makeCtx(ac.signal))) {
      evs.push(e);
      if (e.type === 'text_delta') ac.abort();
    }
    expect(evs.at(-1)).toMatchObject({ type: 'error', error: { kind: 'cancelled' } });
    expect(evs.filter((e) => e.type === 'error')).toHaveLength(1);
  });

  test('factory rejects a non-http base URL', () => {
    expect(create({ baseUrl: 'file:///etc' }, deps([OLLAMA], fetch)).ok).toBe(false);
    expect(create(BASE, deps([OLLAMA], fetch)).ok).toBe(true);
  });
});
