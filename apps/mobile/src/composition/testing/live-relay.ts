/**
 * Shared harness for the LIVE relay checks (`*.live.test.ts`; not part of `pnpm verify`). It starts the real
 * relay under `wrangler dev` on 127.0.0.1:8799 and drives the app's own relay link against it over
 * `node:http` (under the jest-expo preset the global `fetch` is Expo's native stub, so it cannot reach a
 * real server). Free and local only: fixture mode or the local Ollama model, never a key or a paid call.
 * The port must be free before a run and is checked free after it.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { EpochMs, ModelKey, RouteId, TurnId, type SseFrame } from '@slowglass/contracts';
import type { CallContext, Clock, ModelEvent, ModelRequest } from '@slowglass/core';
import { createMemorySink, createTestLogger } from '@slowglass/core/testing';
import { PERSONA_VERSION } from '../../config/app-config';
import {
  createMemoryInstallTokenStore,
  type InstallTokenStore,
  type StoredInstallToken,
} from '../../platform/attest/index';
import type { RelayLink } from '../../shared/lib/index';
import { createRelayLink, type RelayFetch } from '../relay-link';
import { createUuid7IdGen } from '../uuid7-idgen';

const PORT = 8799;
const HOST = '127.0.0.1';
const ORIGIN = `http://${HOST}:${String(PORT)}`;
const RELAY_DIR = resolve(__dirname, '../../../../../relay');
const START_TIMEOUT_MS = 120_000;
const STOP_TIMEOUT_MS = 20_000;
/** The install pass lifetime the relay grants (SPEC-006). */
export const TTL_MS = 24 * 3_600_000;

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

/** Starts `wrangler dev` for the relay on 127.0.0.1:8799 with these `--var NAME:value` overrides. */
function startRelay(vars: readonly string[]): Relay {
  // The relay's own wrangler (a relay devDependency; pnpm links it into relay/node_modules).
  const wrangler = join(RELAY_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const stateDir = mkdtempSync(join(tmpdir(), 'sg-relay-live-'));
  const args = ['dev', ...vars.flatMap((v) => ['--var', v]), '--port', String(PORT), '--ip', HOST];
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

type SayOptions = Partial<ModelRequest> & { readonly turnId?: TurnId; readonly deadlineMs?: number };

interface Device {
  readonly link: RelayLink;
  readonly seen: Seen[];
  readonly frames: SseFrame[];
  readonly clock: ReturnType<typeof offsetClock>;
  readonly tokens: InstallTokenStore;
  say(text: string, over?: SayOptions): Promise<Reply>;
  newTurnId(): TurnId;
}

export interface Reply {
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

export function device(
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
  const ctx = (deadlineMs: number): CallContext => ({
    signal: new AbortController().signal,
    deadlineMs,
    clock,
    log: createTestLogger(createMemorySink(), clock),
    consent: [],
  });
  const say: Device['say'] = async (text, over = {}) => {
    const { turnId = newTurnId(), deadlineMs = 30_000, ...rest } = over;
    const req: ModelRequest = {
      system: [],
      messages: [{ role: 'user', parts: [{ type: 'text', text }] }],
      maxOutputTokens: 512,
      meta: { route: RouteId.parse('chat.everyday'), sensitivity: 'none', turnId, background: false },
      ...rest,
    };
    const events: ModelEvent[] = [];
    for await (const e of link.provider.stream(link.model, req, ctx(deadlineMs))) events.push(e);
    const reply = events.map((e) => (e.type === 'text_delta' ? e.text : '')).join('');
    return { events, text: reply, turnId };
  };
  return { link, seen, frames, clock, tokens, say, newTurnId };
}

export const calls = (seen: readonly Seen[], from = 0): string[] =>
  seen.slice(from).map((s) => `${s.call} ${String(s.status)}`);
export const last = (r: Reply): string => {
  const e = r.events.at(-1);
  if (e?.type !== 'error') return e?.type ?? 'nothing';
  return e.error.kind === 'cancelled' ? 'cancelled' : `${e.error.kind}/${e.error.code}`;
};
export const held = async (tokens: InstallTokenStore): Promise<StoredInstallToken | null> => {
  const r = await tokens.load();
  return r.ok ? r.value : null;
};

/**
 * Registers beforeAll/afterAll that start the relay with `vars` and stop it (the whole process tree), then
 * check the port is free again. Never talks to a server it did not start.
 */
export function useLiveRelay(vars: readonly string[]): void {
  let relay: Relay | null = null;
  beforeAll(async () => {
    if (await listening()) throw new Error(`port ${String(PORT)} is already in use; stop that process first`);
    relay = startRelay(vars);
    if (!(await until(healthy, START_TIMEOUT_MS)))
      throw new Error(`the relay did not start:
${relay.output.join('').slice(-2000)}`);
  }, START_TIMEOUT_MS + 10_000);

  afterAll(async () => {
    if (relay === null) return;
    stopTree(relay.child);
    const free = await until(async () => !(await listening()), STOP_TIMEOUT_MS);
    try {
      // workerd can hold its SQLite files for a moment after it exits (Windows); a leftover temp folder
      // holds dev-mode admission state only (no letters) and is not worth failing the run for.
      rmSync(relay.stateDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    } catch {
      // left for the OS temp cleaner
    }
    if (!free) throw new Error(`port ${String(PORT)} is still in use after stopping the relay`);
  }, STOP_TIMEOUT_MS + 10_000);
}
