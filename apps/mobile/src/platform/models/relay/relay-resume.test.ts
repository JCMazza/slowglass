/** RelayModelProvider (device): resumable turns, typed errors and the error-copy catalogue. No network. */
import { userMessageKey, type ModelStreamError } from '@slowglass/core';
import { createFakeAbort } from '@slowglass/core/testing';
import {
  collect,
  errorOf,
  harness,
  HAPPY,
  LEASE,
  live,
  makeCtx,
  meta,
  MODEL,
  ok,
  request,
  response,
  sentBody,
  SIG,
  sse,
  TURN,
  type Reply,
} from './testing/fakes';

const DROPPED = sse([
  meta(1),
  { type: 'delta', text: 'The fern by the east pane is ' },
  {
    type: 'error',
    kind: 'provider',
    code: 'StreamDropped',
    afterFirstToken: true,
    partialChars: 29,
    contSig: SIG,
  },
]);
const CONTINUED = sse([
  meta(1),
  { type: 'delta', text: 'Good ' },
  meta(1, 'claude-sonnet'),
  { type: 'delta', text: 'evening.' },
  { type: 'usage', input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
  { type: 'done', finishReason: 'stop', contSig: SIG },
]);

const copy = (e: ModelStreamError | null, chainExhausted = false): string =>
  e === null || e.kind === 'cancelled'
    ? 'none'
    : userMessageKey(e, {
        reach: 'online',
        afterFirstFrame: e.kind === 'provider' && e.afterFirstToken,
        edgeReached: true,
        chainExhausted,
        surface: 'pane',
      });

describe('resumable turns (continuation rule)', () => {
  test('SG-RELAY-028 StreamDropped keeps the text; the continuation goes to step 2 with the lease, same turn id', async () => {
    const h = harness([ok(DROPPED), ok(HAPPY)]);
    const first = await collect(h.provider.stream(MODEL, request(), live()));
    expect(first.filter((e) => e.type === 'text_delta')).toHaveLength(1);
    expect(errorOf(first)).toMatchObject({ kind: 'provider', code: 'StreamDropped', afterFirstToken: true });
    const dropped = h.observed.find((f) => f.type === 'error');
    expect(dropped).toMatchObject({ contSig: SIG, partialChars: 29 });
    const continuation = { partialText: 'The fern by the east pane is ', contSig: SIG };
    await collect(h.provider.stream(MODEL, request({ continuation }), live()));
    expect(sentBody(h.sent[1])).toMatchObject({ clientTurnId: TURN, step: 2, lease: LEASE, continuation });
  });

  test('SG-RELAY-003 a relay-side continuation (second meta, new model) is one reply: no second start', async () => {
    const h = harness([ok(CONTINUED)]);
    const evs = await collect(h.provider.stream(MODEL, request(), live()));
    expect(evs.filter((e) => e.type === 'start')).toHaveLength(1);
    expect(evs.at(-1)).toMatchObject({ type: 'finish', servedBy: { modelKey: 'claude-sonnet' } });
  });

  test('SG-RELAY-029 a retry that never saw meta resends the same step with the same clientTurnId', async () => {
    const offline: Reply = async () => Promise.reject(new TypeError('Network request failed'));
    const h = harness([offline, ok(HAPPY)]);
    expect(errorOf(await collect(h.provider.stream(MODEL, request(), live())))).toMatchObject({
      code: 'Unavailable',
      afterFirstToken: false,
    });
    await collect(h.provider.stream(MODEL, request(), live()));
    expect(sentBody(h.sent[1])).toMatchObject({ clientTurnId: TURN, step: 1 });
    expect(sentBody(h.sent[1])).not.toHaveProperty('lease');
  });
});

describe('typed errors → the error-copy catalogue (SG-RELAY-030)', () => {
  test.each([
    [400, 'InvalidRequest', 'CHAT-05'],
    [403, 'Auth', 'SRV-01'],
    [429, 'RateLimited', 'SRV-02'],
    [503, 'Unavailable', 'SRV-01'],
  ])('HTTP %i → %s → copy %s when the chain is exhausted', async (status, code, id) => {
    const h = harness([
      ok('{"kind":"validation","code":"SchemaMismatch"}', { status, headers: { 'retry-after': '2' } }),
    ]);
    const e = errorOf(await collect(h.provider.stream(MODEL, request(), live())));
    expect(e).toMatchObject({ kind: 'provider', code, afterFirstToken: false });
    expect(copy(e, true)).toBe(id);
  });

  test('a body cut after text → StreamDropped (CHAT-02 "picks his place back up"); before text → Unavailable', async () => {
    const cut = sse([meta(1), { type: 'delta', text: 'Good ' }]);
    const after = errorOf(
      await collect(harness([ok(cut, { error: true })]).provider.stream(MODEL, request(), live())),
    );
    expect(after).toMatchObject({ code: 'StreamDropped', afterFirstToken: true });
    expect(copy(after)).toBe('CHAT-02');
    const before = errorOf(
      await collect(harness([ok(sse([meta(1)]))]).provider.stream(MODEL, request(), live())),
    );
    expect(before).toMatchObject({ code: 'Unavailable', afterFirstToken: false });
  });

  test('an error frame with a code outside the taxonomy degrades to Unavailable, never throws', async () => {
    const odd = sse([meta(1), { type: 'error', kind: 'provider', code: 'Mystery', afterFirstToken: false }]);
    const e = errorOf(await collect(harness([ok(odd)]).provider.stream(MODEL, request(), live())));
    expect(e).toMatchObject({ code: 'Unavailable' });
    expect(copy(e)).not.toBe('none');
  });

  test('the step deadline → Timeout; a caller abort → cancelled (no copy)', async () => {
    const hang: Reply = async (init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    const slow = harness([hang]);
    const timedOut = errorOf(
      await collect(slow.provider.stream(MODEL, request(), makeCtx(createFakeAbort().signal, 20))),
    );
    expect(timedOut).toMatchObject({ code: 'Timeout' });
    const abort = createFakeAbort();
    const pending = collect(harness([hang]).provider.stream(MODEL, request(), makeCtx(abort.signal)));
    setTimeout(() => {
      abort.abort();
    }, 5);
    expect(errorOf(await pending)).toEqual({ kind: 'cancelled', reason: 'user' });
  });

  test('a response without a body is Unavailable', async () => {
    const noBody: Reply = async () => Promise.resolve({ ...response(''), body: null });
    expect(errorOf(await collect(harness([noBody]).provider.stream(MODEL, request(), live())))).toMatchObject(
      {
        code: 'Unavailable',
      },
    );
  });
});
