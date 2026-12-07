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
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { EpochMs, InstallId, ModelKey, RouteId, TurnId, type SseFrame } from '@slowglass/contracts';
import type { CallContext, Clock, ModelEvent, ModelRequest } from '@slowglass/core';
import { createMemorySink, createTestLogger } from '@slowglass/core/testing';
import { PERSONA_VERSION } from '../config/app-config';
import {
  createMemoryInstallTokenStore,
  type InstallTokenStore,
  type StoredInstallToken,
} from '../platform/attest/index';
import type { RelayLink } from '../shared/lib/index';
import { createRelayLink, type RelayFetch } from './relay-link';
import { createUuid7IdGen } from './uuid7-idgen';

const PORT = 8799;
const HOST = '127.0.0.1';
const ORIGIN = `http://${HOST}:${String(PORT)}`;
const RELAY_DIR = resolve(__dirname, '../../../../relay');
const START_TIMEOUT_MS = 120_000;
const STOP_TIMEOUT_MS = 20_000;
const TTL_MS = 24 * 3_600_000;

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** True when something accepts TCP connections on the port. */
function listening(): Promise<boolean> {
  return new Promise((done) => {
    const socket = createConnection({ host: HOST, port: PORT });
    const finish = (open: boolean): void => {
      socket.destroy();
      done(open);
    };
    socket.setTimeout(1000, () => {
      finish(false);
    });
    socket.once('connect', () => {
      finish(true);
    });
    socket.once('error', () => {
      finish(false);
    });
  });
}

async function until(check: () => Promise<boolean>, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await sleep(250);
  }
  return false;
}

/**
 * A streaming HTTP client over `node:http` in the shape the relay link takes (`expo/fetch` on the phone):
 * the body arrives chunk by chunk as a ReadableStream, and `text()` drains it.
 */
const nodeFetch: RelayFetch = (url, init) =>
  new Promise((done, fail) => {
    const req = httpRequest(
      url,
      { method: init.method, headers: { ...init.headers }, ...(init.signal ? { signal: init.signal } : {}) },
      (res) => {
        const body = new ReadableStream<Uint8Array>({
          start(c) {
            res.on('data', (chunk: Buffer) => {
              c.enqueue(new Uint8Array(chunk));
            });
            res.on('end', () => {
              c.close();
            });
            res.on('error', (e) => {
              c.error(e);
            });
          },
          cancel() {
            res.destroy();
          },
        });
        const text = async (): Promise<string> => {
          const reader = body.getReader();
          const decoder = new TextDecoder();
          let out = '';
          for (;;) {
            const r = await reader.read();
            if (r.done) return out + decoder.decode();
            out += decoder.decode(r.value, { stream: true });
          }
        };
        const header = (name: string): string | null => {
          const v = res.headers[name.toLowerCase()];
          return typeof v === 'string' ? v : (v?.join(', ') ?? null);
        };
        done({ status: res.statusCode ?? 0, headers: { get: header }, body, text });
      },
    );
    req.on('error', fail);
    req.end(init.body);
  });

const healthy = async (): Promise<boolean> => {
  try {
    const res = await nodeFetch(`${ORIGIN}/v1/health`, { method: 'GET', headers: {} });
    await res.text();
    return res.status === 200;
  } catch {
    return false;
  }
};

/** Stops wrangler and its workerd child: the whole process tree, on Windows and on POSIX. */
function stopTree(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  else process.kill(-child.pid, 'SIGTERM');
}

interface Relay {
  readonly child: ChildProcess;
  readonly stateDir: string;
  readonly output: string[];
}

function startRelay(): Relay {
  const wrangler = join(
    dirname(require.resolve('wrangler/package.json', { paths: [RELAY_DIR] })),
    'bin/wrangler.js',
  );
  const stateDir = mkdtempSync(join(tmpdir(), 'sg-relay-live-'));
  const args = ['dev', '--var', 'LLM_MODE:fixture', '--port', String(PORT), '--ip', HOST];
  const child = spawn(
    process.execPath,
    [wrangler, ...args, '--persist-to', stateDir, '--show-interactive-dev-session=false'],
    {
      cwd: RELAY_DIR,
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true', FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    },
  );
  const output: string[] = [];
  const keep = (chunk: Buffer): void => {
    output.push(chunk.toString('utf8'));
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  return { child, stateDir, output };
}

/** Every request the device made, as method, path and status: never a header, a token or a body. */
interface Seen {
  readonly call: string;
  readonly status: number;
}

function recordingFetch(seen: Seen[]): RelayFetch {
  return async (url, init) => {
    const res = await nodeFetch(url, init);
    seen.push({ call: `${init.method} ${new URL(url).pathname}`, status: res.status });
    return res;
  };
}

/** The device clock, with an offset the test moves to make the held pass "nearly due". */
function offsetClock(): Clock & { skip(ms: number): void } {
  const state = { offset: 0 };
  return {
    now: () => EpochMs.parse(Date.now() + state.offset),
    monotonicMs: () => performance.now(),
    skip(ms) {
      state.offset += ms;
    },
  };
}

interface Device {
  readonly link: RelayLink;
  readonly seen: Seen[];
  readonly frames: SseFrame[];
  readonly clock: ReturnType<typeof offsetClock>;
  readonly tokens: InstallTokenStore;
  say(text: string, over?: Partial<ModelRequest> & { readonly turnId?: TurnId }): Promise<Reply>;
  newTurnId(): TurnId;
}

interface Reply {
  readonly events: readonly ModelEvent[];
  readonly text: string;
  readonly turnId: TurnId;
}

let counter = 0;
/** Unique, non-secret bytes for ids (ids need uniqueness here, not secrecy). */
const testBytes = (n: number): Uint8Array => {
  counter += 1;
  const out = new Uint8Array(n);
  const seed = `${String(Date.now())}-${String(counter)}-${String(process.pid)}`;
  for (let i = 0; i < n; i++) out[i] = (seed.charCodeAt(i % seed.length) * 31 + i * 17 + counter * 7) & 0xff;
  return out;
};

function device(
  tokens: InstallTokenStore = createMemoryInstallTokenStore(),
  clock: ReturnType<typeof offsetClock> = offsetClock(),
): Device {
  const idGen = createUuid7IdGen({ now: () => EpochMs.parse(Date.now()) }, testBytes);
  const seen: Seen[] = [];
  const frames: SseFrame[] = [];
  const built = createRelayLink({
    origin: ORIGIN,
    personaVersion: PERSONA_VERSION,
    fetch: recordingFetch(seen),
    tokens,
    clock,
    idGen,
    model: ModelKey.parse('relay'),
  });
  if (!built.ok) throw new Error('the relay link did not build');
  const link = built.value;
  link.onFrame((_turnId, f) => frames.push(f));
  const newTurnId = (): TurnId => TurnId.parse(idGen.uuidv7());
  const ctx = (): CallContext => ({
    signal: new AbortController().signal,
    deadlineMs: 30_000,
    clock,
    log: createTestLogger(createMemorySink(), clock),
    consent: [],
  });
  const say: Device['say'] = async (text, over = {}) => {
    const { turnId = newTurnId(), ...rest } = over;
    const req: ModelRequest = {
      system: [],
      messages: [{ role: 'user', parts: [{ type: 'text', text }] }],
      maxOutputTokens: 512,
      meta: { route: RouteId.parse('chat.everyday'), sensitivity: 'none', turnId, background: false },
      ...rest,
    };
    const events: ModelEvent[] = [];
    for await (const e of link.provider.stream(link.model, req, ctx())) events.push(e);
    const reply = events.map((e) => (e.type === 'text_delta' ? e.text : '')).join('');
    return { events, text: reply, turnId };
  };
  return { link, seen, frames, clock, tokens, say, newTurnId };
}

const calls = (seen: readonly Seen[], from = 0): string[] =>
  seen.slice(from).map((s) => `${s.call} ${String(s.status)}`);
const last = (r: Reply): string => {
  const e = r.events.at(-1);
  if (e?.type !== 'error') return e?.type ?? 'nothing';
  return e.error.kind === 'cancelled' ? 'cancelled' : `${e.error.kind}/${e.error.code}`;
};
const held = async (tokens: InstallTokenStore): Promise<StoredInstallToken | null> => {
  const r = await tokens.load();
  return r.ok ? r.value : null;
};

describe('LIVE: the relay link against wrangler dev (fixture mode)', () => {
  let relay: Relay | null = null;
  const phone = device();
  const first: { reply: Reply | null } = { reply: null };

  beforeAll(async () => {
    // Never talk to a server this test did not start.
    if (await listening()) throw new Error(`port ${String(PORT)} is already in use; stop that process first`);
    relay = startRelay();
    if (!(await until(healthy, START_TIMEOUT_MS)))
      throw new Error(`the relay did not start:\n${relay.output.join('').slice(-2000)}`);
  }, START_TIMEOUT_MS + 10_000);

  afterAll(async () => {
    if (relay === null) return;
    stopTree(relay.child);
    const free = await until(async () => !(await listening()), STOP_TIMEOUT_MS);
    try {
      // workerd can hold its SQLite files for a moment after it exits (Windows); a leftover temp folder
      // holds fixture-mode state only and is not worth failing the run for.
      rmSync(relay.stateDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    } catch {
      // left for the OS temp cleaner
    }
    if (!free) throw new Error(`port ${String(PORT)} is still in use after stopping the relay`);
  }, STOP_TIMEOUT_MS + 10_000);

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
