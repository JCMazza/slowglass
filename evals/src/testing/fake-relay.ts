/** Test doubles: an in-memory relay that streams SSE frames in awkward chunk sizes. */
import { ok } from '../lib/result';
import type { HttpPort, HttpRequest } from '../relay/http';

export const sse = (frames: readonly unknown[]): string =>
  frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join('');

export const meta = (modelKey = 'fixture'): Record<string, unknown> => ({
  type: 'meta',
  turnId: '019aef3c-7a10-7cc2-9a3e-000000000001',
  step: 1,
  servedBy: { modelKey, serverFallback: false },
  lease: 'aaaaaaaaaaaaaaaaaaaa',
  stepsLeft: 3,
});
export const delta = (text: string): Record<string, unknown> => ({ type: 'delta', text });
export const crisisFrame = { type: 'safety', level: 'crisis', source: 'relay-l0', showCrisisCard: true };
export const done = { type: 'done', finishReason: 'stop', contSig: 'bbbbbbbbbbbbbbbbbbbb' };
export const usage = { type: 'usage', input: 1, output: 1, cacheRead: 0, cacheWrite: 0 };

export interface FakeRelay {
  readonly http: HttpPort;
  readonly requests: HttpRequest[];
  aborted: number;
}

/**
 * `reply(body)` returns the SSE text for one request; it is streamed in 7-character chunks so frames
 * straddle chunk boundaries.
 */
export function fakeRelay(reply: (body: string) => string, status = 200): FakeRelay {
  const state: FakeRelay = {
    requests: [],
    aborted: 0,
    http: async (req) => {
      state.requests.push(req);
      req.signal.addEventListener('abort', () => {
        state.aborted++;
      });
      const text = reply(req.body);
      let i = 0;
      return ok({
        status,
        read: async () => {
          if (req.signal.aborted || i >= text.length) return ok(null);
          const chunk = text.slice(i, i + 7);
          i += 7;
          return ok(chunk);
        },
      });
    },
  };
  return state;
}

/** The user text of the last message in a turn request body. */
export function lastUserText(body: string): string {
  const parsed = JSON.parse(body) as { messages: { parts: { text: string }[] }[] };
  return parsed.messages.at(-1)?.parts[0]?.text ?? '';
}
