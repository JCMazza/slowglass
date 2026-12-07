/**
 * Deterministic fakes for tests and benches (STANDARDS §10, §16). Importable only from tests
 * (dependency-cruiser `testing-only-from-tests`).
 */
import { EpochMs } from '@slowglass/contracts';
import type { Clock, Random } from '../ports/clock';
import type { AbortSignalLike } from '../ports/abort';
import type { IdGen } from '../ports/idgen';
import type { Logger, LogRecord, LogSink } from '../ports/logger';
import type { AppError, Defect } from '../errors/taxonomy';

export interface FakeClock extends Clock {
  advance(ms: number): void;
  set(at: number): void;
}

export function createFakeClock(startMs = 1_765_000_000_000): FakeClock {
  let at = startMs;
  let mono = 0;
  return {
    now: () => EpochMs.parse(at),
    monotonicMs: () => mono,
    advance(ms) {
      at += ms;
      mono += ms;
    },
    set(next) {
      at = next;
    },
  };
}

/** mulberry32: tiny, fast, deterministic. Not cryptographic. */
export function createSeededRandom(seed: number): Random {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  return {
    next,
    bytes(n) {
      const out = new Uint8Array(n);
      for (let i = 0; i < n; i++) out[i] = Math.floor(next() * 256);
      return out;
    },
  };
}

const hex = (bytes: Uint8Array): string => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Deterministic, valid, time-ordered UUIDv7s from a clock and a seeded random source. */
export function createFakeIdGen(clock: Clock, random: Random): IdGen {
  return {
    uuidv7() {
      const ms = clock.now().toString(16).padStart(12, '0').slice(-12);
      const r = hex(random.bytes(10));
      const variant = ((parseInt(r.slice(3, 4), 16) & 0x3) | 0x8).toString(16);
      return `${ms.slice(0, 8)}-${ms.slice(8, 12)}-7${r.slice(0, 3)}-${variant}${r.slice(4, 7)}-${r.slice(7, 19)}`;
    },
  };
}

export interface MemorySink extends LogSink {
  readonly records: readonly LogRecord[];
  clear(): void;
}

export function createMemorySink(): MemorySink {
  const records: LogRecord[] = [];
  return {
    records,
    write(rec) {
      records.push(rec);
    },
    clear() {
      records.length = 0;
    },
  };
}

/** A logger over any sink with the production record shape (kind + code only for errors). */
export function createTestLogger(sink: LogSink, clock: Clock): Logger {
  const at = (): number => clock.now();
  return {
    debug: (event, attrs) => {
      sink.write({ level: 'debug', at: at(), event, attrs });
    },
    info: (event, attrs) => {
      sink.write({ level: 'info', at: at(), event, attrs });
    },
    warn: (event, attrs) => {
      sink.write({ level: 'warn', at: at(), event, attrs });
    },
    error: (e: AppError | Defect) => {
      if ('kind' in e)
        sink.write({ level: 'error', at: at(), kind: e.kind, code: 'code' in e ? e.code : e.reason });
      else sink.write({ level: 'error', at: at(), kind: 'defect', code: 'Defect' });
    },
  };
}

export interface FakeAbort {
  readonly signal: AbortSignalLike;
  abort(): void;
}

/** A runtime-neutral abort handle (no DOM lib needed); listeners fire once, in registration order. */
export function createFakeAbort(): FakeAbort {
  const listeners = new Set<() => void>();
  const state = { aborted: false };
  const signal: AbortSignalLike = {
    get aborted() {
      return state.aborted;
    },
    addEventListener: (_type, listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
  };
  return {
    signal,
    abort() {
      if (state.aborted) return;
      state.aborted = true;
      for (const l of [...listeners]) l();
      listeners.clear();
    },
  };
}
