/**
 * Test-only fakes for the device relay adapter: a fake fetch that streams hand-written relay SSE in small
 * chunks. Imported only by *.test.ts files in this folder; no network.
 */
import { EpochMs, ModelKey, RouteId, SessionId, TurnId, type SseFrame } from '@slowglass/contracts';
import {
  parseJsonAt,
  type CallContext,
  type ModelEvent,
  type ModelProvider,
  type ModelRequest,
  type ModelStreamError,
} from '@slowglass/core';
import {
  createFakeAbort,
  createFakeClock,
  createMemorySink,
  createTestLogger,
} from '@slowglass/core/testing';
import * as z from 'zod';
import { create, type FetchInit, type FetchLike, type FetchResponseLike } from '../index';

export const TURN = TurnId.parse('019aef3c-7a10-7cc2-9a3e-0000000000a1');
/** The ids `newTurnId` hands out, in order (a restarted turn gets the first). */
export const FRESH = [
  TurnId.parse('019aef3c-7a10-7cc2-9a3e-0000000000f1'),
  TurnId.parse('019aef3c-7a10-7cc2-9a3e-0000000000f2'),
] as const;
// Built at runtime so secret scanners never see a token-shaped literal (it is a test fake, not a credential).
export const TOKEN = ['fake', 'install', 'token', 'for', 'tests'].join('-');
export const MODEL = ModelKey.parse('relay');
export const LEASE = 'bGVhc2UtdG9rZW4tc2lnbmVkLWJ5LXJlbGF5';
export const SIG = 'Y29udGludWF0aW9uLXNpZw';
const clock = createFakeClock();

export const makeCtx = (signal: CallContext['signal'], deadlineMs = 5000): CallContext => ({
  signal,
  deadlineMs,
  clock,
  log: createTestLogger(createMemorySink(), clock),
  consent: [],
});
export const live = (): CallContext => makeCtx(createFakeAbort().signal);

export const request = (over: Partial<ModelRequest> = {}): ModelRequest => ({
  system: [],
  messages: [{ role: 'user', parts: [{ type: 'text', text: 'Good evening.' }] }],
  maxOutputTokens: 512,
  meta: { route: RouteId.parse('chat.everyday'), sensitivity: 'none', turnId: TURN, background: false },
  ...over,
});

export const meta = (step: number, modelKey = 'claude-haiku'): SseFrame => ({
  type: 'meta',
  turnId: TURN,
  step,
  servedBy: { modelKey: ModelKey.parse(modelKey), serverFallback: false },
  lease: LEASE,
  stepsLeft: 3,
});

export const sse = (frames: readonly (SseFrame | string)[]): string =>
  frames.map((f) => (typeof f === 'string' ? f : `data: ${JSON.stringify(f)}\n\n`)).join('');

export const HAPPY = sse([
  meta(1),
  { type: 'delta', text: 'Good evening. ' },
  ': hb\n\n',
  { type: 'safety', level: 'crisis', source: 'relay-l2', showCrisisCard: true },
  'data: {"type":"sparkle","x":1}\n\n',
  { type: 'delta', text: 'The lamps are lit.' },
  { type: 'usage', input: 900, output: 9, cacheRead: 800, cacheWrite: 0 },
  { type: 'quota', seq: 4, receipt: 'cmVjZWlwdC10b2tlbi0wMDE' },
  { type: 'done', finishReason: 'stop', contSig: SIG },
]);

export interface ResponseOpts {
  readonly status?: number;
  /** The body fails (connection reset) after its bytes instead of closing. */
  readonly error?: boolean;
  readonly headers?: Readonly<Record<string, string>>;
}

/** A streaming response delivered in 5-byte chunks (exercises the incremental splitter). */
export function response(body: string, opts: ResponseOpts = {}): FetchResponseLike {
  const bytes = new TextEncoder().encode(body);
  const state = { at: 0 };
  const stream = new ReadableStream<Uint8Array>({
    pull(c) {
      if (state.at < bytes.length) {
        c.enqueue(bytes.slice(state.at, state.at + 5));
        state.at += 5;
      } else if (opts.error === true) c.error(new TypeError('connection reset'));
      else c.close();
    },
  });
  const headers = new Map(Object.entries(opts.headers ?? {}));
  return {
    status: opts.status ?? 200,
    headers: { get: (k) => headers.get(k) ?? null },
    body: stream,
    text: async () => Promise.resolve(body),
  };
}

export interface Harness {
  readonly provider: ModelProvider;
  readonly sent: FetchInit[];
  readonly observed: SseFrame[];
  /** How many fresh turn ids the provider has drawn. */
  readonly freshDrawn: () => number;
}

export type Reply = (init: FetchInit) => Promise<FetchResponseLike>;

export interface HarnessOpts {
  /** The install token the app holds; null = none yet. */
  readonly token?: string | null;
}

/** A provider whose n-th fetch gets the n-th reply (the last one repeats). */
export function harness(replies: readonly Reply[], opts: HarnessOpts = {}): Harness {
  const sent: FetchInit[] = [];
  const observed: SseFrame[] = [];
  const fresh = { n: 0 };
  const fetch: FetchLike = async (_url, init) => {
    sent.push(init);
    if (init.signal.aborted) throw new DOMException('aborted', 'AbortError');
    const reply = replies[Math.min(sent.length - 1, replies.length - 1)];
    if (reply === undefined) throw new TypeError('no reply');
    return reply(init);
  };
  const r = create(
    { origin: 'http://10.0.2.2:8793', personaVersion: '0.2.0' },
    {
      fetch,
      session: () => ({
        sessionId: SessionId.parse('019aef3c-7a10-7cc2-8a3e-000000000001'),
        sessionStartedAt: EpochMs.parse(1_765_000_000_000),
      }),
      installToken: () => (opts.token === undefined ? TOKEN : opts.token),
      newTurnId: () => {
        const id = FRESH[fresh.n];
        fresh.n += 1;
        if (id === undefined) throw new Error('more fresh turn ids drawn than the test allows');
        return id;
      },
      observe: (_t, f) => {
        observed.push(f);
      },
    },
  );
  if (!r.ok) throw new Error('factory');
  return { provider: r.value, sent, observed, freshDrawn: () => fresh.n };
}

export const ok =
  (body: string, opts?: ResponseOpts): Reply =>
  async () =>
    Promise.resolve(response(body, opts));

/** The relay's 409 restart signal (SPEC-005 SG-RELAY-031/032): kind and code only. */
export const restartSignal = (code: 'DuplicateTurn' | 'LeaseExpired'): Reply =>
  ok(JSON.stringify({ kind: 'provider', code }), { status: 409 });

export async function collect(it: AsyncIterable<ModelEvent>): Promise<ModelEvent[]> {
  const out: ModelEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}

export function sentBody(init: FetchInit | undefined): Readonly<Record<string, unknown>> {
  const r = parseJsonAt(z.record(z.string(), z.unknown()), init?.body ?? '{}', 'http');
  return r.ok ? r.value : {};
}

export function errorOf(evs: readonly ModelEvent[]): ModelStreamError | null {
  const last = evs.at(-1);
  return last?.type === 'error' ? last.error : null;
}
