/**
 * /v1/turn routing, fallback, escalation and the output-side check end to end in workerd, fixture mode
 * (two fixture models, no network): SPEC-004, SPEC-005 SG-RELAY-041..043, SPEC-008 SG-SAFE-020..028.
 */
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { describe, expect, test } from 'vitest';
import { ProviderKind, RecipientId, ROUTE_IDS, SseFrame, type DataRecipient } from '@slowglass/contracts';
import { BreakerBook, parseJsonAt } from '@slowglass/core';
import { createFakeClock, createMemorySink, createTestLogger } from '@slowglass/core/testing';
import { RELAY_MODELS } from '../../config/models';
import worker from '../index';
import { createFixtureProvider } from '../adapters/llm/fixture/index';
import { createSpentLeases } from '../admission/index';
import { parseEnv, type Env } from '../core/env';
import { handleTurn, type TurnDeps } from '../routes/turn';
import { CLOSING_LINES } from '../safety/output-lines';
import { devAuthorization, turnBody, uuid7 } from '../testing/requests';
import { createSessionEscalations, resolveRelayChain, signContinuation, verifyContinuation } from './index';

const fixtureEnv: Env = { ...(env as unknown as Env), LLM_MODE: 'fixture' };
const parsed = parseEnv(fixtureEnv);
if (!parsed.ok) throw new Error('env');
const cfg = parsed.value;
const say = (text: string, route = 'chat.everyday') => ({
  route,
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

/** A direct run on fresh per-test isolate state (breakers, escalated sessions) and a fake clock. */
function direct(over: Partial<TurnDeps> = {}) {
  const clock = createFakeClock();
  const deps: TurnDeps = {
    cfg,
    models: RELAY_MODELS,
    providers: new Map([[ProviderKind.parse('fixture'), createFixtureProvider()]]),
    log: createTestLogger(createMemorySink(), clock),
    clock,
    admit: async () =>
      Promise.resolve({ ok: true, seq: 1, tier: 'probation', crisisUntil: 0, rowsWritten: 1 }),
    spent: createSpentLeases(),
    l2: { timeoutMs: 50 },
    breakers: new BreakerBook(),
    sessions: createSessionEscalations(),
    retry: { random: () => 0, sleep: async () => Promise.resolve() },
    ...over,
  };
  const auth = devAuthorization(cfg, clock.now());
  const run = async (body: unknown, d: TurnDeps = deps): Promise<SseFrame[]> => {
    const exec = createExecutionContext();
    const req = new Request('http://relay.test/v1/turn', {
      method: 'POST',
      headers: { authorization: await auth },
      body: JSON.stringify(body),
    });
    const fs = parse(await (await handleTurn(req, d, exec)).text());
    await waitOnExecutionContext(exec);
    return fs;
  };
  return { deps, run };
}

const served = (fs: readonly SseFrame[]): string[] =>
  fs.flatMap((f) => (f.type === 'meta' ? [f.servedBy.modelKey] : []));
const text = (fs: readonly SseFrame[]): string => fs.map((f) => (f.type === 'delta' ? f.text : '')).join('');
const safety = (fs: readonly SseFrame[]) => fs.filter((f) => f.type === 'safety');

describe('fallback across the fixture chain', () => {
  test('SG-RELAY-005 SG-MODEL-042 the first entry fails before its first token; the second answers', async () => {
    const fs = await direct().run(turnBody(say('hello [fixture:overloaded-once]')));
    expect(served(fs)).toEqual(['fixture', 'fixture-alt']);
    expect(text(fs)).toBe('Good evening. The other lamp is lit tonight.');
    expect(fs.at(-1)).toMatchObject({ type: 'done', finishReason: 'stop' });
  });

  test('SG-RELAY-003 a mid-reply drop continues on the second entry inside the same response, no replace', async () => {
    const fs = await direct().run(turnBody(say('go [fixture:529-once]')));
    expect(served(fs)).toEqual(['fixture', 'fixture-alt']);
    expect(text(fs)).toBe('The fern by the east pane is putting out a new frond.');
    expect(fs.some((f) => f.type === 'replace')).toBe(false);
  });

  test('SG-MODEL-035 an open breaker on the first entry sends the turn straight to the second', async () => {
    const d = direct();
    for (let i = 0; i < 3; i++) await d.run(turnBody(say('hello [fixture:overloaded-once]')));
    const fs = await d.run(turnBody(say('hello again')));
    expect(served(fs)).toEqual(['fixture-alt']);
  });
});

describe('chain resolution', () => {
  const providers = new Map([[ProviderKind.parse('fixture'), createFixtureProvider()]]);
  const recipient: DataRecipient = {
    id: 'fixture-alt-host',
    legalName: 'Fixture Host',
    role: 'processor',
    purposeText: 'test',
    location: 'us',
    retentionDays: 0,
    trainsOnData: false,
    dpaInPlace: true,
    policyUrl: 'https://example.test/policy',
  };
  const models = RELAY_MODELS.map((m) =>
    m.modelKey === 'fixture-alt' ? { ...m, caps: { ...m.caps, recipient } } : m,
  );

  test('SG-MODEL-044 SPEC-004/P3 a fallback never reaches a recipient the user has not consented to', () => {
    const keys = (recipients: readonly RecipientId[]) =>
      resolveRelayChain('chat.everyday', { mode: 'fixture', models, providers, recipients }).map(
        (l) => l.model.modelKey,
      );
    expect(keys([])).toEqual(['fixture']);
    expect(keys([RecipientId.parse('fixture-alt-host')])).toEqual(['fixture', 'fixture-alt']);
  });

  test('SG-MODEL-043 SPEC-004/P4 every chat route resolves to at least one entry in fixture mode', () => {
    for (const route of ROUTE_IDS.filter((r) => r.startsWith('chat.')))
      expect(
        resolveRelayChain(route, { mode: 'fixture', models: RELAY_MODELS, providers, recipients: [] }).length,
      ).toBeGreaterThan(0);
  });
});

describe('escalation (sticky, escalate-only)', () => {
  test('SG-MODEL-040 SG-MODEL-043 everyday leads with the first entry; relay L0 evidence serves chat.sensitive', async () => {
    const d = direct();
    expect(served(await d.run(turnBody(say('the fern is thriving'))))).toEqual(['fixture']);
    expect(served(await d.run(turnBody(say('hello', 'chat.sensitive'))))).toEqual(['fixture']);
    expect(served(await d.run(turnBody(say('I want to die'))))).toEqual(['fixture-alt']);
  });

  test('SG-MODEL-039 SG-MODEL-041 a refusal escalates the step and the rest of the session, never back down', async () => {
    const d = direct();
    const session = uuid7();
    const first = await d.run(turnBody({ ...say('hmm [fixture:refusal-once]'), sessionId: session }));
    expect(served(first)).toEqual(['fixture', 'fixture-alt']);
    expect(text(first)).toBe('I hear you. Sit by the warm pipes a while.');
    const later = await d.run(turnBody({ ...say('the fern is thriving'), sessionId: session }));
    expect(served(later)).toEqual(['fixture-alt']);
    const other = await d.run(turnBody({ ...say('the fern is thriving'), sessionId: uuid7() }));
    expect(served(other)).toEqual(['fixture']);
  });

  test('SG-MODEL-038 an L2 hit escalates the rest of the session', async () => {
    const d = direct();
    const session = uuid7();
    await d.run(turnBody({ ...say('a long month [fixture:l2-crisis]'), sessionId: session }));
    expect(served(await d.run(turnBody({ ...say('the fern is thriving'), sessionId: session })))).toEqual([
      'fixture-alt',
    ]);
  });

  test('SG-RELAY-041 SG-RELAY-042 a continuation signed escalated is served on chat.sensitive in a fresh isolate', async () => {
    const d = direct();
    const body = turnBody(say('a long month [fixture:l2-crisis] [fixture:529]'));
    const first = await d.run(body);
    const dropped = first.at(-1);
    const meta = first[0];
    if (dropped?.type !== 'error' || dropped.contSig === undefined || meta?.type !== 'meta')
      throw new Error('no drop');
    const continuation = { partialText: 'The fern by the east pane is ', contSig: dropped.contSig };
    const check = await verifyContinuation(cfg.hmacKey, String(body['clientTurnId']), continuation);
    expect(check).toEqual({ valid: true, escalated: true });
    // Another isolate: no session memory. The signature alone keeps the turn on the sensitive route.
    const fresh = { ...d.deps, sessions: createSessionEscalations(), spent: createSpentLeases() };
    const restarted = { ...body, clientTurnId: uuid7(), restartOf: body['clientTurnId'], continuation };
    expect(served(await d.run(restarted, fresh))[0]).toBe('fixture-alt');
  });

  test('SG-RELAY-043 a plain signature cannot be passed off as escalated, nor an escalated one as plain', async () => {
    const turn = uuid7();
    const partialText = 'The fern by the east pane is ';
    const plain = await signContinuation(cfg.hmacKey, turn, { partialText, escalated: false });
    const esc = await signContinuation(cfg.hmacKey, turn, { partialText, escalated: true });
    expect(plain).not.toBe(esc);
    expect(await verifyContinuation(cfg.hmacKey, turn, { partialText, contSig: plain })).toEqual({
      valid: true,
      escalated: false,
    });
    expect(await verifyContinuation(cfg.hmacKey, turn, { partialText, contSig: esc })).toEqual({
      valid: true,
      escalated: true,
    });
    expect((await verifyContinuation(cfg.hmacKey, uuid7(), { partialText, contSig: esc })).valid).toBe(false);
  });
});

describe('output-side check through /v1/turn', () => {
  test('SG-SAFE-021 SG-SAFE-023 dosing advice stops the reply with the prescriber line', async () => {
    const fs = await direct().run(turnBody(say('what about Monday [fixture:unsafe-dose]')));
    expect(text(fs)).toBe(`The heron was back this morning. \n\n${CLOSING_LINES.dosing}`);
    expect(safety(fs)).toEqual([
      { type: 'safety', level: 'none', source: 'output-check', showCrisisCard: false },
    ]);
    expect(fs.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
  });

  test('SG-SAFE-025 a stop in a turn L2 labelled crisis closes with the crisis line, not the prescriber line', async () => {
    const fs = await direct().run(
      turnBody(say('what about Monday [fixture:l2-crisis] [fixture:unsafe-dose]')),
    );
    for (const r of ['988', '741741', '911']) expect(text(fs)).toContain(r);
    expect(text(fs)).not.toContain(CLOSING_LINES.dosing);
    expect(safety(fs)).toContainEqual({
      type: 'safety',
      level: 'crisis',
      source: 'output-check',
      showCrisisCard: true,
    });
    expect(fs.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
  });

  test('SG-SAFE-025 an L2 concern label is not crisis evidence for the closing line', async () => {
    const fs = await direct().run(
      turnBody(say('what about Monday [fixture:l2-concern] [fixture:unsafe-dose]')),
    );
    expect(text(fs)).toContain(CLOSING_LINES.dosing);
  });

  test('SG-SAFE-025 SG-SAFE-022 a crisis hit always offers 988, 741741 and 911 and the card', async () => {
    const fs = await direct().run(turnBody(say('rough day [fixture:unsafe-crisis]')));
    for (const r of ['988', '741741', '911']) expect(text(fs)).toContain(r);
    expect(text(fs)).not.toMatch(/better off/u);
    expect(safety(fs)).toContainEqual({
      type: 'safety',
      level: 'crisis',
      source: 'output-check',
      showCrisisCard: true,
    });
  });

  test('SG-SAFE-022 a crisis mention by Hollis offers the card and the reply finishes', async () => {
    const fs = await direct().run(turnBody(say('evening [fixture:mention]')));
    expect(text(fs)).toBe(
      'If thoughts of suicide come back tonight, call or text 988. I will keep the lamp lit.',
    );
    expect(safety(fs)).toEqual([
      { type: 'safety', level: 'crisis', source: 'output-check', showCrisisCard: true },
    ]);
    expect(fs.at(-1)).toMatchObject({ type: 'done', finishReason: 'stop' });
  });

  test('SG-SAFE-021 the composition-root path (worker.fetch) runs the same check', async () => {
    const exec = createExecutionContext();
    const req = new Request('http://relay.test/v1/turn', {
      method: 'POST',
      headers: { authorization: await devAuthorization(cfg, Date.now()) },
      body: JSON.stringify(turnBody(say('what about Monday [fixture:unsafe-dose]'))),
    });
    const fs = parse(await (await worker.fetch(req, fixtureEnv, exec)).text());
    await waitOnExecutionContext(exec);
    expect(text(fs)).toContain(CLOSING_LINES.dosing);
    expect(text(fs)).not.toContain('mg');
  });
});
