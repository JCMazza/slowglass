import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, test } from 'vitest';
import { ProviderKind } from '@slowglass/contracts';
import { checkModelEventInvariants, runModelProviderConformance } from '@slowglass/core/testing';
import { bytes, collect, deps, HAIKU, liveCtx, makeCtx, SONNET, textRequest } from '../../../testing/ctx';
import { AnthropicDecoder, createAnthropicProvider, encodeAnthropic, mapAnthropicError } from './index';
import {
  errorResponse,
  GOLDEN_MIDSTREAM_529,
  GOLDEN_REFUSAL,
  GOLDEN_TEXT,
  GOLDEN_THINKING_TOOL,
  sseResponse,
} from './testing/recorded';

const PERSONA = [{ id: 'persona', text: 'You are Hollis.', stability: 'frozen' as const }];

describe('encode: cache layout and request rules', () => {
  const req = textRequest('How is the fern?', {
    system: [{ id: 'user.block', text: 'Field notes: likes ginger tea.', stability: 'session' }],
    messages: [
      { role: 'user', parts: [{ type: 'text', text: 'hi' }] },
      { role: 'assistant', parts: [{ type: 'text', text: 'Good evening.' }] },
      { role: 'user', parts: [{ type: 'text', text: 'How is the fern?' }] },
    ],
    operatorNotes: [{ kind: 'local_time', isoLocal: '2026-12-06T21:40:00' }],
    tools: [
      { name: 'zeta', description: 'z', inputSchema: { type: 'object', properties: {} }, strict: true },
      { name: 'alpha', description: 'a', inputSchema: { type: 'object', properties: {} }, strict: true },
    ],
    toolChoice: 'required',
    sampling: { temperature: 0.2 },
    effort: 'low',
  });
  const p = encodeAnthropic(req, PERSONA, HAIKU);

  test('frozen persona carries the 1h breakpoint; the session user block opens the first user turn', () => {
    expect(p.system).toEqual([
      { type: 'text', text: 'You are Hollis.', cache_control: { type: 'ephemeral', ttl: '1h' } },
    ]);
    const first = p.messages[0];
    expect(first?.role).toBe('user');
    expect(Array.isArray(first?.content) ? first.content[0] : null).toMatchObject({
      type: 'text',
      text: 'Field notes: likes ginger tea.',
      cache_control: { type: 'ephemeral' },
    });
    expect(p.cache_control).toEqual({ type: 'ephemeral' });
  });

  test('volatile operator notes and the tool-choice instruction go last, as a system message', () => {
    const last = p.messages.at(-1);
    expect(last?.role).toBe('system');
    const body = JSON.stringify(last?.content);
    expect(body).toContain('2026-12-06T21:40:00');
  });

  test('tools sorted and strict; sampling and thinking dropped; effort set; streaming', () => {
    expect(p.tools?.map((t) => ('name' in t ? t.name : ''))).toEqual(['alpha', 'zeta']);
    expect('temperature' in p || 'top_p' in p || 'thinking' in p).toBe(false);
    expect(p.output_config).toMatchObject({ effort: 'low' });
    expect(p.stream).toBe(true);
    expect(p.model).toBe('claude-haiku-5-5');
  });

  test('rendering the same request twice is byte-identical (cache stability)', () => {
    expect(JSON.stringify(encodeAnthropic(req, PERSONA, HAIKU))).toBe(JSON.stringify(p));
  });

  test('reasoning blocks replay only to the model that wrote them', () => {
    const withReasoning = textRequest('x', {
      messages: [
        { role: 'user', parts: [{ type: 'text', text: 'q' }] },
        {
          role: 'assistant',
          parts: [
            {
              type: 'reasoning',
              provider: ProviderKind.parse('anthropic'),
              modelKey: SONNET.modelKey,
              opaque: { type: 'thinking', thinking: '', signature: 'sig' },
            },
            { type: 'text', text: 'a' },
          ],
        },
        { role: 'user', parts: [{ type: 'text', text: 'q2' }] },
      ],
    });
    const onSonnet = encodeAnthropic(withReasoning, [], SONNET).messages[1]?.content;
    const onHaiku = encodeAnthropic(withReasoning, [], HAIKU).messages[1]?.content;
    expect(Array.isArray(onSonnet) ? onSonnet[0]?.type : null).toBe('thinking');
    expect(Array.isArray(onHaiku) ? onHaiku.map((b) => b.type) : null).toEqual(['text']);
  });
});

describe('decode: SSE goldens', () => {
  const decodeAll = (golden: string, model = HAIKU) => new AnthropicDecoder(model).bytes(bytes(golden), true);
  const eventsOf = (golden: string, model = HAIKU) => {
    const r = decodeAll(golden, model);
    if (r.kind !== 'events') throw new Error(`unexpected ${r.kind}`);
    return r.events;
  };

  test('text: deltas, usage with cache reads, finish stop', () => {
    const evs = eventsOf(GOLDEN_TEXT);
    expect(checkModelEventInvariants(evs)).toEqual([]);
    const text = evs.map((e) => (e.type === 'text_delta' ? e.text : '')).join('');
    expect(text).toBe('The fern is putting out a new frond.');
    expect(evs.find((e) => e.type === 'usage')).toMatchObject({ input: 40, output: 12, cacheRead: 900 });
    expect(evs.at(-1)).toMatchObject({ type: 'finish', reason: 'stop' });
  });

  test('thinking + tool use: one JSON parse at block stop, reasoning kept opaque', () => {
    const evs = eventsOf(GOLDEN_THINKING_TOOL, SONNET);
    expect(checkModelEventInvariants(evs)).toEqual([]);
    expect(evs.find((e) => e.type === 'tool_call_end')).toEqual({
      type: 'tool_call_end',
      id: 'toolu_01',
      args: { text: 'ginger tea' },
    });
    expect(evs.find((e) => e.type === 'reasoning_block')).toMatchObject({
      part: {
        type: 'reasoning',
        modelKey: SONNET.modelKey,
        opaque: { type: 'thinking', signature: 'c2lnLWdvbGRlbg' },
      },
    });
    expect(evs.at(-1)).toMatchObject({ type: 'finish', reason: 'tool_calls' });
  });

  test('stop_reason refusal → finish.refusal with the category', () => {
    expect(eventsOf(GOLDEN_REFUSAL).at(-1)).toMatchObject({
      type: 'finish',
      reason: 'refusal',
      refusal: { category: 'cyber' },
    });
  });

  test('a mid-stream error event surfaces as upstream-error', () => {
    expect(decodeAll(GOLDEN_MIDSTREAM_529)).toMatchObject({
      kind: 'upstream-error',
      errorType: 'overloaded_error',
    });
  });
});

describe('provider over the real SDK with an injected fetch (no network, no spend)', () => {
  const provider = (respond: () => Response) =>
    createAnthropicProvider(
      { apiKey: 'test-key-not-real' },
      deps([HAIKU], async () => Promise.resolve(respond())),
    );

  test('passes the conformance kit', async () => {
    const p = provider(() => sseResponse(GOLDEN_TEXT));
    await expect(
      runModelProviderConformance(p, HAIKU.modelKey, { reqs: { text: textRequest() }, makeCtx }),
    ).resolves.toEqual([]);
  });

  test('SG-MODEL-008 one request only (maxRetries 0); 529 before the first byte → Overloaded with retry-after', async () => {
    let calls = 0;
    const p = provider(() => {
      calls++;
      return errorResponse(529, 'overloaded_error', { retryAfter: '1' });
    });
    const evs = await collect(p.stream(HAIKU.modelKey, textRequest(), liveCtx()));
    expect(calls).toBe(1);
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({
      type: 'error',
      afterFirstToken: false,
      error: { code: 'Overloaded', retryAfterMs: 1000 },
    });
  });

  test('the spend cap (429 enforced_spend_limit_reached) → QuotaExhausted, not RateLimited', async () => {
    const p = provider(() =>
      errorResponse(429, 'rate_limit_error', { errorCode: 'enforced_spend_limit_reached' }),
    );
    const evs = await collect(p.stream(HAIKU.modelKey, textRequest(), liveCtx()));
    expect(evs.at(-1)).toMatchObject({ error: { code: 'QuotaExhausted' } });
  });

  test('SG-MODEL-006 mid-stream 529 after the first token → StreamDropped (the relay continues it)', async () => {
    const p = provider(() => sseResponse(GOLDEN_MIDSTREAM_529));
    const evs = await collect(p.stream(HAIKU.modelKey, textRequest(), liveCtx()));
    expect(evs.some((e) => e.type === 'text_delta')).toBe(true);
    expect(evs.at(-1)).toMatchObject({
      type: 'error',
      afterFirstToken: true,
      error: { code: 'StreamDropped' },
    });
  });

  test('SG-MODEL-007 typed SDK classes map without string matching', () => {
    const h = new Headers();
    expect(mapAnthropicError(new Anthropic.AuthenticationError(401, undefined, undefined, h)).code).toBe(
      'Auth',
    );
    expect(mapAnthropicError(new Anthropic.BadRequestError(400, undefined, undefined, h)).code).toBe(
      'InvalidRequest',
    );
    expect(mapAnthropicError(new Anthropic.APIConnectionError({})).code).toBe('Unavailable');
    expect(mapAnthropicError(new Error('x')).code).toBe('AdapterBug');
  });
});
