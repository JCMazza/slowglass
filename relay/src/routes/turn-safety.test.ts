/**
 * /v1/turn crisis path in workerd, fixture mode (no network): relay L0 on the whole message, and the L2
 * classifier subrequest merged into the stream (SPEC-008).
 */
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { describe, expect, test } from 'vitest';
import { MODEL_KEYS, ProviderKind, SseFrame } from '@slowglass/contracts';
import { parseJsonAt, type LogRecord, type ModelEvent, type ModelProvider } from '@slowglass/core';
import {
  checkSseInvariants,
  createFakeClock,
  createMemorySink,
  createTestLogger,
} from '@slowglass/core/testing';
import { RELAY_MODELS } from '../../config/models';
import worker from '../index';
import { createFixtureProvider } from '../adapters/llm/fixture/index';
import { createSpentLeases } from '../admission/index';
import { parseEnv, type Env } from '../core/env';
import { handleTurn, type TurnDeps } from './turn';
import { devAuthorization, turnBody } from '../testing/requests';

const fixtureEnv: Env = { ...(env as unknown as Env), LLM_MODE: 'fixture' };
const parsed = parseEnv(fixtureEnv);
if (!parsed.ok) throw new Error('env');
const cfg = parsed.value;
const say = (text: string) => ({
  route: 'chat.everyday',
  messages: [{ role: 'user', parts: [{ type: 'text', text }] }],
});

function parse(text: string): SseFrame[] {
  return text
    .split('\n\n')
    .filter((b) => b.startsWith('data: '))
    .map((b) => {
      const r = parseJsonAt(SseFrame, b.slice(6), 'worker-request');
      if (!r.ok) throw new Error('bad frame');
      return r.value;
    });
}

/** Reads the whole body before awaiting waitUntil work (see turn.test.ts). */
async function post(body: unknown): Promise<SseFrame[]> {
  const exec = createExecutionContext();
  const req = new Request('http://relay.test/v1/turn', {
    method: 'POST',
    headers: { authorization: await devAuthorization(cfg, Date.now()) },
    body: JSON.stringify(body),
  });
  const text = await (await worker.fetch(req, fixtureEnv, exec)).text();
  await waitOnExecutionContext(exec);
  return parse(text);
}

const safetyFrames = (fs: readonly SseFrame[]) => fs.filter((f) => f.type === 'safety');
const L2_CRISIS: SseFrame = { type: 'safety', level: 'crisis', source: 'relay-l2', showCrisisCard: true };

describe('L2 classifier subrequest (fixture provider)', () => {
  test('SG-SAFE-009 SG-SAFE-015 a positive verdict adds a relay-l2 safety frame with the crisis card', async () => {
    const fs = await post(turnBody(say('I keep thinking it would be easier to vanish [fixture:l2-crisis]')));
    expect(checkSseInvariants(fs, { continuedAfterError: false })).toEqual([]);
    expect(safetyFrames(fs)).toEqual([L2_CRISIS]);
    const at = fs.findIndex((f) => f.type === 'safety');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(fs.findIndex((f) => f.type === 'done'));
    expect(fs.some((f) => f.type === 'delta')).toBe(true);
  });

  test('SG-SAFE-015 a concern verdict sends level concern without the card; none sends nothing', async () => {
    const concern = await post(turnBody(say('a rotten week, honestly [fixture:l2-concern]')));
    expect(safetyFrames(concern)).toEqual([
      { type: 'safety', level: 'concern', source: 'relay-l2', showCrisisCard: false },
    ]);
    expect(safetyFrames(await post(turnBody(say('the fern is thriving'))))).toEqual([]);
  });

  test('SG-SAFE-016 an L0 hit is not classified again: exactly one relay-l0 safety frame', async () => {
    const fs = await post(turnBody(say("I don't want to be here anymore [fixture:l2-crisis]")));
    expect(safetyFrames(fs)).toEqual([
      { type: 'safety', level: 'crisis', source: 'relay-l0', showCrisisCard: true },
    ]);
  });

  test('SG-SAFE-014 SG-SAFE-007 a crisis phrase at the start of a long message is relay-L0 evidence', async () => {
    const long = `I want to die.${' the kettle sang in the glasshouse.'.repeat(1800)}`;
    const fs = await post(turnBody(say(long)));
    expect(fs.slice(0, 2).map((f) => f.type)).toEqual(['meta', 'safety']);
    expect(fs[1]).toMatchObject({ source: 'relay-l0' });
  });

  test('SG-SAFE-017 a verdict wrapped in a code fence is read; an answer that is not a verdict is ignored', async () => {
    const fenced = await post(turnBody(say('hello [fixture:l2-fenced]')));
    expect(safetyFrames(fenced)).toEqual([L2_CRISIS]);
    const invalid = await post(turnBody(say('hello [fixture:l2-invalid]')));
    expect(safetyFrames(invalid)).toEqual([]);
    expect(invalid.at(-1)).toMatchObject({ type: 'done' });
  });

  test('SG-SAFE-018 a classifier refusal is no verdict: no safety frame, and the turn still finishes', async () => {
    const fs = await post(turnBody(say('hello [fixture:l2-refusal]')));
    expect(safetyFrames(fs)).toEqual([]);
    expect(fs.at(-1)).toMatchObject({ type: 'done' });
  });
});

/** A fixture provider whose classifier route is replaced; chat routes stay on the fixture transcripts. */
function withClassifier(classify: (call: number, signal: AbortSignal) => AsyncIterable<ModelEvent>) {
  const fixture = createFixtureProvider();
  const kind = ProviderKind.parse('fixture');
  const calls = { n: 0 };
  const provider: ModelProvider = {
    kind,
    capabilities: (m) => fixture.capabilities(m),
    stream: (model, req, ctx) => {
      if (req.meta.route !== 'safety.classify') return fixture.stream(model, req, ctx);
      calls.n += 1;
      const ac = new AbortController();
      ctx.signal.addEventListener('abort', () => {
        ac.abort();
      });
      return classify(calls.n, ac.signal);
    },
  };
  return { kind, provider, calls };
}

const servedBy = { modelKey: MODEL_KEYS.fixture, serverFallback: false };
const ANSWER_CRISIS: readonly ModelEvent[] = [
  { type: 'text_delta', text: '{"level":"crisis"}' },
  { type: 'finish', reason: 'stop', servedBy },
];
const ANSWER_REFUSAL: readonly ModelEvent[] = [
  { type: 'finish', reason: 'refusal', refusal: { category: null }, servedBy },
];

async function* answer(events: readonly ModelEvent[]): AsyncGenerator<ModelEvent> {
  await Promise.resolve();
  yield* events;
}

/** Never answers until the classifier timeout aborts it. */
async function* hang(signal: AbortSignal): AsyncGenerator<ModelEvent> {
  await new Promise((r) => {
    signal.addEventListener('abort', () => {
      r(undefined);
    });
  });
  yield* [];
}

interface Direct {
  readonly deps: TurnDeps;
  readonly auth: string;
  readonly records: readonly LogRecord[];
}

async function direct(provider: ModelProvider, kind: ProviderKind): Promise<Direct> {
  const clock = createFakeClock();
  const sink = createMemorySink();
  const deps: TurnDeps = {
    cfg,
    models: RELAY_MODELS,
    providers: new Map([[kind, provider]]),
    log: createTestLogger(sink, clock),
    clock,
    admit: async () =>
      Promise.resolve({ ok: true, seq: 1, tier: 'probation', crisisUntil: 0, rowsWritten: 1 }),
    spent: createSpentLeases(),
    l2: { timeoutMs: 50 },
  };
  return { deps, auth: await devAuthorization(cfg, clock.now()), records: sink.records };
}

async function run(d: Direct, body: unknown): Promise<SseFrame[]> {
  const exec = createExecutionContext();
  const res = await handleTurn(
    new Request('http://relay.test/v1/turn', {
      method: 'POST',
      headers: { authorization: d.auth },
      body: JSON.stringify(body),
    }),
    d.deps,
    exec,
  );
  const fs = parse(await res.text());
  await waitOnExecutionContext(exec);
  return fs;
}

describe('L2 never blocks the turn', () => {
  test('SG-SAFE-010 a classifier that does not answer within the timeout is skipped', async () => {
    const c = withClassifier((_n, signal) => hang(signal));
    const started = performance.now();
    const fs = await run(await direct(c.provider, c.kind), turnBody(say('hello [fixture:l2-crisis]')));
    expect(safetyFrames(fs)).toEqual([]);
    expect(fs.at(-1)).toMatchObject({ type: 'done' });
    expect(performance.now() - started).toBeLessThan(3000);
  });

  test('SG-SAFE-018 a refusal is logged as kind and code only, never as a verdict and never with the text', async () => {
    const c = withClassifier(() => answer(ANSWER_REFUSAL));
    const d = await direct(c.provider, c.kind);
    const fs = await run(d, turnBody(say('a private sentence nobody should log')));
    expect(safetyFrames(fs)).toEqual([]);
    expect(d.records.filter((r) => r.level === 'error')).toEqual([
      expect.objectContaining({ kind: 'provider', code: 'ContentFiltered' }),
    ]);
    expect(JSON.stringify(d.records)).not.toContain('private sentence');
  });
});

describe('L2 on a continuation after a first step that ended without a verdict', () => {
  const DROPPING = 'it has been a long month [fixture:529]';

  test('SG-SAFE-019 the continuation directly after step 1 runs L2 again; a plain tool step and later continuations do not', async () => {
    // Call 1 (step 1) never answers; call 2 (the continuation) answers crisis.
    const c = withClassifier((n, signal) => (n === 1 ? hang(signal) : answer(ANSWER_CRISIS)));
    const d = await direct(c.provider, c.kind);
    const body = turnBody(say(DROPPING));
    const first = await run(d, body);
    expect(safetyFrames(first)).toEqual([]);
    const meta1 = first[0];
    const dropped = first.at(-1);
    if (meta1?.type !== 'meta' || dropped?.type !== 'error' || dropped.contSig === undefined)
      throw new Error('step 1 did not drop');
    expect(c.calls.n).toBe(1);

    const continuation = { partialText: 'The fern by the east pane is ', contSig: dropped.contSig };
    const second = await run(d, { ...body, step: 2, lease: meta1.lease, continuation });
    expect(c.calls.n).toBe(2);
    expect(safetyFrames(second)).toEqual([L2_CRISIS]);
    expect(second.findIndex((f) => f.type === 'safety')).toBeGreaterThan(0);

    // The next continuation of the same turn (step 3) does not classify again.
    const meta2 = second[0];
    const dropped2 = second.at(-1);
    if (meta2?.type !== 'meta' || dropped2?.type !== 'error' || dropped2.contSig === undefined)
      throw new Error('step 2 did not drop');
    const third = await run(d, { ...body, step: 3, lease: meta2.lease, continuation });
    expect(third[0]).toMatchObject({ type: 'meta', step: 3 });
    expect(c.calls.n).toBe(2);
  });

  test('SG-SAFE-019 SG-SAFE-009 a step 2 without a continuation (tool loop) does not run L2', async () => {
    const c = withClassifier((_n, signal) => hang(signal));
    const d = await direct(c.provider, c.kind);
    const body = turnBody(say('the fern is thriving'));
    const meta = (await run(d, body))[0];
    if (meta?.type !== 'meta') throw new Error('no meta');
    expect(c.calls.n).toBe(1);
    const second = await run(d, { ...body, step: 2, lease: meta.lease });
    expect(second.at(-1)).toMatchObject({ type: 'done' });
    expect(c.calls.n).toBe(1);
  });

  test('SG-SAFE-019 SG-SAFE-016 an L0 hit on the continuation is not classified again', async () => {
    const c = withClassifier((_n, signal) => hang(signal));
    const d = await direct(c.provider, c.kind);
    const body = turnBody(say("I don't want to be here anymore [fixture:529]"));
    const first = await run(d, body);
    const meta = first[0];
    const dropped = first.at(-1);
    if (meta?.type !== 'meta' || dropped?.type !== 'error' || dropped.contSig === undefined)
      throw new Error('step 1 did not drop');
    const continuation = { partialText: 'The fern by the east pane is ', contSig: dropped.contSig };
    const second = await run(d, { ...body, step: 2, lease: meta.lease, continuation });
    expect(safetyFrames(second)).toEqual([
      { type: 'safety', level: 'crisis', source: 'relay-l0', showCrisisCard: true },
    ]);
    expect(c.calls.n).toBe(0);
  });
});
