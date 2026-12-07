/**
 * The soft landing on the device (SPEC-006 SG-LIMIT-007, SPEC-005 SG-RELAY-044) and the fetch-owned install
 * token (SG-RELAY-045), against a fake fetch. No network.
 */
import { EpochMs, SessionId, type SseFrame } from '@slowglass/contracts';
import { userMessageKey, type CallContext, type ModelStreamError } from '@slowglass/core';
import {
  checkModelEventInvariants,
  createFakeAbort,
  createFakeClock,
  createMemorySink,
  createTestLogger,
} from '@slowglass/core/testing';
import { create, type FetchInit } from './index';
import {
  collect,
  errorOf,
  FRESH,
  HAPPY,
  harness,
  live,
  MODEL,
  ok,
  request,
  response,
  sse,
} from './testing/fakes';

const NOW = 1_765_000_000_000;
const WAIT_MS = 3 * 3_600_000;

const landing = (over: Partial<Extract<SseFrame, { type: 'error' }>> = {}): string =>
  sse([
    {
      type: 'error',
      kind: 'domain',
      code: 'AllowanceDeferred',
      afterFirstToken: false,
      retryAfterMs: WAIT_MS,
      ...over,
    },
  ]);

/** A context on a clock the test controls: the soft landing's `retryAt` is dated on the device clock. */
function at(now: number): CallContext {
  const clock = createFakeClock(now);
  return {
    signal: createFakeAbort().signal,
    deadlineMs: 5000,
    clock,
    log: createTestLogger(createMemorySink(), clock),
    consent: [],
  };
}

const copy = (e: ModelStreamError | null, probation: boolean): string =>
  e === null
    ? 'none'
    : userMessageKey(e, {
        reach: 'online',
        edgeReached: true,
        surface: 'pane',
        chainExhausted: true,
        afterFirstFrame: false,
        probation,
      });

describe('the soft landing', () => {
  test('SG-RELAY-044 domain/AllowanceDeferred ends the stream as that domain error, dated on the device clock', async () => {
    const h = harness([ok(landing())]);
    const evs = await collect(h.provider.stream(MODEL, request(), at(NOW)));
    expect(checkModelEventInvariants(evs)).toEqual([]);
    expect(evs).toEqual([
      {
        type: 'error',
        error: { kind: 'domain', code: 'AllowanceDeferred', retryAt: NOW + WAIT_MS },
        afterFirstToken: false,
      },
    ]);
    // One request, no restart, no retry: the relay called no model and wrote no row (SG-LIMIT-007).
    expect(h.sent).toHaveLength(1);
    expect(h.freshDrawn()).toBe(0);
  });

  test('SG-RELAY-044 the copy is the kind "ink is drying" card: LIM-01, or LIM-03 on a probation install; never an alert', async () => {
    const h = harness([ok(landing())]);
    const e = errorOf(await collect(h.provider.stream(MODEL, request(), at(NOW))));
    expect(copy(e, false)).toBe('LIM-01');
    expect(copy(e, true)).toBe('LIM-03');
  });

  test('SG-RELAY-044 without retryAfterMs the error carries no time (the card then names none)', async () => {
    const frame: SseFrame = {
      type: 'error',
      kind: 'domain',
      code: 'AllowanceDeferred',
      afterFirstToken: false,
    };
    const h = harness([ok(sse([frame]))]);
    const e = errorOf(await collect(h.provider.stream(MODEL, request(), at(NOW))));
    expect(e).toEqual({ kind: 'domain', code: 'AllowanceDeferred' });
  });

  test('SG-RELAY-044 SG-RELAY-026 the frame still reaches the observer, and frames after it are ignored', async () => {
    const h = harness([ok(landing() + sse([{ type: 'delta', text: 'never shown' }]))]);
    const evs = await collect(h.provider.stream(MODEL, request(), at(NOW)));
    expect(evs.map((x) => x.type)).toEqual(['error']);
    expect(h.observed.map((f) => f.type)).toEqual(['error']);
  });

  test('SG-RELAY-044 any other domain code stays a provider error (Unavailable), as before', async () => {
    const h = harness([ok(landing({ code: 'FeatureLocked' }))]);
    const e = errorOf(await collect(h.provider.stream(MODEL, request(), live())));
    expect(e).toMatchObject({ kind: 'provider', code: 'Unavailable' });
  });
});

describe('an install token owned by the injected fetch', () => {
  function withoutToken() {
    const sent: FetchInit[] = [];
    const r = create(
      { origin: 'http://localhost:8787', personaVersion: '0.2.0' },
      {
        fetch: async (_url, init) => {
          sent.push(init);
          return Promise.resolve(response(HAPPY));
        },
        session: () => ({
          sessionId: SessionId.parse('019aef3c-7a10-7cc2-8a3e-000000000001'),
          sessionStartedAt: EpochMs.parse(NOW),
        }),
        newTurnId: () => FRESH[0],
      },
    );
    if (!r.ok) throw new Error('factory');
    return { provider: r.value, sent };
  }

  test('SG-RELAY-045 with no installToken dependency the request goes out, and the adapter sets no Authorization header', async () => {
    const { provider, sent } = withoutToken();
    const evs = await collect(provider.stream(MODEL, request(), live()));
    expect(evs.at(-1)?.type).toBe('finish');
    expect(sent).toHaveLength(1);
    expect(Object.keys(sent[0]?.headers ?? {}).map((k) => k.toLowerCase())).not.toContain('authorization');
  });
});
