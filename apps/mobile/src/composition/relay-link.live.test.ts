/**
 * @jest-environment node
 *
 * LIVE check (not part of `pnpm verify`; run with `pnpm --filter @slowglass/mobile test:live`).
 *
 * Starts the real relay with `wrangler dev --var LLM_MODE:fixture --port 8799 --ip 127.0.0.1`, runs the
 * app's own relay link against it over a real HTTP connection (the same graph the composition root builds
 * on the phone: install token store → token source → fetch wrapper → relay provider), and stops it again:
 *   register → turn (step 1) → step 2 on the lease → silent refresh → a replayed turn restarting once →
 *   a forged pass repaired by registering again.
 * Fixture mode: no model, no key, no paid call. The relay's state goes to a temp folder that is removed.
 * The port must be free before the run and is checked free after it.
 *
 * The HTTP client is `node:http` behind the `RelayFetch` shape: under the jest-expo preset the global
 * `fetch` is Expo's (a native-module stub in Jest), so it cannot reach a real server.
 */
import { InstallId } from '@slowglass/contracts';
import { createMemoryInstallTokenStore, type StoredInstallToken } from '../platform/attest/index';
import { calls, device, held, last, TTL_MS, useLiveRelay, type Reply } from './testing/live-relay';

describe('LIVE: the relay link against wrangler dev (fixture mode)', () => {
  const phone = device();
  const first: { reply: Reply | null } = { reply: null };

  useLiveRelay(['LLM_MODE:fixture']);

  test('SG-LIMIT-034 the first turn registers an anonymous pass, then streams Hollis on it', async () => {
    const r = await phone.say('Good evening, Hollis.');
    first.reply = r;
    expect(calls(phone.seen)).toEqual([
      'GET /v1/challenge 200',
      'POST /v1/register 200',
      'POST /v1/turn 200',
    ]);
    expect(last(r)).toBe('finish');
    expect(r.events[0]?.type).toBe('start');
    expect(r.text.length).toBeGreaterThan(0);
    expect(phone.frames.map((f) => f.type)).toEqual(
      expect.arrayContaining(['meta', 'delta', 'quota', 'done']),
    );
    const pass = await held(phone.tokens);
    expect(pass).toMatchObject({ v: 1, tier: 'probation', ttlMs: TTL_MS });
    expect(InstallId.safeParse(pass?.installId).success).toBe(true);
    expect(await phone.link.installTier()).toBe('probation');
  });

  test('SG-RELAY-028 step 2 of the same turn is served on the lease from step 1', async () => {
    const reply = first.reply;
    const done = phone.frames.find((f) => f.type === 'done');
    if (reply === null || done === undefined) throw new Error('step 1 did not finish');
    const before = phone.seen.length;
    const framesBefore = phone.frames.length;
    const r = await phone.say('Good evening, Hollis.', {
      turnId: reply.turnId,
      continuation: { partialText: reply.text, contSig: done.contSig },
    });
    expect(calls(phone.seen, before)).toEqual(['POST /v1/turn 200']);
    expect(last(r)).toBe('finish');
    const meta = phone.frames.slice(framesBefore).find((f) => f.type === 'meta');
    expect(meta).toMatchObject({ turnId: reply.turnId, step: 2 });
  });

  test('SG-LIMIT-035 a pass past four fifths of its lifetime is refreshed silently before the next turn', async () => {
    const before = phone.seen.length;
    const old = await held(phone.tokens);
    phone.clock.skip(TTL_MS * 0.8 + 1000);
    const r = await phone.say('Is the fern by the east pane all right?');
    expect(calls(phone.seen, before)).toEqual(['POST /v1/refresh 200', 'POST /v1/turn 200']);
    expect(last(r)).toBe('finish');
    const now = await held(phone.tokens);
    expect(now?.installId).toBe(old?.installId); // the same anonymous install, a renewed pass
    expect(now?.receivedAt).toBeGreaterThan(old?.receivedAt ?? Number.MAX_SAFE_INTEGER);
  });

  test('SG-RELAY-034 a turn the relay has already seen restarts once under a fresh id and still gets its reply', async () => {
    const reply = first.reply;
    if (reply === null) throw new Error('step 1 did not finish');
    // A second link on the same pass has an empty turn ledger, as the app does after a restart.
    const again = device(phone.tokens, phone.clock);
    const r = await again.say('Good evening, Hollis.', { turnId: reply.turnId });
    expect(calls(again.seen)).toEqual(['POST /v1/turn 409', 'POST /v1/turn 200']);
    expect(last(r)).toBe('finish');
    expect(r.text.length).toBeGreaterThan(0);
  });

  test('SG-LIMIT-036 a pass the relay does not accept is replaced by registering again; the turn is retried once', async () => {
    const forged: StoredInstallToken = {
      v: 1,
      installId: InstallId.parse('0f'.repeat(32)),
      token: ['not', 'a', 'relay', 'signed', 'pass'].join('.'),
      tier: 'probation',
      receivedAt: Date.now(),
      ttlMs: TTL_MS,
    };
    const other = device(createMemoryInstallTokenStore(forged));
    const r = await other.say('Good evening, Hollis.');
    expect(calls(other.seen)).toEqual([
      'POST /v1/turn 401',
      'GET /v1/challenge 200',
      'POST /v1/register 200',
      'POST /v1/turn 200',
    ]);
    expect(last(r)).toBe('finish');
    expect((await held(other.tokens))?.installId).not.toBe(forged.installId);
  });
});
