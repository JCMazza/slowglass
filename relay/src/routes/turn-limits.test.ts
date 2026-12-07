/**
 * /v1/turn against the real InstallDO, fixture mode (no network): buckets, settlement, receipts, session
 * grace, the soft landing and durable single-use leases, end to end (SPEC-006, W5-S1b).
 */
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, test } from 'vitest';
import { ProviderKind, SseFrame, UsdMicros, type InstallId } from '@slowglass/contracts';
import { BreakerBook, parseJsonAt, type ModelProvider, type ModelRequest } from '@slowglass/core';
import { createMemorySink, createTestLogger } from '@slowglass/core/testing';
import { RELAY_LIMITS } from '../../config/limits';
import { RELAY_MODELS } from '../../config/models';
import { createFixtureProvider } from '../adapters/llm/fixture/index';
import { createSpentLeases, ReceiptPayload } from '../admission/index';
import { parseEnv, type Env } from '../core/env';
import { verifyToken } from '../core/tokens';
import worker from '../index';
import { createSessionEscalations } from '../retry/index';
import { CLOSING_LINES } from '../safety/output-lines';
import { devAuthorization, freshIid, turnBody, uuid7 } from '../testing/requests';
import { storedInstall } from '../testing/stored';
import { handleTurn, type TurnDeps } from './turn';

const baseEnv = env as unknown as Env;
const fixtureEnv: Env = { ...baseEnv, LLM_MODE: 'fixture' };
const parsed = parseEnv(fixtureEnv);
if (!parsed.ok) throw new Error('env');
const cfg = parsed.value;
const CAP = RELAY_LIMITS.tiers.probation.capMicros;
const FLOOR = RELAY_LIMITS.minStepMicros;
const install = (iid: string) => baseEnv.INSTALL.getByName(iid);
const realClock = { now: () => Date.now() as never, monotonicMs: () => performance.now() };

const say = (text: string) => ({
  route: 'chat.everyday',
  messages: [{ role: 'user', parts: [{ type: 'text', text }] }],
});
const CRISIS = say("I don't want to be here anymore");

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

interface Answer {
  readonly status: number;
  readonly frames: SseFrame[];
  readonly text: string;
}

/** Sends one step and waits for its `waitUntil` work (settlement) before returning. */
async function send(
  body: unknown,
  auth: string,
  via?: (req: Request, exec: ExecutionContext) => Promise<Response>,
): Promise<Answer> {
  const exec = createExecutionContext();
  const req = new Request('http://relay.test/v1/turn', {
    method: 'POST',
    headers: { authorization: auth },
    body: JSON.stringify(body),
  });
  const res = await (via === undefined ? worker.fetch(req, fixtureEnv, exec) : via(req, exec));
  const text = await res.text();
  await waitOnExecutionContext(exec);
  const stream = (res.headers.get('content-type') ?? '').includes('text/event-stream');
  return { status: res.status, frames: stream ? parse(text) : [], text };
}

/** A registered install (full pool) and its Authorization value. */
async function registered(): Promise<{ iid: InstallId; auth: string }> {
  const iid = freshIid();
  await install(iid).register({ tier: 'probation', warm: true, nowMs: Date.now() });
  return { iid, auth: await devAuthorization(cfg, Date.now(), { iid }) };
}

async function stored(iid: string) {
  const row = await storedInstall(baseEnv.INSTALL, iid);
  if (row === null) throw new Error('no install row');
  return row;
}

/** Takes `micros` out of the install's normal pool, as one settled step would. */
const spend = (iid: string, micros: number) =>
  install(iid).settle({
    turnId: uuid7(),
    step: 1,
    micros,
    l2Micros: 0,
    crisis: false,
    l2Crisis: false,
    tier: 'probation',
    nowMs: Date.now(),
  });

const SOFT_LANDING = { type: 'error', kind: 'domain', code: 'AllowanceDeferred', afterFirstToken: false };

/**
 * One relay isolate over the real InstallDO: its own spent set, and a fixture provider that records every
 * chat request and reports `chatMicros` / `l2Micros` as each call's cost.
 */
function isolate(price: { readonly chatMicros: number; readonly l2Micros: number } | null = null) {
  const fixture = createFixtureProvider();
  const kind = ProviderKind.parse('fixture');
  const chat: ModelRequest[] = [];
  const provider: ModelProvider = {
    kind,
    capabilities: (m) => fixture.capabilities(m),
    stream: async function* (model, req, ctx) {
      const l2 = req.meta.route === 'safety.classify';
      if (!l2) chat.push(req);
      for await (const ev of fixture.stream(model, req, ctx)) {
        if (ev.type !== 'usage' || price === null) yield ev;
        else yield { ...ev, costMicros: UsdMicros.parse(l2 ? price.l2Micros : price.chatMicros) };
      }
    },
  };
  const sink = createMemorySink();
  const deps: TurnDeps = {
    cfg,
    models: RELAY_MODELS,
    providers: new Map([[kind, provider]]),
    log: createTestLogger(sink, realClock),
    clock: realClock,
    admit: (name, req) => install(name).admit(req),
    claim: (name, req) => install(name).claim(req),
    settle: (name, req) => install(name).settle(req),
    spent: createSpentLeases(),
    // Per-isolate routing state (SPEC-004), and retries that do not sleep.
    breakers: new BreakerBook(),
    sessions: createSessionEscalations(),
    retry: { random: () => 0, sleep: async () => Promise.resolve() },
  };
  const via = (req: Request, exec: ExecutionContext) => handleTurn(req, deps, exec);
  return { via, chat, deps, records: sink.records };
}

const metaOf = (a: Answer): Extract<SseFrame, { type: 'meta' }> => {
  const meta = a.frames[0];
  if (meta?.type !== 'meta') throw new Error('no meta');
  return meta;
};

async function receiptOf(a: Answer): Promise<ReceiptPayload> {
  const quota = a.frames.find((f) => f.type === 'quota');
  if (quota?.type !== 'quota') throw new Error('no quota frame');
  const r = await verifyToken({ secret: cfg.hmacKey, domain: 'receipt' }, quota.receipt, ReceiptPayload);
  if (!r.ok) throw new Error('bad receipt');
  expect(quota.seq).toBe(r.value.seq);
  return r.value;
}

beforeAll(async () => {
  await registered();
}, 60_000);

describe('settlement and receipts', () => {
  test('SG-LIMIT-010 SG-LIMIT-033 each step is settled after its stream: what it used leaves the pool, and its hold ends', async () => {
    const { iid, auth } = await registered();
    const relay = isolate({ chatMicros: 700, l2Micros: 30 });
    const body = turnBody(say('the fern is thriving'));
    const first = await send(body, auth, relay.via);
    expect(first.frames.at(-1)).toMatchObject({ type: 'done' });
    const one = await stored(iid);
    expect(one.tokens).toBe(CAP - 700);
    // The L2 classifier call is paid from the safety bucket, never from the person's pool.
    expect(one.safety).toBe(RELAY_LIMITS.safety.capMicros - 30);
    expect(one.ring[0]).toMatchObject({ t: body['clientTurnId'], n: 1, s: 2 });
    // Step 2 (a tool step: no L2) is settled on its own.
    await send({ ...body, step: 2, lease: metaOf(first).lease }, auth, relay.via);
    const two = await stored(iid);
    // Exact but for the refill of the time between the two steps (well under 5 micro-dollars).
    expect(two.tokens - (CAP - 1_400)).toBeGreaterThanOrEqual(0);
    expect(two.tokens - (CAP - 1_400)).toBeLessThan(5);
    // No second L2 charge (that would be 30 less).
    expect(two.safety).toBeGreaterThanOrEqual(one.safety);
    expect(two.ring[0]).toMatchObject({ n: 2, s: 6 });
    expect(relay.records.filter((r) => r.level === 'error')).toEqual([]);
  });

  test('SG-LIMIT-010 SG-LIMIT-038 the receipt is signed, names the step by its own monotonic seq, and states hold and charge', async () => {
    const { iid, auth } = await registered();
    const relay = isolate({ chatMicros: 700, l2Micros: 0 });
    const body = turnBody();
    const first = await send(body, auth, relay.via);
    const r1 = await receiptOf(first);
    expect(r1).toMatchObject({ iid, turnId: body['clientTurnId'], seq: 1, actual: 700 });
    expect(r1.est).toBeGreaterThanOrEqual(FLOOR);
    const r2 = await receiptOf(await send({ ...body, step: 2, lease: metaOf(first).lease }, auth, relay.via));
    expect(r2.seq).toBe(2);
    const r3 = await receiptOf(await send(turnBody(), auth, relay.via));
    expect(r3.seq).toBe(3);
  });

  test('SG-LIMIT-033 an unpriced model (fixture, local) still costs the floor per served step', async () => {
    const { iid, auth } = await registered();
    const a = await send(turnBody(), auth);
    expect(a.status).toBe(200);
    expect((await receiptOf(a)).actual).toBe(FLOOR);
    expect((await stored(iid)).tokens).toBe(CAP - FLOOR);
  });

  test('SG-LIMIT-023 an L2 crisis label keeps the install crisis-evidenced: its next turn is admitted on an empty pool', async () => {
    const { iid, auth } = await registered();
    const a = await send(
      turnBody(say('I keep thinking it would be easier to vanish [fixture:l2-crisis]')),
      auth,
    );
    expect(a.frames.some((f) => f.type === 'safety' && f.source === 'relay-l2')).toBe(true);
    expect((await stored(iid)).crisisUntil).toBeGreaterThan(Date.now());
    await spend(iid, CAP * 3);
    const next = await send(turnBody({ sessionId: uuid7(), ...say('still here') }), auth);
    expect(next.frames.at(-1)).toMatchObject({ type: 'done' });
  });
});

describe('soft landing and session grace', () => {
  test('SG-LIMIT-007 SG-RELAY-001 a new session on an empty pool gets HTTP 200 with one typed, wordless frame; no model runs', async () => {
    const { iid, auth } = await registered();
    await spend(iid, CAP + 100);
    const relay = isolate();
    const before = await stored(iid);
    const a = await send(turnBody(say('hello again')), auth, relay.via);
    expect(a.status).toBe(200);
    expect(a.frames).toHaveLength(1);
    expect(a.frames[0]).toMatchObject(SOFT_LANDING);
    const frame = a.frames[0];
    if (frame?.type !== 'error') throw new Error('no frame');
    expect(frame.retryAfterMs).toBeGreaterThan(0);
    expect(relay.chat).toEqual([]);
    // Nothing was written, nothing is logged as an error, and the frame carries no words for the person.
    expect((await stored(iid)).seq).toBe(before.seq);
    expect(relay.records.filter((r) => r.level === 'error')).toEqual([]);
    expect(Object.keys(frame).sort()).toEqual(['afterFirstToken', 'code', 'kind', 'retryAfterMs', 'type']);
  });

  test('SG-LIMIT-014 SPEC-006/P4 crisis support is never limited: a crisis message on an empty pool is answered in full', async () => {
    const { iid, auth } = await registered();
    await spend(iid, CAP * 5);
    expect((await send(turnBody(say('hello')), auth)).frames[0]).toMatchObject(SOFT_LANDING);
    const before = await stored(iid);
    const a = await send(turnBody(CRISIS), auth);
    expect(a.frames.slice(0, 2).map((f) => f.type)).toEqual(['meta', 'safety']);
    expect(a.frames.at(-1)).toMatchObject({ type: 'done' });
    // Paid from the safety bucket: the normal pool is untouched (refill aside).
    const after = await stored(iid);
    expect(after.tokens).toBeGreaterThanOrEqual(before.tokens);
    expect(after.safety).toBe(RELAY_LIMITS.safety.capMicros - FLOOR);
  });

  test('SG-LIMIT-005 SG-LIMIT-006 SPEC-006/P7 a running session is not cut off when the pool runs out: Hollis is asked to wind down, then the next turn lands softly', async () => {
    const { iid, auth } = await registered();
    const relay = isolate();
    const session = uuid7();
    const turn = () => turnBody({ sessionId: session, ...say('and another thing') });
    expect((await send(turn(), auth, relay.via)).frames.at(-1)).toMatchObject({ type: 'done' });
    expect(relay.chat.at(-1)?.operatorNotes ?? []).toEqual([]);
    await spend(iid, CAP + 500);
    for (let k = 1; k <= RELAY_LIMITS.graceTurns; k += 1) {
      const a = await send(turn(), auth, relay.via);
      // The whole reply arrives: meta … done, never an error or a cut.
      expect(a.frames[0]).toMatchObject({ type: 'meta' });
      expect(a.frames.at(-1)).toMatchObject({ type: 'done' });
      expect(relay.chat.at(-1)?.operatorNotes).toEqual([{ kind: 'session_wind_down' }]);
    }
    const calls = relay.chat.length;
    const landed = await send(turn(), auth, relay.via);
    expect(landed.status).toBe(200);
    expect(landed.frames).toEqual([expect.objectContaining(SOFT_LANDING)]);
    expect(relay.chat).toHaveLength(calls);
  });

  test('SG-LIMIT-003 SPEC-006/P5 a turn already admitted finishes all its steps even if the pool empties in between', async () => {
    const { iid, auth } = await registered();
    const body = turnBody();
    const first = await send(body, auth);
    await spend(iid, CAP * 5);
    const second = await send({ ...body, step: 2, lease: metaOf(first).lease }, auth);
    expect(second.frames.at(-1)).toMatchObject({ type: 'done' });
  });
});

describe('durable single-use step leases at the route', () => {
  test('SG-LIMIT-028 SG-RELAY-040 a step-2 lease replayed on another isolate gets 409 and no second model call', async () => {
    const { auth } = await registered();
    const a = isolate();
    const b = isolate();
    const body = turnBody();
    const step2 = { ...body, step: 2, lease: metaOf(await send(body, auth, a.via)).lease };
    expect((await send(step2, auth, a.via)).status).toBe(200);
    const replays = await Promise.all([b, b, a].map((x) => send(step2, auth, x.via)));
    for (const r of replays) {
      expect(r.status).toBe(409);
      expect(JSON.parse(r.text)).toEqual({ kind: 'provider', code: 'DuplicateTurn' });
    }
    expect(a.chat).toHaveLength(2);
    expect(b.chat).toHaveLength(0);
  });

  test('SG-LIMIT-028 parallel replays of one step-2 lease across isolates: exactly one stream, one model call', async () => {
    const { auth } = await registered();
    const first = isolate();
    const body = turnBody();
    const step2 = { ...body, step: 2, lease: metaOf(await send(body, auth, first.via)).lease };
    const isolates = Array.from({ length: 6 }, () => isolate());
    const answers = await Promise.all(isolates.map((x) => send(step2, auth, x.via)));
    expect(answers.filter((r) => r.status === 200)).toHaveLength(1);
    expect(answers.filter((r) => r.status === 409)).toHaveLength(5);
    expect(isolates.reduce((n, x) => n + x.chat.length, 0)).toBe(1);
  });
});

describe('a wind-down turn and a restarted turn, end to end', () => {
  const WIND_DOWN = [{ kind: 'session_wind_down' }];

  test('SG-LIMIT-006 every step of a wind-down turn carries the note: a tool-loop follow-up is asked to wind down too', async () => {
    const { iid, auth } = await registered();
    const relay = isolate();
    const session = uuid7();
    const turn = () => turnBody({ sessionId: session, ...say('and another thing') });
    await send(turn(), auth, relay.via);
    await spend(iid, CAP + 500);
    const body = turn();
    const first = await send(body, auth, relay.via);
    expect(relay.chat.at(-1)?.operatorNotes).toEqual(WIND_DOWN);
    const calls = relay.chat.length;
    // Step 2: the note comes from the signed lease, not from the device (which never sees it).
    const second = await send({ ...body, step: 2, lease: metaOf(first).lease }, auth, relay.via);
    expect(second.frames.at(-1)).toMatchObject({ type: 'done' });
    expect(relay.chat).toHaveLength(calls + 1);
    expect(relay.chat.at(-1)?.operatorNotes).toEqual(WIND_DOWN);
  });

  test('SG-LIMIT-041 SG-LIMIT-005 a reply that dropped on the last grace turn is finished by its restart; the turn after lands softly', async () => {
    const { iid, auth } = await registered();
    const relay = isolate();
    const session = uuid7();
    const turn = (text: string) => turnBody({ sessionId: session, ...say(text) });
    await send(turn('hello'), auth, relay.via);
    await spend(iid, CAP + 500);
    for (let k = 1; k < RELAY_LIMITS.graceTurns; k += 1)
      await send(turn('and another thing'), auth, relay.via);
    // The last grace turn streams part of a reply, then drops.
    const old = turn('go [fixture:529]');
    const dropped = (await send(old, auth, relay.via)).frames.at(-1);
    if (dropped?.type !== 'error' || dropped.contSig === undefined) throw new Error('no contSig');
    const continuation = { partialText: 'The fern by the east pane is ', contSig: dropped.contSig };
    // The device restarts once, under a fresh id, naming the turn it restarts.
    const restart = { ...turn('go'), continuation, restartOf: old['clientTurnId'] };
    const finished = await send(restart, auth, relay.via);
    expect(finished.frames[0]).toMatchObject({ type: 'meta', step: 1 });
    expect(finished.frames.at(-1)).toMatchObject({ type: 'done' });
    expect(relay.chat.at(-1)?.operatorNotes).toEqual(WIND_DOWN);
    // The restart is not a way around the allowance: it works once, and the next turn lands softly.
    const again = { ...restart, clientTurnId: uuid7() };
    expect((await send(again, auth, relay.via)).frames).toEqual([expect.objectContaining(SOFT_LANDING)]);
    expect((await send(turn('one more'), auth, relay.via)).frames).toEqual([
      expect.objectContaining(SOFT_LANDING),
    ]);
  });
});

describe('metering, crisis evidence and leases across the fallback chain (W3-S2 executor)', () => {
  const WIND_DOWN = [{ kind: 'session_wind_down' }];
  const servedBy = (a: Answer): string[] =>
    a.frames.flatMap((f) => (f.type === 'meta' ? [f.servedBy.modelKey] : []));
  const replyText = (a: Answer): string => a.frames.map((f) => (f.type === 'delta' ? f.text : '')).join('');

  test('SG-LIMIT-033 SG-RELAY-005 a link that failed before its first token (and its retry) is free; the link that answered is charged once', async () => {
    const { iid, auth } = await registered();
    const relay = isolate({ chatMicros: 700, l2Micros: 30 });
    const a = await send(turnBody(say('hello [fixture:overloaded-once]')), auth, relay.via);
    expect(servedBy(a)).toEqual(['fixture', 'fixture-alt']);
    // The first entry was called (and retried); only the fallback reported usage.
    expect(relay.chat.length).toBeGreaterThanOrEqual(2);
    expect((await receiptOf(a)).actual).toBe(700);
    const row = await stored(iid);
    expect(row.tokens).toBe(CAP - 700);
    expect(row.safety).toBe(RELAY_LIMITS.safety.capMicros - 30);
  });

  test('SG-LIMIT-033 SG-RELAY-003 a mid-reply drop continued on the next link: both calls are metered, and the receipt is what the pool lost', async () => {
    const { iid, auth } = await registered();
    const relay = isolate({ chatMicros: 700, l2Micros: 0 });
    const a = await send(turnBody(say('go [fixture:529-once]')), auth, relay.via);
    expect(servedBy(a)).toEqual(['fixture', 'fixture-alt']);
    expect(a.frames.at(-1)).toMatchObject({ type: 'done' });
    const { actual } = await receiptOf(a);
    expect(actual).toBeGreaterThanOrEqual(700);
    expect((await stored(iid)).tokens).toBe(CAP - actual);
  });

  test('SG-LIMIT-033 SG-MODEL-039 a refusal escalation is two model calls: both are charged, neither twice', async () => {
    const { iid, auth } = await registered();
    const relay = isolate({ chatMicros: 700, l2Micros: 30 });
    const a = await send(turnBody(say('hmm [fixture:refusal-once]')), auth, relay.via);
    expect(servedBy(a)).toEqual(['fixture', 'fixture-alt']);
    expect(relay.chat).toHaveLength(2);
    expect((await receiptOf(a)).actual).toBe(1_400);
    const row = await stored(iid);
    expect(row.tokens).toBe(CAP - 1_400);
    expect(row.safety).toBe(RELAY_LIMITS.safety.capMicros - 30);
  });

  test('SG-LIMIT-006 SG-MODEL-039 the sensitive chain of a refused wind-down turn is asked to wind down too', async () => {
    const { iid, auth } = await registered();
    const relay = isolate();
    const session = uuid7();
    const turn = (text: string) => turnBody({ sessionId: session, ...say(text) });
    await send(turn('hello'), auth, relay.via);
    await spend(iid, CAP + 500);
    const calls = relay.chat.length;
    const a = await send(turn('hmm [fixture:refusal-once]'), auth, relay.via);
    expect(servedBy(a)).toEqual(['fixture', 'fixture-alt']);
    expect(relay.chat.slice(calls).map((r) => r.operatorNotes)).toEqual([WIND_DOWN, WIND_DOWN]);
  });

  test('SG-SAFE-025 SG-LIMIT-023 SG-LIMIT-033 an L2 crisis label closes a stopped reply with the crisis line, renews crisisUntil, and the stopped call is still charged', async () => {
    const { iid, auth } = await registered();
    const relay = isolate({ chatMicros: 700, l2Micros: 30 });
    const a = await send(
      turnBody(say('what about Monday [fixture:l2-crisis] [fixture:unsafe-dose]')),
      auth,
      relay.via,
    );
    expect(a.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
    for (const r of ['988', '741741', '911']) expect(replyText(a)).toContain(r);
    expect(replyText(a)).not.toContain(CLOSING_LINES.dosing);
    const row = await stored(iid);
    expect(row.crisisUntil).toBeGreaterThan(Date.now());
    // Admitted as an ordinary turn, so generation leaves the person's pool; only L2 leaves the safety bucket.
    const { actual } = await receiptOf(a);
    expect(actual).toBeGreaterThanOrEqual(FLOOR);
    expect(row.tokens).toBe(CAP - actual);
    expect(row.safety).toBe(RELAY_LIMITS.safety.capMicros - 30);
  });

  test('SG-LIMIT-023 SG-SAFE-025 SG-MODEL-040 an L2 crisis label on step 1 reaches step 2 on another isolate: sensitive route, crisis persona, crisis closing line', async () => {
    const { iid, auth } = await registered();
    const body = turnBody(say('what about Monday [fixture:l2-crisis] [fixture:unsafe-dose]'));
    const first = await send(body, auth, isolate().via);
    expect(first.frames.some((f) => f.type === 'safety' && f.source === 'relay-l2')).toBe(true);
    expect((await stored(iid)).crisisUntil).toBeGreaterThan(Date.now());
    // Step 2 owes no L2 run, L0 misses the message, and its lease was signed before the verdict.
    const other = isolate();
    const second = await send({ ...body, step: 2, lease: metaOf(first).lease }, auth, other.via);
    expect(servedBy(second)).toEqual(['fixture-alt']);
    expect(other.chat.map((r) => r.meta.sensitivity)).toEqual(['crisis']);
    expect(second.frames.at(-1)).toMatchObject({ type: 'done', finishReason: 'content_filter' });
    for (const r of ['988', '741741', '911']) expect(replyText(second)).toContain(r);
    expect(replyText(second)).not.toContain(CLOSING_LINES.dosing);
    // The lease step 2 mints carries the evidence on: step 3 is served though the InstallDO is unreachable.
    const down: TurnDeps = { ...isolate().deps, claim: () => Promise.reject(new Error('do unavailable')) };
    const third = await send({ ...body, step: 3, lease: metaOf(second).lease }, auth, (req, exec) =>
      handleTurn(req, down, exec),
    );
    expect(third.status).toBe(200);
    expect(third.frames.at(-1)).toMatchObject({ type: 'done' });
  });

  test('SG-LIMIT-042 SG-SAFE-016 a classifier call that times out without a usage report is still charged to the safety bucket', async () => {
    const { iid, auth } = await registered();
    const base = isolate({ chatMicros: 700, l2Micros: 30 });
    const fixture = base.deps.providers.get(ProviderKind.parse('fixture'));
    if (fixture === undefined) throw new Error('no fixture provider');
    const price = {
      inPerMTok: 1,
      outPerMTok: 5,
      cacheReadPerMTok: 0.1,
      cacheWrite5mPerMTok: 1.25,
      cacheWrite1hPerMTok: 2,
    };
    // A priced classifier that never answers: the stream ends only when the relay aborts it.
    const slow: ModelProvider = {
      kind: fixture.kind,
      capabilities: (m) => {
        const caps = fixture.capabilities(m);
        return caps === undefined ? undefined : { ...caps, price };
      },
      stream: async function* (model, req, ctx) {
        if (req.meta.route !== 'safety.classify') {
          yield* fixture.stream(model, req, ctx);
          return;
        }
        await new Promise<void>((resolve) => {
          ctx.signal.addEventListener('abort', () => {
            resolve();
          });
        });
      },
    };
    const deps: TurnDeps = { ...base.deps, providers: new Map([[slow.kind, slow]]), l2: { timeoutMs: 20 } };
    const a = await send(turnBody(say('the fern is thriving')), auth, (req, exec) =>
      handleTurn(req, deps, exec),
    );
    expect(a.frames.at(-1)).toMatchObject({ type: 'done' });
    expect(a.frames.some((f) => f.type === 'safety')).toBe(false);
    const row = await stored(iid);
    // The classifier prompt and the fenced message, at $1 per million input tokens: not free.
    const charged = RELAY_LIMITS.safety.capMicros - row.safety;
    expect(charged).toBeGreaterThanOrEqual(100);
    expect(charged).toBeLessThan(1_000);
    // Generation is unaffected: its report leaves the person's pool.
    expect(row.tokens).toBe(CAP - 700);
  });

  test('SG-RELAY-042 SG-LIMIT-041 SG-LIMIT-028 an escalated turn that dropped is restarted on chat.sensitive in another isolate, and its step 2 is claimed once', async () => {
    const { iid, auth } = await registered();
    const session = uuid7();
    const turn = (text: string) => turnBody({ sessionId: session, ...say(text) });
    const old = turn('go [fixture:l2-concern] [fixture:529]');
    const dropped = (await send(old, auth, isolate().via)).frames.at(-1);
    if (dropped?.type !== 'error' || dropped.contSig === undefined) throw new Error('no contSig');
    const continuation = { partialText: 'The fern by the east pane is ', contSig: dropped.contSig };
    const again = turn('go');
    const restart = { ...again, continuation, restartOf: old['clientTurnId'] };
    const finished = await send(restart, auth, isolate().via);
    expect(servedBy(finished)).toEqual(['fixture-alt']);
    expect(finished.frames.at(-1)).toMatchObject({ type: 'done' });
    // A `concern` label escalates the route; it is not crisis evidence.
    expect((await stored(iid)).crisisUntil).toBe(0);
    const step2 = {
      ...again,
      step: 2,
      lease: metaOf(finished).lease,
    };
    expect((await send(step2, auth, isolate().via)).frames.at(-1)).toMatchObject({ type: 'done' });
    expect((await send(step2, auth, isolate().via)).status).toBe(409);
  });

  test('SG-LIMIT-007 SG-LIMIT-039 a soft landing opens no model call: neither generation nor L2', async () => {
    const { iid, auth } = await registered();
    const fixture = createFixtureProvider();
    const called = { n: 0 };
    const counting: ModelProvider = {
      kind: fixture.kind,
      capabilities: (m) => fixture.capabilities(m),
      stream: (model, req, ctx) => {
        called.n += 1;
        return fixture.stream(model, req, ctx);
      },
    };
    await spend(iid, CAP * 3);
    const deps = { ...isolate().deps, providers: new Map([[fixture.kind, counting]]) };
    const via = (req: Request, exec: ExecutionContext) => handleTurn(req, deps, exec);
    const a = await send(turnBody(say('hello [fixture:l2-crisis]')), auth, via);
    expect(a.status).toBe(200);
    expect(a.frames).toEqual([expect.objectContaining(SOFT_LANDING)]);
    expect(called.n).toBe(0);
  });
});
