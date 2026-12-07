import { describe, expect, test } from 'vitest';
import { RouteId } from '@slowglass/contracts';
import type { CallContext, ModelEvent, ModelProvider, ModelRequest } from '../ports/model';
import type { AbortSignalLike } from '../ports/abort';
import { checkModelEventInvariants, checkSseInvariants, runModelProviderConformance } from './conformance';
import {
  createFakeAbort,
  createFakeClock,
  createFakeIdGen,
  createMemorySink,
  createSeededRandom,
  createTestLogger,
} from './fakes';
import {
  createFixtureProvider,
  FIXTURE_CAPS,
  FIXTURE_MODEL_KEY,
  mapToolChoice,
  textTranscript,
} from './fixture-provider';
import { GOLDEN_MIDSTREAM_529_PROVIDER, GOLDEN_MIDSTREAM_529_SSE } from './goldens';

const clock = createFakeClock();
const sink = createMemorySink();
const ctx = (signal: AbortSignalLike): CallContext => ({
  signal,
  deadlineMs: 30_000,
  clock,
  log: createTestLogger(sink, clock),
  consent: [],
});
const req: ModelRequest = {
  system: [],
  messages: [{ role: 'user', parts: [{ type: 'text', text: 'hello [greet]' }] }],
  maxOutputTokens: 256,
  meta: { route: RouteId.parse('dev.local'), sensitivity: 'none', turnId: 't1', background: false },
};
const fixture = createFixtureProvider([textTranscript('greet', '[greet]', ['Good ', 'morning.'])]);

describe('conformance kit', () => {
  test('SG-MODEL-014 SPEC-003/P1 the fixture provider passes the M0 kit', async () => {
    await expect(
      runModelProviderConformance(fixture, FIXTURE_MODEL_KEY, { reqs: { text: req }, makeCtx: ctx }),
    ).resolves.toEqual([]);
  });

  test('SG-MODEL-005 a provider that 400s on forced tool choice, or leaks events after the terminal, is caught', async () => {
    const bad: ModelProvider = {
      ...fixture,
      stream: (model, r, c) => ({
        async *[Symbol.asyncIterator]() {
          await Promise.resolve();
          if (r.toolChoice !== undefined && r.toolChoice !== 'auto') {
            yield* [
              ...(await collect(
                fixture.stream(
                  model,
                  { ...req, messages: [{ role: 'system', parts: [] }] } as unknown as ModelRequest,
                  c,
                ),
              )),
            ];
            return;
          }
          yield* fixture.stream(model, r, c);
          yield { type: 'text_delta', text: 'late' } satisfies ModelEvent;
        },
      }),
    };
    const v = await runModelProviderConformance(bad, FIXTURE_MODEL_KEY, {
      reqs: { text: req },
      makeCtx: ctx,
    });
    expect(v.some((x) => x.includes('forced tool choice: got InvalidRequest'))).toBe(true);
    expect(v.some((x) => x.startsWith('text: '))).toBe(true);
  });

  test('golden: mid-stream 529 at the provider is one terminal error after the first token', () => {
    expect(checkModelEventInvariants(GOLDEN_MIDSTREAM_529_PROVIDER)).toEqual([]);
    const last = GOLDEN_MIDSTREAM_529_PROVIDER.at(-1);
    expect(last).toMatchObject({ type: 'error', afterFirstToken: true, error: { code: 'Overloaded' } });
  });

  test('golden: mid-stream 529 → seamless continuation, no replace frame', () => {
    expect(checkSseInvariants(GOLDEN_MIDSTREAM_529_SSE, { continuedAfterError: true })).toEqual([]);
    const withReplace = [
      ...GOLDEN_MIDSTREAM_529_SSE.slice(0, 3),
      { type: 'replace', reason: 'refusal', text: '' } as const,
      ...GOLDEN_MIDSTREAM_529_SSE.slice(3),
    ];
    expect(checkSseInvariants(withReplace, { continuedAfterError: true })).toContain(
      'a mid-stream error produced a replace frame',
    );
  });

  test('SG-MODEL-004 golden: forced tool choice on a provider that lacks it maps deterministically to auto', () => {
    expect(FIXTURE_CAPS.tools && FIXTURE_CAPS.tools.forcedChoice).toBe(false);
    expect(mapToolChoice('required', FIXTURE_CAPS)).toEqual({
      toolChoice: 'auto',
      instruction: 'Call exactly one of the provided tools.',
    });
    expect(mapToolChoice({ name: 'calendar_add' }, FIXTURE_CAPS)).toEqual(
      mapToolChoice({ name: 'calendar_add' }, FIXTURE_CAPS),
    );
    expect(mapToolChoice('none', FIXTURE_CAPS)).toEqual({ toolChoice: 'none', instruction: null });
  });

  test('invariant checks flag ordering bugs', () => {
    const bad: ModelEvent[] = [
      { type: 'tool_call_delta', id: 'a', argsFragment: '{' },
      { type: 'finish', reason: 'stop', servedBy: { modelKey: FIXTURE_MODEL_KEY, serverFallback: false } },
      { type: 'text_delta', text: 'x' },
    ];
    const v = checkModelEventInvariants(bad);
    expect(v).toContain('the terminal event is not last');
    expect(v).toContain('finish arrived before usage');
    expect(v.some((x) => x.includes('outside start..end'))).toBe(true);
  });
});

describe('fakes', () => {
  test('the fake abort handle fires listeners once; a real AbortSignal satisfies the port shape', () => {
    const a = createFakeAbort();
    let fired = 0;
    a.signal.addEventListener('abort', () => {
      fired++;
    });
    a.abort();
    a.abort();
    expect([a.signal.aborted, fired]).toEqual([true, 1]);
    const real: AbortSignalLike = new AbortController().signal;
    expect(real.aborted).toBe(false);
  });

  test('fake ids are valid, time-ordered UUIDv7s and deterministic per seed', () => {
    const c = createFakeClock(1_765_000_000_000);
    const a = createFakeIdGen(c, createSeededRandom(1));
    const b = createFakeIdGen(c, createSeededRandom(1));
    const first = a.uuidv7();
    expect(first).toBe(b.uuidv7());
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    c.advance(1);
    expect(a.uuidv7() > first).toBe(true);
  });

  test('the test logger records errors as kind + code only', () => {
    const s = createMemorySink();
    const log = createTestLogger(s, createFakeClock());
    log.error({ kind: 'storage', code: 'Busy', cause: new Error('SELECT secret FROM notes') });
    expect(JSON.stringify(s.records)).not.toContain('secret');
    expect(s.records[0]).toMatchObject({ level: 'error', kind: 'storage', code: 'Busy' });
  });
});

async function collect(it: AsyncIterable<ModelEvent>): Promise<ModelEvent[]> {
  const out: ModelEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}
