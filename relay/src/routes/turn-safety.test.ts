/**
 * /v1/turn crisis path in workerd, fixture mode (no network): relay L0 on the whole message, and the L2
 * classifier subrequest merged into the stream (SPEC-008).
 */
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { describe, expect, test } from 'vitest';
import { ProviderKind, SseFrame } from '@slowglass/contracts';
import { parseJsonAt, type ModelProvider } from '@slowglass/core';
import {
  checkSseInvariants,
  createFakeClock,
  createMemorySink,
  createTestLogger,
} from '@slowglass/core/testing';
import { RELAY_MODELS } from '../../config/models';
import worker from '../index';
import { createFixtureProvider } from '../adapters/llm/fixture/index';
import { parseEnv, type Env } from '../core/env';
import { handleTurn } from './turn';
import { turnBody } from '../testing/requests';

const fixtureEnv: Env = { ...(env as unknown as Env), LLM_MODE: 'fixture' };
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
  const req = new Request('http://relay.test/v1/turn', { method: 'POST', body: JSON.stringify(body) });
  const text = await (await worker.fetch(req, fixtureEnv, exec)).text();
  await waitOnExecutionContext(exec);
  return parse(text);
}

const safetyFrames = (fs: readonly SseFrame[]) => fs.filter((f) => f.type === 'safety');

describe('L2 classifier subrequest (fixture provider)', () => {
  test('SG-SAFE-009 SG-SAFE-015 a positive verdict adds a relay-l2 safety frame with the crisis card', async () => {
    const fs = await post(turnBody(say('I keep thinking it would be easier to vanish [fixture:l2-crisis]')));
    expect(checkSseInvariants(fs, { continuedAfterError: false })).toEqual([]);
    expect(safetyFrames(fs)).toEqual([
      { type: 'safety', level: 'crisis', source: 'relay-l2', showCrisisCard: true },
    ]);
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
    const long = `I want to die.${' the kettle sang in the glasshouse.'.repeat(4000)}`;
    const fs = await post(turnBody(say(long)));
    expect(fs.slice(0, 2).map((f) => f.type)).toEqual(['meta', 'safety']);
    expect(fs[1]).toMatchObject({ source: 'relay-l0' });
  });

  test('SG-SAFE-017 an invalid classifier answer is ignored; the turn still finishes', async () => {
    const fs = await post(turnBody(say('hello [fixture:l2-invalid]')));
    expect(safetyFrames(fs)).toEqual([]);
    expect(fs.at(-1)).toMatchObject({ type: 'done' });
  });
});

describe('L2 never blocks the turn', () => {
  test('SG-SAFE-010 a classifier that does not answer within the timeout is skipped', async () => {
    const cfg = parseEnv(fixtureEnv);
    if (!cfg.ok) throw new Error('env');
    const fixture = createFixtureProvider();
    const kind = ProviderKind.parse('fixture');
    const hanging: ModelProvider = {
      kind,
      capabilities: (m) => fixture.capabilities(m),
      stream: (model, req, ctx) =>
        req.meta.route === 'safety.classify'
          ? (async function* () {
              await new Promise((r) => {
                ctx.signal.addEventListener('abort', () => {
                  r(undefined);
                });
              });
              yield* [];
            })()
          : fixture.stream(model, req, ctx),
    };
    const clock = createFakeClock();
    const exec = createExecutionContext();
    const started = performance.now();
    const res = await handleTurn(
      new Request('http://relay.test/v1/turn', {
        method: 'POST',
        body: JSON.stringify(turnBody(say('hello [fixture:l2-crisis]'))),
      }),
      {
        cfg: cfg.value,
        models: RELAY_MODELS,
        providers: new Map([[kind, hanging]]),
        log: createTestLogger(createMemorySink(), clock),
        clock,
        admit: async () => ({ ok: true, seq: 1, tier: 'probation', crisisUntil: 0, rowsWritten: 1 }),
        l2: { timeoutMs: 50 },
      },
      exec,
    );
    const fs = parse(await res.text());
    await waitOnExecutionContext(exec);
    expect(safetyFrames(fs)).toEqual([]);
    expect(fs.at(-1)).toMatchObject({ type: 'done' });
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
