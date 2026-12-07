/**
 * M0 spike S1 (dev only): one /v1/turn through the relay under `wrangler dev`, read as a stream with
 * `expo/fetch` (the WinterCG fetch whose body is a ReadableStream on Android and iOS). Pass = the response is
 * text/event-stream, frames arrive incrementally (more than one read), every `data:` payload decodes with the
 * contracts schema, and the stream ends with `done`. Timing is wall clock on the device; no content is kept
 * beyond frame types and character counts. Owner: O (M0 spike); W3 keeps or deletes it.
 */
import { fetch } from 'expo/fetch';
import {
  INSTALL_TOKEN_HEADER,
  INSTALL_TOKEN_SCHEME,
  RELAY_DEV_INSTALL_TOKEN_PATH,
  SseFrame,
} from '@slowglass/contracts';
import { fromPromise, parseJsonAt } from '@slowglass/core';
import * as z from 'zod';
import { ms, type SpikeReport, type SseSpikeOptions } from '../../../shared/lib/dev-spikes';

/** A UUIDv7 from the wall clock plus Math.random (spike only: ids need uniqueness, not secrecy). */
function uuid7(now: number): string {
  const hex = (n: number, w: number): string => Math.floor(n).toString(16).padStart(w, '0').slice(-w);
  const t = hex(now, 12);
  const rnd = (w: number): string => hex(Math.random() * 16 ** w, w);
  return `${t.slice(0, 8)}-${t.slice(8)}-7${rnd(3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${rnd(3)}-${rnd(12)}`;
}

function body(text: string, now: number): string {
  return JSON.stringify({
    route: 'dev.local',
    personaVersion: '0.2.0',
    sessionId: uuid7(now - 1000),
    sessionStartedAt: now - 1000,
    messages: [{ role: 'user', parts: [{ type: 'text', text }] }],
    clientTurnId: uuid7(now),
    step: 1,
    recipients: [],
  });
}

const SSE_SEP = '\n\n';

/** Frame counters for one stream (a class: it owns and mutates only its own fields). */
class Tally {
  reads = 0;
  firstFrameMs = Number.NaN;
  readonly types: string[] = [];
  chars = 0;
  invalid = 0;
  private readonly t0: number;

  constructor(t0: number) {
    this.t0 = t0;
  }

  consume(block: string): void {
    if (!block.startsWith('data: ')) return;
    const f = parseJsonAt(SseFrame, block.slice(6), 'sse');
    if (!f.ok) {
      this.invalid += 1;
      return;
    }
    if (this.types.length === 0) this.firstFrameMs = performance.now() - this.t0;
    if (this.types.at(-1) !== f.value.type) this.types.push(f.value.type);
    if (f.value.type === 'delta') this.chars += f.value.text.length;
  }

  async drain(stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const r = await reader.read();
      if (r.done) break;
      this.reads += 1;
      buf += dec.decode(r.value, { stream: true });
      let cut = buf.indexOf(SSE_SEP);
      while (cut >= 0) {
        this.consume(buf.slice(0, cut));
        buf = buf.slice(cut + 2);
        cut = buf.indexOf(SSE_SEP);
      }
    }
  }
}

const DevToken = z.object({ token: z.string().min(16).max(1024) });

/**
 * A dev install token from the relay's dev-only route (SPEC-005 SG-RELAY-038). The route answers only on a
 * loopback host, so the emulator must reach `wrangler dev` through `adb reverse` (origin http://localhost:<port>),
 * not through 10.0.2.2. Empty when it cannot be minted: the turn then fails with 401 and the spike reports it.
 */
async function devAuthorization(origin: string): Promise<Readonly<Record<string, string>>> {
  const res = await fromPromise(
    async () => (await fetch(`${origin}${RELAY_DEV_INSTALL_TOKEN_PATH}`, { method: 'POST' })).text(),
    () => 'fetch-failed' as const,
  );
  const parsed = res.ok ? parseJsonAt(DevToken, res.value, 'http') : res;
  return parsed.ok ? { [INSTALL_TOKEN_HEADER]: `${INSTALL_TOKEN_SCHEME} ${parsed.value.token}` } : {};
}

export async function runSseSpike(o: SseSpikeOptions): Promise<SpikeReport> {
  const auth = await devAuthorization(o.origin);
  const t0 = performance.now();
  const res = await fromPromise(
    () =>
      fetch(`${o.origin}/v1/turn`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...auth },
        body: body(o.text, Date.now()),
      }),
    (e) => (e instanceof Error ? e.message.slice(0, 80) : 'fetch-failed'),
  );
  if (!res.ok) return { id: 'S1', pass: false, lines: [`fetch failed: ${res.error}`] };
  const headersMs = performance.now() - t0;
  const ctype = res.value.headers.get('content-type') ?? '';
  const tally = new Tally(t0);
  const stream = res.value.body;
  if (stream !== null) await tally.drain(stream);
  const totalMs = performance.now() - t0;
  const pass =
    res.value.status === 200 &&
    ctype.includes('text/event-stream') &&
    tally.reads > 1 &&
    tally.invalid === 0 &&
    tally.types.at(-1) === 'done';
  return {
    id: 'S1',
    pass,
    lines: [
      `HTTP ${String(res.value.status)} · ${ctype} · headers ${ms(headersMs)}`,
      `first frame ${ms(tally.firstFrameMs)} · total ${ms(totalMs)} · reads ${String(tally.reads)}`,
      `frames ${tally.types.join(' → ')} · ${String(tally.chars)} chars · invalid ${String(tally.invalid)}`,
    ],
  };
}
