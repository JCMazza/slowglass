import { describe, expect, test } from 'vitest';
import { MODEL_KEYS, ProviderId, TurnId, UsdMicros, type SseFrame } from '@slowglass/contracts';
import type { ModelEvent, ModelProvider, ModelRequest, ProviderModel } from '@slowglass/core';
import {
  checkSseInvariants,
  GOLDEN_MIDSTREAM_529_PROVIDER,
  GOLDEN_MIDSTREAM_529_SSE,
} from '@slowglass/core/testing';
import { HAIKU, liveCtx, log, SONNET, textRequest } from '../testing/ctx';
import { runStep, type ChainLink, type StepIo } from './index';

const TURN = TurnId.parse('019aef3c-7a10-7cc2-9a3e-0b6c1d2e3f40');

const finishOn = (model: ProviderModel, text: string): readonly ModelEvent[] => [
  { type: 'start', modelKey: model.modelKey, providerModelId: model.providerModelId },
  { type: 'text_delta', text },
  { type: 'usage', input: 900, output: 40, cacheRead: 800, cacheWrite: 0, costMicros: UsdMicros.parse(0) },
  { type: 'finish', reason: 'stop', servedBy: { modelKey: model.modelKey, serverFallback: false } },
];

const overloadedBeforeToken: readonly ModelEvent[] = [
  {
    type: 'error',
    afterFirstToken: false,
    error: {
      kind: 'provider',
      code: 'Overloaded',
      providerId: ProviderId.parse('anthropic'),
      modelKey: MODEL_KEYS.claudeHaiku,
      afterFirstToken: false,
    },
  },
];

/** A scripted provider that records the requests it was given. */
function scripted(events: readonly ModelEvent[]): { provider: ModelProvider; seen: ModelRequest[] } {
  const seen: ModelRequest[] = [];
  const provider: ModelProvider = {
    kind: HAIKU.provider,
    capabilities: () => undefined,
    async *stream(_model, req) {
      seen.push(req);
      await Promise.resolve();
      yield* events;
    },
  };
  return { provider, seen };
}

function harness(chain: readonly ChainLink[], opts: { goneAfter?: number } = {}) {
  const frames: SseFrame[] = [];
  const state = { aborted: false };
  const io: StepIo = {
    write: async (f) => {
      if (opts.goneAfter !== undefined && frames.length >= opts.goneAfter) return Promise.resolve(false);
      frames.push(f);
      return Promise.resolve(true);
    },
    meta: async (link) => {
      const servedBy = { modelKey: link.model.modelKey, serverFallback: false };
      return Promise.resolve([
        { type: 'meta', turnId: TURN, step: 1, servedBy, lease: 'bGVhc2UtdG9rZW4tZml4dHVyZQ', stepsLeft: 3 },
      ]);
    },
    closing: async ({ finishReason }) =>
      Promise.resolve([
        { type: 'quota', seq: 7, receipt: 'bGVhc2UtdG9rZW4tZml4dHVyZQ' },
        { type: 'done', finishReason, contSig: 'Y29udC1zaWctZml4dHVyZQ' },
      ]),
    contSig: async () => Promise.resolve('Y29udC1zaWctZml4dHVyZQ'),
  };
  const run = async () =>
    runStep({ chain, request: textRequest(), ctx: liveCtx(), abort: () => (state.aborted = true), io, log });
  return { frames, state, run };
}

describe('runStep (chain executor)', () => {
  test('SG-RELAY-003 SPEC-005/P3 GOLDEN: mid-stream 529 → seamless continuation on the next entry, new meta, no replace', async () => {
    const first = scripted(GOLDEN_MIDSTREAM_529_PROVIDER);
    const second = scripted(finishOn(SONNET, 'putting out a new frond.'));
    const h = harness([
      { model: HAIKU, provider: first.provider },
      { model: SONNET, provider: second.provider },
    ]);
    await h.run();
    expect(h.frames).toEqual(GOLDEN_MIDSTREAM_529_SSE);
    expect(checkSseInvariants(h.frames, { continuedAfterError: true })).toEqual([]);
    expect(second.seen[0]?.continuation).toEqual({
      partialText: 'The fern by the east pane is ',
      contSig: 'Y29udC1zaWctZml4dHVyZQ',
    });
  });

  test('SG-RELAY-005 a fallbackable error before the first token moves on without a continuation', async () => {
    const second = scripted(finishOn(SONNET, 'Hello.'));
    const h = harness([
      { model: HAIKU, provider: scripted(overloadedBeforeToken).provider },
      { model: SONNET, provider: second.provider },
    ]);
    await h.run();
    expect(second.seen[0]?.continuation).toBeUndefined();
    expect(h.frames.map((f) => f.type)).toEqual(['meta', 'meta', 'delta', 'usage', 'quota', 'done']);
  });

  test('SG-RELAY-004 chain exhausted after the first token → StreamDropped with partialChars and contSig', async () => {
    const h = harness([{ model: HAIKU, provider: scripted(GOLDEN_MIDSTREAM_529_PROVIDER).provider }]);
    await h.run();
    expect(h.frames.at(-1)).toEqual({
      type: 'error',
      kind: 'provider',
      code: 'StreamDropped',
      afterFirstToken: true,
      partialChars: 'The fern by the east pane is '.length,
      contSig: 'Y29udC1zaWctZml4dHVyZQ',
    });
    expect(checkSseInvariants(h.frames, { continuedAfterError: true })).toEqual([]);
  });

  test('SG-RELAY-002 SPEC-005/P3 an empty chain still ends with exactly one terminal frame', async () => {
    const h = harness([]);
    await h.run();
    expect(h.frames).toEqual([
      { type: 'error', kind: 'provider', code: 'Unavailable', afterFirstToken: false },
    ]);
  });

  test('SG-RELAY-006 client gone → upstream aborted, nothing more written', async () => {
    const h = harness([{ model: HAIKU, provider: scripted(finishOn(HAIKU, 'Hi.')).provider }], {
      goneAfter: 1,
    });
    await h.run();
    expect(h.state.aborted).toBe(true);
    expect(h.frames.map((f) => f.type)).toEqual(['meta']);
  });
});
