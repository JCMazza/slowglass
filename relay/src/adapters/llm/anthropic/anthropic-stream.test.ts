/**
 * Anthropic adapter, W3-S1: stop reasons, cumulative usage, timeouts and disconnects. Recorded/hand-written
 * SSE goldens and a mocked fetch only: no network, no API key, no spend.
 */
import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, test } from 'vitest';
import type { ModelEvent } from '@slowglass/core';
import { checkModelEventInvariants, createFakeAbort } from '@slowglass/core/testing';
import { bytes, collect, deps, HAIKU, liveCtx, makeCtx, textRequest } from '../../../testing/ctx';
import { AnthropicDecoder, createAnthropicProvider, mapAnthropicError } from './index';
import {
  droppedResponse,
  errorResponse,
  GOLDEN_CUMULATIVE_USAGE,
  GOLDEN_MAX_TOKENS,
  GOLDEN_TEXT,
  sseResponse,
  truncated,
} from './testing/recorded';

const eventsOf = (golden: string): readonly ModelEvent[] => {
  const r = new AnthropicDecoder(HAIKU).bytes(bytes(golden), true);
  if (r.kind !== 'events') throw new Error(`unexpected ${r.kind}`);
  return r.events;
};

const provider = (respond: (init: RequestInit | undefined) => Promise<Response>) =>
  createAnthropicProvider(
    { apiKey: 'test-key-not-real' },
    deps([HAIKU], async (_input, init) => respond(init)),
  );

const terminal = async (respond: (init: RequestInit | undefined) => Promise<Response>) =>
  (await collect(provider(respond).stream(HAIKU.modelKey, textRequest(), liveCtx()))).at(-1);

describe('decode: stop reasons and usage', () => {
  test('SG-MODEL-016 stop_reason max_tokens → finish length', () => {
    const evs = eventsOf(GOLDEN_MAX_TOKENS);
    expect(checkModelEventInvariants(evs)).toEqual([]);
    expect(evs.at(-1)).toMatchObject({ type: 'finish', reason: 'length' });
  });

  test('SG-MODEL-017 cumulative message_delta usage carries cache writes', () => {
    expect(eventsOf(GOLDEN_CUMULATIVE_USAGE).find((e) => e.type === 'usage')).toMatchObject({
      input: 41,
      output: 3,
      cacheRead: 0,
      cacheWrite: 1200,
    });
  });
});

describe('typed errors (SG-MODEL-007)', () => {
  test('SG-MODEL-018 a stream error event (status 200 or unset) maps by its type', () => {
    const h = new Headers();
    const streamErr = (type: string) =>
      new Anthropic.APIError(200, { type: 'error', error: { type } }, undefined, h);
    expect(mapAnthropicError(streamErr('overloaded_error')).code).toBe('Overloaded');
    expect(mapAnthropicError(streamErr('rate_limit_error')).code).toBe('RateLimited');
    expect(mapAnthropicError(streamErr('api_error')).code).toBe('Unavailable');
  });

  test.each([
    [400, 'invalid_request_error', 'InvalidRequest'],
    [402, 'billing_error', 'QuotaExhausted'],
    [404, 'not_found_error', 'InvalidRequest'],
    [413, 'request_too_large', 'InvalidRequest'],
    [429, 'rate_limit_error', 'RateLimited'],
    [500, 'api_error', 'Unavailable'],
    [504, 'timeout_error', 'Timeout'],
    [529, 'overloaded_error', 'Overloaded'],
  ])('HTTP %i %s → %s, before the first token, one request only', async (status, type, code) => {
    let calls = 0;
    const last = await terminal(async () => {
      calls++;
      return Promise.resolve(errorResponse(status, type));
    });
    expect(calls).toBe(1);
    expect(last).toMatchObject({ type: 'error', afterFirstToken: false, error: { code } });
  });
});

describe('disconnects and timeouts', () => {
  test('SG-MODEL-019 a connection lost before any text → Unavailable (fallbackable, no continuation)', async () => {
    const last = await terminal(async () => Promise.resolve(droppedResponse('')));
    expect(last).toMatchObject({ type: 'error', afterFirstToken: false, error: { code: 'Unavailable' } });
  });

  test('SG-MODEL-006 SG-MODEL-019 a connection lost after the first token → StreamDropped', async () => {
    const cut = truncated(GOLDEN_TEXT, 'event: content_block_stop');
    const last = await terminal(async () => Promise.resolve(droppedResponse(cut)));
    expect(last).toMatchObject({ type: 'error', afterFirstToken: true, error: { code: 'StreamDropped' } });
  });

  test('SG-MODEL-019 a body that ends without message_stop after text → StreamDropped', async () => {
    const cut = truncated(GOLDEN_TEXT, 'event: message_delta');
    const evs = await collect(
      provider(async () => Promise.resolve(sseResponse(cut))).stream(
        HAIKU.modelKey,
        textRequest(),
        liveCtx(),
      ),
    );
    expect(evs.filter((e) => e.type === 'error' || e.type === 'finish')).toHaveLength(1);
    expect(evs.at(-1)).toMatchObject({ type: 'error', error: { code: 'StreamDropped' } });
  });

  test('SG-MODEL-020 an upstream that never answers is cut at the step deadline → Timeout', async () => {
    const hang = (init: RequestInit | undefined): Promise<Response> =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    const ctx = { ...makeCtx(createFakeAbort().signal), deadlineMs: 30 };
    const evs = await collect(provider(hang).stream(HAIKU.modelKey, textRequest(), ctx));
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ type: 'error', afterFirstToken: false, error: { code: 'Timeout' } });
  });

  test('a caller abort is a cancellation, never a provider failure', async () => {
    const abort = createFakeAbort();
    const evs = provider(async () => Promise.resolve(sseResponse(GOLDEN_TEXT))).stream(
      HAIKU.modelKey,
      textRequest(),
      makeCtx(abort.signal),
    );
    abort.abort();
    const out = await collect(evs);
    expect(out.at(-1)).toMatchObject({ type: 'error', error: { kind: 'cancelled' } });
  });
});
