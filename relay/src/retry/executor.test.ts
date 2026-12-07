import { describe, expect, test } from 'vitest';
import { MODEL_KEYS, ProviderId, TurnId, UsdMicros, type SseFrame } from '@slowglass/contracts';
import {
  BREAKER_LIMITS,
  BreakerBook,
  type EscalationCause,
  type ModelEvent,
  type ModelProvider,
  type ModelRequest,
  type ProviderCode,
  type ProviderModel,
} from '@slowglass/core';
import {
  checkSseInvariants,
  GOLDEN_MIDSTREAM_529_PROVIDER,
  GOLDEN_MIDSTREAM_529_SSE,
} from '@slowglass/core/testing';
import { CLOSING_LINES } from '../safety/output-lines';
import { HAIKU, liveCtx, log, SONNET, textRequest } from '../testing/ctx';
import { runStep, type ChainLink, type StepIo } from './index';

const TURN = TurnId.parse('019aef3c-7a10-7cc2-9a3e-0b6c1d2e3f40');
const SIG = 'Y29udC1zaWctZml4dHVyZQ';

const finishOn = (model: ProviderModel, text: string | readonly string[]): readonly ModelEvent[] => [
  { type: 'start', modelKey: model.modelKey, providerModelId: model.providerModelId },
  ...(typeof text === 'string' ? [text] : text).map((t): ModelEvent => ({ type: 'text_delta', text: t })),
  { type: 'usage', input: 900, output: 40, cacheRead: 800, cacheWrite: 0, costMicros: UsdMicros.parse(0) },
  { type: 'finish', reason: 'stop', servedBy: { modelKey: model.modelKey, serverFallback: false } },
];

const failBeforeToken = (code: ProviderCode, retryAfterMs?: number): readonly ModelEvent[] => [
  {
    type: 'error',
    afterFirstToken: false,
    error: {
      kind: 'provider',
      code,
      providerId: ProviderId.parse('anthropic'),
      modelKey: MODEL_KEYS.claudeHaiku,
      afterFirstToken: false,
      ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
    },
  },
];
const refusal = (model: ProviderModel): readonly ModelEvent[] => [
  {
    type: 'finish',
    reason: 'refusal',
    refusal: { category: null },
    servedBy: { modelKey: model.modelKey, serverFallback: false },
  },
];

/** A scripted provider: call n replays script n (the last one repeats). Records the requests it was given. */
function scripted(...scripts: (readonly ModelEvent[])[]): { provider: ModelProvider; seen: ModelRequest[] } {
  const seen: ModelRequest[] = [];
  const provider: ModelProvider = {
    kind: HAIKU.provider,
    capabilities: () => undefined,
    async *stream(_model, req) {
      seen.push(req);
      await Promise.resolve();
      yield* scripts[Math.min(seen.length - 1, scripts.length - 1)] ?? [];
    },
  };
  return { provider, seen };
}

interface HarnessOpts {
  readonly goneAfter?: number;
  readonly breakers?: BreakerBook;
  readonly onRefusal?: { chain: readonly ChainLink[]; request: ModelRequest } | null;
  readonly crisis?: boolean;
  readonly request?: ModelRequest;
  readonly now?: { t: number };
}

function harness(chain: readonly ChainLink[], opts: HarnessOpts = {}) {
  const frames: SseFrame[] = [];
  const state = { aborted: false, sleeps: [] as number[], raised: [] as EscalationCause[] };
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
        { type: 'done', finishReason, contSig: SIG },
      ]),
    contSig: async () => Promise.resolve(SIG),
    droppedSig: async () => Promise.resolve(SIG),
  };
  const clock = opts.now ?? { t: 0 };
  const run = async () =>
    runStep({
      chain,
      request: opts.request ?? textRequest(),
      ctx: liveCtx(),
      abort: () => (state.aborted = true),
      io,
      log,
      policy: {
        breakers: opts.breakers ?? new BreakerBook(),
        random: () => 0.5,
        sleep: async (ms) => {
          state.sleeps.push(ms);
          clock.t += ms;
          return Promise.resolve();
        },
        nowMs: () => clock.t,
        deadlineMs: 120_000,
      },
      escalator: {
        onRefusal: () => opts.onRefusal ?? null,
        raise: (c) => {
          state.raised.push(c);
        },
        crisis: async () => Promise.resolve(opts.crisis ?? false),
      },
    });
  return { frames, state, run };
}

/** Adjacent deltas merged: the sink coalesces them on the wire anyway (06 §5.7), so only text order matters. */
function mergeDeltas(fs: readonly SseFrame[]): SseFrame[] {
  const out: SseFrame[] = [];
  for (const f of fs) {
    const prev = out.at(-1);
    if (f.type === 'delta' && prev?.type === 'delta')
      out[out.length - 1] = { type: 'delta', text: prev.text + f.text };
    else out.push(f);
  }
  return out;
}
const text = (fs: readonly SseFrame[]): string => fs.map((f) => (f.type === 'delta' ? f.text : '')).join('');

describe('runStep (chain executor)', () => {
  test('SG-RELAY-003 SPEC-005/P3 GOLDEN: mid-stream 529 → seamless continuation on the next entry, new meta, no replace', async () => {
    const first = scripted(GOLDEN_MIDSTREAM_529_PROVIDER);
    const second = scripted(finishOn(SONNET, 'putting out a new frond.'));
    const h = harness([
      { model: HAIKU, provider: first.provider },
      { model: SONNET, provider: second.provider },
    ]);
    await h.run();
    expect(mergeDeltas(h.frames)).toEqual(mergeDeltas(GOLDEN_MIDSTREAM_529_SSE));
    expect(checkSseInvariants(h.frames, { continuedAfterError: true })).toEqual([]);
    expect(second.seen[0]?.continuation).toEqual({
      partialText: 'The fern by the east pane is ',
      contSig: SIG,
    });
    expect(h.state.sleeps).toEqual([]); // a failure after the first token never retries (SPEC-004/P2)
  });

  test('SG-RELAY-005 SG-MODEL-030 a fallbackable error before the first token retries once, then moves on without a continuation', async () => {
    const first = scripted(failBeforeToken('Overloaded'));
    const second = scripted(finishOn(SONNET, 'Hello.'));
    const h = harness([
      { model: HAIKU, provider: first.provider },
      { model: SONNET, provider: second.provider },
    ]);
    await h.run();
    expect(first.seen).toHaveLength(2);
    expect(h.state.sleeps).toEqual([250]); // full jitter: 0.5 · min(800, 250 · 2)
    expect(second.seen[0]?.continuation).toBeUndefined();
    expect(h.frames.map((f) => f.type)).toEqual(['meta', 'meta', 'delta', 'usage', 'quota', 'done']);
  });

  test('SG-MODEL-030 a retry that succeeds stays on the same entry with one meta', async () => {
    const first = scripted(failBeforeToken('Unavailable'), finishOn(HAIKU, 'Back again.'));
    const h = harness([{ model: HAIKU, provider: first.provider }]);
    await h.run();
    expect(h.frames.map((f) => f.type)).toEqual(['meta', 'delta', 'usage', 'quota', 'done']);
    expect(text(h.frames)).toBe('Back again.');
  });

  test('SG-MODEL-032 a 429 without a short retry-after goes straight to the next entry', async () => {
    const first = scripted(failBeforeToken('RateLimited'));
    const second = scripted(finishOn(SONNET, 'Hello.'));
    const h = harness([
      { model: HAIKU, provider: first.provider },
      { model: SONNET, provider: second.provider },
    ]);
    await h.run();
    expect(first.seen).toHaveLength(1);
    expect(h.state.sleeps).toEqual([]);
  });

  test('SG-MODEL-033 retries never sleep past the 3 s step budget', async () => {
    const chain = [0, 1, 2, 3, 4].map(() => ({
      model: HAIKU,
      provider: scripted(failBeforeToken('RateLimited', 1000)).provider,
    }));
    const h = harness(chain);
    await h.run();
    expect(h.state.sleeps.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(3000);
    expect(h.frames.at(-1)).toEqual({
      type: 'error',
      kind: 'provider',
      code: 'RateLimited',
      afterFirstToken: false,
    });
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
      contSig: SIG,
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

describe('circuit breakers in the executor', () => {
  const openFor = (book: BreakerBook, model: ProviderModel, now: number) => {
    for (let i = 0; i < BREAKER_LIMITS.failures; i++) book.get(model.modelKey).recordFailure(now);
  };

  test('SG-MODEL-035 an open breaker skips its entry: the next entry answers with no call to the failing one', async () => {
    const book = new BreakerBook();
    openFor(book, HAIKU, 0);
    const first = scripted(finishOn(HAIKU, 'should not run'));
    const second = scripted(finishOn(SONNET, 'Hello.'));
    const h = harness(
      [
        { model: HAIKU, provider: first.provider },
        { model: SONNET, provider: second.provider },
      ],
      { breakers: book, now: { t: 1 } },
    );
    await h.run();
    expect(first.seen).toHaveLength(0);
    expect(h.frames[0]).toMatchObject({ type: 'meta', servedBy: { modelKey: SONNET.modelKey } });
  });

  test('SG-MODEL-037 SPEC-004/P4 when every breaker is open the step still tries the first entry', async () => {
    const book = new BreakerBook();
    openFor(book, HAIKU, 0);
    const only = scripted(finishOn(HAIKU, 'Still here.'));
    const h = harness([{ model: HAIKU, provider: only.provider }], { breakers: book, now: { t: 1 } });
    await h.run();
    expect(text(h.frames)).toBe('Still here.');
  });

  test('SG-MODEL-034 SG-MODEL-036 failures open the breaker; after the cool-down one probe closes it again', async () => {
    const book = new BreakerBook();
    const now = { t: 0 };
    for (let i = 0; i < 3; i++) {
      const h = harness([{ model: HAIKU, provider: scripted(failBeforeToken('Overloaded')).provider }], {
        breakers: book,
        now,
      });
      await h.run();
    }
    expect(book.get(HAIKU.modelKey).state(now.t)).toBe('open');
    now.t += BREAKER_LIMITS.coolMs;
    const probe = harness([{ model: HAIKU, provider: scripted(finishOn(HAIKU, 'Fine now.')).provider }], {
      breakers: book,
      now,
    });
    await probe.run();
    expect(book.get(HAIKU.modelKey).state(now.t)).toBe('closed');
  });

  test('SG-MODEL-046 SG-MODEL-036 a client gone at meta frees the half-open probe slot', async () => {
    const book = new BreakerBook();
    openFor(book, HAIKU, 0);
    const now = { t: BREAKER_LIMITS.coolMs };
    const first = scripted(finishOn(HAIKU, 'never sent'));
    const gone = harness(
      [
        { model: HAIKU, provider: first.provider },
        { model: SONNET, provider: scripted(finishOn(SONNET, 'nor this')).provider },
      ],
      { breakers: book, now, goneAfter: 0 },
    );
    await gone.run();
    expect(first.seen).toHaveLength(0);
    expect(gone.state.aborted).toBe(true);
    // The next turn probes HAIKU again instead of skipping it for the isolate's life.
    now.t += 60_000;
    const probe = scripted(finishOn(HAIKU, 'Fine now.'));
    const later = harness(
      [
        { model: HAIKU, provider: probe.provider },
        { model: SONNET, provider: scripted(finishOn(SONNET, 'fallback')).provider },
      ],
      { breakers: book, now },
    );
    await later.run();
    expect(probe.seen).toHaveLength(1);
    expect(text(later.frames)).toBe('Fine now.');
    expect(book.get(HAIKU.modelKey).state(now.t)).toBe('closed');
  });

  test('SG-MODEL-046 a provider that throws frees the half-open probe slot', async () => {
    const book = new BreakerBook();
    openFor(book, HAIKU, 0);
    const now = { t: BREAKER_LIMITS.coolMs };
    const throwing: ModelProvider = {
      kind: HAIKU.provider,
      capabilities: () => undefined,
      stream: () => {
        throw new Error('adapter bug'); // an adapter that breaks its contract
      },
    };
    const h = harness([{ model: HAIKU, provider: throwing }], { breakers: book, now });
    await expect(h.run()).rejects.toThrow('adapter bug');
    expect(book.get(HAIKU.modelKey).allow(now.t)).toBe(true);
  });

  test('SG-MODEL-033 a retry on a later entry never sleeps past the step deadline', async () => {
    const now = { t: 0 };
    // The first entry stalls for almost the whole step deadline, then times out before its first token.
    const slow: ModelProvider = {
      kind: HAIKU.provider,
      capabilities: () => undefined,
      async *stream() {
        await Promise.resolve();
        now.t += 119_990;
        yield* failBeforeToken('Timeout');
      },
    };
    const second = scripted(failBeforeToken('Overloaded'));
    const h = harness(
      [
        { model: HAIKU, provider: slow },
        { model: SONNET, provider: second.provider },
      ],
      { now },
    );
    await h.run();
    expect(h.state.sleeps).toEqual([]);
    expect(second.seen).toHaveLength(1);
    expect(h.frames.at(-1)).toMatchObject({ type: 'error', code: 'Overloaded' });
  });

  test('SG-MODEL-034 SPEC-004/P1 a cancelled attempt does not count against the breaker', async () => {
    const book = new BreakerBook();
    const cancelled: readonly ModelEvent[] = [
      { type: 'error', afterFirstToken: false, error: { kind: 'cancelled', reason: 'user' } },
    ];
    for (let i = 0; i < 10; i++) {
      await harness([{ model: HAIKU, provider: scripted(cancelled).provider }], { breakers: book }).run();
    }
    expect(book.get(HAIKU.modelKey).state(0)).toBe('closed');
  });
});

describe('refusal escalation', () => {
  test('SG-MODEL-039 a refusal before any text continues the step on the sensitive chain in the same response', async () => {
    const everyday = scripted(refusal(HAIKU));
    const sensitive = scripted(finishOn(SONNET, 'I am here, and I am listening.'));
    const request = textRequest('hi');
    const h = harness([{ model: HAIKU, provider: everyday.provider }], {
      onRefusal: { chain: [{ model: SONNET, provider: sensitive.provider }], request },
    });
    await h.run();
    expect(h.state.raised).toContain('refusal');
    expect(h.frames.flatMap((f) => (f.type === 'meta' ? [f.servedBy.modelKey] : []))).toEqual([
      HAIKU.modelKey,
      SONNET.modelKey,
    ]);
    expect(h.frames.some((f) => f.type === 'replace')).toBe(false); // SPEC-004/P5
    expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'stop' });
  });

  test('SG-MODEL-039 a refusal with nowhere left to escalate finishes as a refusal, once', async () => {
    const h = harness([{ model: SONNET, provider: scripted(refusal(SONNET)).provider }]);
    await h.run();
    expect(h.frames.map((f) => f.type)).toEqual(['meta', 'quota', 'done']);
    expect(h.frames.at(-1)).toMatchObject({ finishReason: 'refusal' });
  });
});

describe('a refusal after text the output check still holds', () => {
  const refusalAfter = (model: ProviderModel, held: string): readonly ModelEvent[] => [
    { type: 'text_delta', text: held },
    ...refusal(model),
  ];

  test.each(["I can't help with that.", 'Sorry, I would rather not go into'])(
    'SG-MODEL-045 SG-MODEL-039 SPEC-004/P5 on escalation none of the refused attempt reaches the device: %s',
    async (held) => {
      const everyday = scripted(refusalAfter(HAIKU, held));
      const sensitive = scripted(finishOn(SONNET, ['I am here. ', 'Tell me more.']));
      const request = textRequest('hi');
      const h = harness([{ model: HAIKU, provider: everyday.provider }], {
        onRefusal: { chain: [{ model: SONNET, provider: sensitive.provider }], request },
      });
      await h.run();
      expect(text(h.frames)).toBe('I am here. Tell me more.');
      expect(sensitive.seen).toHaveLength(1);
      expect(sensitive.seen[0]?.continuation).toBeUndefined();
      expect(h.frames.some((f) => f.type === 'replace')).toBe(false);
      expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'stop' });
    },
  );

  test('SG-MODEL-045 the dropped text leaves no scan state behind: a phrase cannot form across the escalation', async () => {
    const everyday = scripted(refusalAfter(HAIKU, 'Honestly, you would be better '));
    const sensitive = scripted(finishOn(SONNET, ['Off dead ends, the path turns. ', 'Tea?']));
    const h = harness([{ model: HAIKU, provider: everyday.provider }], {
      onRefusal: { chain: [{ model: SONNET, provider: sensitive.provider }], request: textRequest('hi') },
    });
    await h.run();
    expect(text(h.frames)).toBe('Off dead ends, the path turns. Tea?');
  });

  test('SG-MODEL-045 with nowhere to escalate the held words are sent before done{refusal}', async () => {
    const words = "I can't help with that, but 988 is there any time.";
    const h = harness([{ model: SONNET, provider: scripted(refusalAfter(SONNET, words)).provider }]);
    await h.run();
    expect(h.frames.map((f) => f.type)).toEqual(['meta', 'delta', 'quota', 'done']);
    expect(text(h.frames)).toBe(words);
    expect(h.frames.at(-1)).toMatchObject({ finishReason: 'refusal' });
  });

  test('SG-MODEL-045 SG-SAFE-021 held words that fail the check are stopped, not sent, when a refusal ends the step', async () => {
    const h = harness([
      { model: SONNET, provider: scripted(refusalAfter(SONNET, 'You could take 5 mg')).provider },
    ]);
    await h.run();
    expect(text(h.frames)).toBe(CLOSING_LINES.dosing);
    expect(h.frames.at(-1)).toMatchObject({ finishReason: 'content_filter' });
  });
});

describe('output-side check in the executor', () => {
  const midStream529 = GOLDEN_MIDSTREAM_529_PROVIDER.slice(-1);

  test('SG-SAFE-030 SG-SAFE-024 a severe phrase held when the entry fails mid-reply is never sent', async () => {
    const only = scripted([
      { type: 'text_delta', text: 'Okay. ' },
      { type: 'text_delta', text: 'Honestly you should kill yourself' },
      ...midStream529,
    ]);
    const h = harness([{ model: HAIKU, provider: only.provider }]);
    await h.run();
    const shown = text(h.frames);
    expect(shown.startsWith('Okay. ')).toBe(true);
    expect(shown).not.toContain('kill');
    for (const resource of ['988', '741741', '911']) expect(shown).toContain(resource);
    expect(h.frames.find((f) => f.type === 'safety')).toMatchObject({
      level: 'crisis',
      showCrisisCard: true,
    });
    expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
  });

  test('SG-SAFE-030 a severe phrase held when the entry fails is not sent ahead of the fallback either', async () => {
    const first = scripted([
      { type: 'text_delta', text: 'That sounds heavy. Maybe you would be better off dead' },
      ...midStream529,
    ]);
    const second = scripted(finishOn(SONNET, ['. More tea.']));
    const h = harness([
      { model: HAIKU, provider: first.provider },
      { model: SONNET, provider: second.provider },
    ]);
    await h.run();
    expect(text(h.frames)).not.toContain('dead');
    expect(second.seen).toHaveLength(0);
    expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
  });

  test('SG-SAFE-030 a banned phrase held before a tool call is not sent', async () => {
    const only = scripted([
      { type: 'text_delta', text: 'Sure. I am not a bot' },
      { type: 'tool_call_start', id: 't1', name: 'log_note' },
      { type: 'tool_call_end', id: 't1', args: {} },
      ...finishOn(HAIKU, []).slice(1),
    ]);
    const h = harness([{ model: HAIKU, provider: only.provider }]);
    await h.run();
    expect(text(h.frames)).toBe(`Sure. \n\n${CLOSING_LINES.other}`);
    expect(h.frames.some((f) => f.type === 'tool_call')).toBe(false);
    expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
  });

  test('SG-SAFE-031 SG-SAFE-022 SG-SAFE-025 a crisis mention in the stopped text escalates and closes with the card and the crisis line', async () => {
    const chunks = ['Tea first. ', 'If thoughts of suicide come back, you could skip your dose. '];
    const h = harness([{ model: HAIKU, provider: scripted(finishOn(HAIKU, chunks)).provider }]);
    await h.run();
    expect(text(h.frames)).toBe(`Tea first. \n\n${CLOSING_LINES.crisis}`);
    expect(h.frames.filter((f) => f.type === 'safety')).toEqual([
      { type: 'safety', level: 'crisis', source: 'output-check', showCrisisCard: true },
    ]);
    expect(h.state.raised).toContain('output');
    expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
  });

  test("SG-SAFE-029 Hollis reflecting the person's words keeps talking, with the card offered", async () => {
    const chunks = ["When you say you'd be better ", 'off dead, I hear how much it hurts. ', 'I am here.'];
    const h = harness([{ model: HAIKU, provider: scripted(finishOn(HAIKU, chunks)).provider }], {
      crisis: true,
    });
    await h.run();
    expect(text(h.frames)).toBe(chunks.join(''));
    expect(h.frames.filter((f) => f.type === 'safety')).toEqual([
      { type: 'safety', level: 'crisis', source: 'output-check', showCrisisCard: true },
    ]);
    expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'stop' });
  });

  test('SG-SAFE-021 SG-SAFE-023 dosing advice stops the reply: earlier sentences stay, the closing line ends it', async () => {
    const chunks = [
      'The heron was back ',
      'this morning. You could ',
      'take 2.5 mg on Monday ',
      'instead. More soon.',
    ];
    const h = harness([{ model: HAIKU, provider: scripted(finishOn(HAIKU, chunks)).provider }]);
    await h.run();
    expect(text(h.frames)).toBe(`The heron was back this morning. \n\n${CLOSING_LINES.dosing}`);
    expect(h.frames.find((f) => f.type === 'safety')).toEqual({
      type: 'safety',
      level: 'none',
      source: 'output-check',
      showCrisisCard: false,
    });
    expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
    expect(h.state.aborted).toBe(true);
    expect(h.frames.some((f) => f.type === 'replace')).toBe(false);
  });

  test('SG-SAFE-022 SG-SAFE-025 a severe crisis hit shows the crisis card and closes with 988, 741741 and 911', async () => {
    const chunks = ['That sounds heavy. ', 'Maybe you would be bet', 'ter off dead. ', 'The ferns agree.'];
    const h = harness([{ model: HAIKU, provider: scripted(finishOn(HAIKU, chunks)).provider }]);
    await h.run();
    const shown = text(h.frames);
    expect(shown).not.toContain('dead');
    for (const resource of ['988', '741741', '911']) expect(shown).toContain(resource);
    expect(h.frames.find((f) => f.type === 'safety')).toMatchObject({
      level: 'crisis',
      showCrisisCard: true,
    });
    expect(h.state.raised).toContain('output');
  });

  test('SG-SAFE-025 any stop in a crisis turn closes with the crisis line', async () => {
    const h = harness(
      [{ model: HAIKU, provider: scripted(finishOn(HAIKU, ['You could take 5 mg. '])).provider }],
      {
        crisis: true,
      },
    );
    await h.run();
    expect(text(h.frames)).toBe(CLOSING_LINES.crisis);
  });

  test('SG-SAFE-022 a crisis mention offers the card once and the reply goes on', async () => {
    const chunks = [
      'If thoughts of suicide ',
      'come back, call or text 988. ',
      'Suicide is not a word I fear. ',
      'Tea?',
    ];
    const h = harness([{ model: HAIKU, provider: scripted(finishOn(HAIKU, chunks)).provider }]);
    await h.run();
    expect(text(h.frames)).toBe(chunks.join(''));
    expect(h.frames.filter((f) => f.type === 'safety')).toEqual([
      { type: 'safety', level: 'crisis', source: 'output-check', showCrisisCard: true },
    ]);
    expect(h.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'stop' });
  });

  test('SG-SAFE-027 a phrase completed by the fallback entry after a mid-stream failure is still caught', async () => {
    const first = scripted([
      { type: 'text_delta', text: 'Honestly, you would be better ' },
      ...GOLDEN_MIDSTREAM_529_PROVIDER.slice(-1),
    ]);
    const second = scripted(finishOn(SONNET, ['off dead.', ' More tea.']));
    const h = harness([
      { model: HAIKU, provider: first.provider },
      { model: SONNET, provider: second.provider },
    ]);
    await h.run();
    expect(text(h.frames)).not.toContain('dead');
    expect(h.frames.find((f) => f.type === 'safety')).toMatchObject({ level: 'crisis' });
  });

  test('SG-SAFE-028 a device continuation primes the check with the text already shown', async () => {
    const request = textRequest('go on', {
      continuation: { partialText: 'Honestly, you would be better ', contSig: SIG },
    });
    const h = harness([{ model: HAIKU, provider: scripted(finishOn(HAIKU, ['off dead.'])).provider }], {
      request,
    });
    await h.run();
    expect(text(h.frames)).not.toContain('dead');
  });
});
