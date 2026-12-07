/**
 * Metering and settlement helpers (SPEC-006 SG-LIMIT-006, SG-LIMIT-007, SG-LIMIT-010, SG-LIMIT-033): what a
 * step costs its pool in every way a stream can end, and the soft-landing answer.
 */
import { describe, expect, test } from 'vitest';
import {
  EpochMs,
  MODEL_KEYS,
  ProviderId,
  ProviderKind,
  RelayTurnRequest,
  SseFrame,
  UsdMicros,
} from '@slowglass/contracts';
import { parseJsonAt, type AppError, type ModelEvent, type ModelProvider } from '@slowglass/core';
import { createFakeClock, createMemorySink, createTestLogger } from '@slowglass/core/testing';
import { RELAY_LIMITS } from '../../config/limits';
import { RELAY_MODELS } from '../../config/models';
import { createFixtureProvider } from '../adapters/llm/fixture/index';
import { liveCtx, textRequest } from '../testing/ctx';
import { turnBody } from '../testing/requests';
import {
  chargedMicros,
  gateRefusal,
  l2CostMicros,
  metered,
  settleServedStep,
  stepCostMicros,
  UsageMeter,
  withWindDown,
  type ServedStep,
} from './settle';

const FLOOR = RELAY_LIMITS.minStepMicros;
const servedBy = { modelKey: MODEL_KEYS.fixture, serverFallback: false };
const usage = (costMicros: number): ModelEvent => ({
  type: 'usage',
  input: 100,
  output: 20,
  cacheRead: 0,
  cacheWrite: 0,
  costMicros: UsdMicros.parse(costMicros),
});
const text = (t: string): ModelEvent => ({ type: 'text_delta', text: t });
const finish: ModelEvent = { type: 'finish', reason: 'stop', servedBy };
const failed: ModelEvent = {
  type: 'error',
  error: {
    kind: 'provider',
    code: 'Overloaded',
    providerId: ProviderId.parse('fixture'),
    modelKey: MODEL_KEYS.fixture,
    afterFirstToken: false,
  },
  afterFirstToken: false,
};

/** A meter that saw one model call per list of events, in order (the links of a fallback chain). */
function after(...calls: (readonly ModelEvent[])[]): UsageMeter {
  const m = new UsageMeter();
  for (const events of calls) {
    m.call();
    for (const ev of events) m.observe(ev);
  }
  return m;
}

const PRICED = {
  price: {
    inPerMTok: 1,
    outPerMTok: 5,
    cacheReadPerMTok: 0.1,
    cacheWrite5mPerMTok: 1.25,
    cacheWrite1hPerMTok: 2,
  },
  tokenizer: { exact: false, charsPerToken: 4 },
};
const cost = (m: UsageMeter, caps?: typeof PRICED): number => stepCostMicros(m, { caps, inputChars: 4_000 });

describe('stepCostMicros', () => {
  test('SG-LIMIT-033 a step that called no model, or whose model failed before any text, costs nothing', () => {
    expect(cost(new UsageMeter())).toBe(0);
    expect(cost(after([failed]))).toBe(0);
    // Every link of a fallback chain failed by itself.
    expect(cost(after([failed], [failed]), PRICED)).toBe(0);
  });

  test('SG-LIMIT-010 SG-LIMIT-033 a reported usage is the cost, and never less than the floor', () => {
    expect(cost(after([text('hello'), usage(700), finish]))).toBe(700);
    expect(cost(after([text('hello'), usage(0), finish]))).toBe(FLOOR);
    // A fallback chain: both calls' reports add up.
    expect(cost(after([usage(40), failed], [text('a'), usage(700), finish]))).toBe(740);
    expect(cost(after([failed], [text('a'), usage(700), finish]))).toBe(700);
    expect(chargedMicros(0.2)).toBe(FLOOR);
    expect(chargedMicros(FLOOR + 0.2)).toBe(FLOOR + 1);
  });

  test('SG-LIMIT-033 a stream cut after text, with no usage report, is charged for its input and the text so far', () => {
    const cut = after([text('x'.repeat(400))]);
    expect(cut.abandoned).toBe(true);
    // 4,000 input chars at $1/MTok = 1,000; 400 output chars at $5/MTok = 500.
    expect(cost(cut, PRICED)).toBe(1_500);
    // An unpriced (local or fixture) model still pays the floor.
    expect(cost(cut)).toBe(FLOOR);
  });

  test('SG-LIMIT-033 a call abandoned before any text (the client left) is not free', () => {
    const left = after([]);
    expect(left.abandoned).toBe(true);
    expect(cost(left, PRICED)).toBe(1_000);
    expect(cost(left)).toBe(FLOOR);
  });
});

describe('stepCostMicros: a fallback chain that continued after the first token', () => {
  const dropped: ModelEvent = { ...failed, afterFirstToken: true };
  /** $3 in, $15 out per million tokens. */
  const LINK_A = { ...PRICED, price: { ...PRICED.price, inPerMTok: 3, outPerMTok: 15 } };

  test('SG-LIMIT-033 SPEC-006/P2 a link that streamed text and failed without a usage report is still charged when the next link reports', () => {
    const m = new UsageMeter();
    const a = m.call(LINK_A);
    a.observe(text('x'.repeat(4_000)));
    a.observe(dropped);
    const b = m.call(PRICED);
    for (const ev of [text('and so on'), usage(120), finish]) b.observe(ev);
    // Link A: 20,000 input chars at $3/MTok = 15,000; 4,000 output chars at $15/MTok = 15,000. Link B: 120.
    expect(stepCostMicros(m, { caps: undefined, inputChars: 20_000 })).toBe(30_120);
    // The same link A on its own costs the same 30,000: continuing on another link is never a discount.
    const alone = new UsageMeter();
    const only = alone.call(LINK_A);
    only.observe(text('x'.repeat(4_000)));
    only.observe(dropped);
    expect(stepCostMicros(alone, { caps: undefined, inputChars: 20_000 })).toBe(30_000);
  });

  test('SG-LIMIT-033 each call is priced by the model that served it; the floor applies once per step', () => {
    // Link A is unpriced (local), link B reports: only the report counts, at least the floor.
    expect(cost(after([text('abc'), dropped], [usage(0), finish]))).toBe(FLOOR);
    // A link that failed by itself before any text stays free even when a later link is cut short.
    const m = new UsageMeter();
    m.call(LINK_A).observe(failed);
    m.call(PRICED).observe(text('x'.repeat(400)));
    expect(stepCostMicros(m, { caps: undefined, inputChars: 4_000 })).toBe(1_500);
  });

  test('SG-LIMIT-033 the metered chain meters each link by itself, with its own model capabilities', async () => {
    const kind = ProviderKind.parse('fixture');
    const model = RELAY_MODELS.find((x) => x.provider === kind);
    if (model === undefined) throw new Error('no fixture model');
    const fixture = createFixtureProvider();
    const scripted = (caps: typeof PRICED, events: readonly ModelEvent[]): ModelProvider => ({
      kind,
      capabilities: (key) => {
        const base = fixture.capabilities(key);
        return base === undefined ? undefined : { ...base, ...caps };
      },
      stream: async function* () {
        yield* events;
      },
    });
    const meter = new UsageMeter();
    const chain = metered(
      [
        { model, provider: scripted(LINK_A, [text('x'.repeat(4_000)), dropped]) },
        { model, provider: scripted(PRICED, [text('y'), usage(120), finish]) },
      ],
      meter,
    );
    for (const link of chain) {
      const events = link.provider.stream(model.modelKey, textRequest(), liveCtx());
      for await (const ev of events) expect(ev).toBeDefined();
    }
    expect(meter.calls).toHaveLength(2);
    expect(stepCostMicros(meter, { caps: undefined, inputChars: 20_000 })).toBe(30_120);
  });
});

describe('l2CostMicros: the classifier call is metered like any model call', () => {
  const cancelled: ModelEvent = {
    type: 'error',
    error: { kind: 'cancelled', reason: 'timeout' },
    afterFirstToken: false,
  };

  test('SG-LIMIT-042 a reported classifier call costs its report; no floor is added', () => {
    expect(l2CostMicros(new UsageMeter())).toBe(0);
    expect(l2CostMicros(after([text('{"level":"none"}'), usage(30), finish]))).toBe(30);
    expect(l2CostMicros(after([text('{"level":"none"}'), usage(0), finish]))).toBe(0);
  });

  test('SG-LIMIT-042 a classifier call cut off by the timeout, with no usage report, is charged its input', () => {
    const m = new UsageMeter();
    // 2,000 chars of prompt and message at $1/MTok and 4 chars per token = 500.
    m.call(PRICED, 2_000);
    expect(m.costMicros).toBe(0);
    expect(l2CostMicros(m)).toBe(500);
    // The abort that follows the timeout does not make the call free.
    m.observe(cancelled);
    expect(l2CostMicros(m)).toBe(500);
    // An unpriced (local or fixture) classifier costs nothing.
    const local = new UsageMeter();
    local.call(undefined, 2_000);
    expect(l2CostMicros(local)).toBe(0);
  });

  test('SG-LIMIT-042 a link that failed before any text is free; one that dropped after text is estimated; the link that answered reports', () => {
    const m = new UsageMeter();
    m.call(PRICED, 2_000).observe(failed);
    const dropped = m.call(PRICED, 2_000);
    dropped.observe(text('x'.repeat(40)));
    dropped.observe({ ...failed, afterFirstToken: true });
    const answered = m.call(PRICED, 2_000);
    for (const ev of [text('{"level":"none"}'), usage(30), finish]) answered.observe(ev);
    // 0 + (500 input + 10 tokens × $5/MTok) + 30.
    expect(l2CostMicros(m)).toBe(580);
  });

  test('SG-LIMIT-042 the metered chain records what each call was sent: system and message text', async () => {
    const fixture = createFixtureProvider();
    const meter = new UsageMeter();
    const [link] = metered([{ provider: fixture }], meter);
    if (link === undefined) throw new Error('no link');
    const req = textRequest('hello');
    const seen: ModelEvent[] = [];
    for await (const ev of link.provider.stream(MODEL_KEYS.fixture, req, liveCtx())) seen.push(ev);
    expect(seen.at(-1)).toMatchObject({ type: 'finish' });
    const system = req.system.reduce((n, s) => n + s.text.length, 0);
    expect(meter.calls[0]?.inputChars).toBe(system + 'hello'.length);
  });
});

describe('metered', () => {
  test('SG-LIMIT-010 the metered chain passes every event through unchanged and counts it', async () => {
    const kind = ProviderKind.parse('fixture');
    const model = RELAY_MODELS.find((m) => m.provider === kind);
    if (model === undefined) throw new Error('no fixture model');
    const plain: ModelProvider = createFixtureProvider();
    const meter = new UsageMeter();
    const [link] = metered([{ provider: plain, model }], meter);
    if (link === undefined) throw new Error('no link');
    expect(link.model).toBe(model);
    const seen: ModelEvent[] = [];
    for await (const ev of link.provider.stream(model.modelKey, textRequest(), liveCtx())) seen.push(ev);
    const direct: ModelEvent[] = [];
    for await (const ev of plain.stream(model.modelKey, textRequest(), liveCtx())) direct.push(ev);
    expect(seen).toEqual(direct);
    expect(meter).toMatchObject({ called: true, reported: true, abandoned: false });
    expect(meter.emittedChars).toBeGreaterThan(0);
  });
});

describe('settleServedStep', () => {
  const step: ServedStep = {
    iid: 'a'.repeat(64),
    tier: 'probation',
    turnId: 't1',
    step: 1,
    micros: 70,
    l2Micros: 3,
    crisis: false,
    l2Crisis: false,
    nowMs: 5,
  };

  test('SG-LIMIT-010 one InstallDO call, named by the install id, with the step and its cost', async () => {
    const clock = createFakeClock();
    const sink = createMemorySink();
    const calls: unknown[] = [];
    await settleServedStep(
      {
        log: createTestLogger(sink, clock),
        settle: (name, req) => {
          calls.push([name, req]);
          return Promise.resolve({ applied: true, rowsWritten: 1 });
        },
      },
      step,
    );
    const { iid, ...req } = step;
    expect(calls).toEqual([[iid, req]]);
    expect(sink.records).toEqual([]);
  });

  test('SG-LIMIT-010 SG-LIMIT-022 an unreachable InstallDO never fails the reply: logged as kind and code only', async () => {
    const clock = createFakeClock();
    const sink = createMemorySink();
    const deps = {
      log: createTestLogger(sink, clock),
      settle: () => Promise.reject(new Error('do unavailable: secret detail')),
    };
    await expect(settleServedStep(deps, step)).resolves.toBeUndefined();
    expect(sink.records).toEqual([expect.objectContaining({ level: 'error', kind: 'network' })]);
    expect(JSON.stringify(sink.records)).not.toContain('secret');
  });
});

describe('the soft landing and the wind-down note', () => {
  const frameOf = async (res: Response): Promise<SseFrame> => {
    const body = await res.text();
    expect(body.startsWith('data: ')).toBe(true);
    expect(body.split('\n\n').filter((b) => b !== '')).toHaveLength(1);
    const r = parseJsonAt(SseFrame, body.slice(6).trim(), 'worker-request');
    if (!r.ok) throw new Error('bad frame');
    return r.value;
  };

  test('SG-LIMIT-007 the soft landing is HTTP 200 with one typed, content-free frame and the time until the pool is back', async () => {
    const e: AppError = { kind: 'domain', code: 'AllowanceDeferred', retryAt: EpochMs.parse(9_000) };
    const res = gateRefusal(e, 4_000);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(await frameOf(res)).toEqual({
      type: 'error',
      kind: 'domain',
      code: 'AllowanceDeferred',
      afterFirstToken: false,
      retryAfterMs: 5_000,
    });
    // A retry time already past is 0, never negative.
    const late = gateRefusal({ kind: 'domain', code: 'AllowanceDeferred', retryAt: EpochMs.parse(1) }, 4_000);
    expect(await frameOf(late)).toMatchObject({ retryAfterMs: 0 });
  });

  test('SG-LIMIT-017 every other gate refusal stays a plain {kind, code} answer with no stream', async () => {
    const res = gateRefusal({ kind: 'network', code: 'TokenExpired', status: 401 }, 0);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ kind: 'network', code: 'TokenExpired' });
    // Another domain code is not mistaken for the soft landing.
    expect(gateRefusal({ kind: 'domain', code: 'FeatureLocked' }, 0).status).toBe(409);
  });

  test('SG-LIMIT-006 the wind-down note is added once, only when the session is past its allowance', () => {
    const req = RelayTurnRequest.parse(turnBody());
    expect(withWindDown(req, false)).toBe(req);
    const noted = withWindDown(req, true);
    expect(noted.operatorNotes).toEqual([{ kind: 'session_wind_down' }]);
    expect(withWindDown(noted, true)).toBe(noted);
    const local = { kind: 'local_time', isoLocal: '2026-12-07T21:40:00' } as const;
    const both = withWindDown({ ...req, operatorNotes: [local] }, true);
    expect(both.operatorNotes).toEqual([local, { kind: 'session_wind_down' }]);
  });
});
