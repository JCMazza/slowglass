/**
 * Test-only fakes for the on-device adapter: a fake NativeLlm that "generates" scripted tokens on timers,
 * honours stop(), and records what it was asked; a fake file system and range fetcher for the download
 * manager. Imported only by *.test.ts files in this folder; no native code, no network.
 */
import { ModelKey, RouteId, TurnId, type Message } from '@slowglass/contracts';
import type { CallContext, ModelEvent, ModelRequest } from '@slowglass/core';
import {
  createFakeAbort,
  createFakeClock,
  createMemorySink,
  createTestLogger,
} from '@slowglass/core/testing';
import type { DeviceFacts, OnDeviceConfig, OnDeviceDeps } from '../config';
import type { DownloadDeps, NetworkKind, RangeRequest } from '../download';
import type { CompletionInput, LoadOptions, NativeCompletion, NativeLlm, NativeSession } from '../engine';

export const GB = 1024 ** 3;
export const MODEL = ModelKey.parse('test-model-q4');
const TURN = TurnId.parse('019aef3c-7a10-7cc2-9a3e-0000000000b1');
const SHA = 'a'.repeat(64);

export const config = (over: Partial<OnDeviceConfig> = {}): OnDeviceConfig => ({
  enabled: true,
  requiredAbi: 'arm64-v8a',
  model: {
    modelKey: MODEL,
    providerModelId: 'test-model-q4.gguf',
    url: 'https://example.test/models/test-model-q4.gguf',
    sha256: SHA,
    bytes: 1000,
    minRamBytes: 6 * GB,
    contextTokens: 4096,
    maxOutputTokens: 256,
    gpuLayers: 0,
    temperature: 0.3,
  },
  ...over,
});

export const PHONE: DeviceFacts = {
  totalRamBytes: 8 * GB,
  abis: ['arm64-v8a', 'armeabi-v7a'],
  freeDiskBytes: 10 * GB,
};

const clock = createFakeClock();
export const makeCtx = (signal: CallContext['signal'], deadlineMs = 5000): CallContext => ({
  signal,
  deadlineMs,
  clock,
  log: createTestLogger(createMemorySink(), clock),
  consent: [],
});
export const live = (): CallContext => makeCtx(createFakeAbort().signal);

export const userMsg = (text: string): Message => ({ role: 'user', parts: [{ type: 'text', text }] });

export const request = (over: Partial<ModelRequest> = {}): ModelRequest => ({
  system: [],
  messages: [userMsg('Good evening.')],
  maxOutputTokens: 512,
  meta: {
    route: RouteId.parse('chat.everyday'),
    sensitivity: 'user-content',
    turnId: TURN,
    background: false,
  },
  ...over,
});

interface FakeScript {
  readonly tokens: readonly string[];
  /** Milliseconds between tokens (real timers; keep small). */
  readonly gapMs?: number;
  readonly stoppedBy?: NativeCompletion['stoppedBy'];
  /** Reject after this many tokens (a native failure mid-reply). */
  readonly failAfter?: number;
}

/** A NativeLlm whose sessions replay `script` and record every call. */
class FakeNative implements NativeLlm {
  readonly loads: LoadOptions[] = [];
  readonly inputs: CompletionInput[] = [];
  stops = 0;
  releases = 0;
  failLoad = false;
  script: FakeScript = { tokens: ['Good ', 'evening.'] };

  async load(opts: LoadOptions): Promise<NativeSession> {
    this.loads.push(opts);
    if (this.failLoad) throw new Error('out of memory');
    const st = { stopped: false };
    const isStopped = (): boolean => st.stopped;
    return {
      complete: async (input, onToken) => {
        this.inputs.push(input);
        st.stopped = false;
        const { tokens, gapMs = 1, stoppedBy = 'eos', failAfter } = this.script;
        for (const [i, t] of tokens.entries()) {
          if (isStopped()) return { promptTokens: 40, outputTokens: i, stoppedBy: 'stopped' };
          if (failAfter === i) throw new Error('native failure');
          await new Promise((r) => setTimeout(r, gapMs));
          if (!isStopped()) onToken(t);
        }
        return {
          promptTokens: 40,
          outputTokens: tokens.length,
          stoppedBy: isStopped() ? 'stopped' : stoppedBy,
        };
      },
      stop: async () => {
        this.stops += 1;
        st.stopped = true;
      },
      release: async () => {
        this.releases += 1;
      },
    };
  }
}

export function harness(opts: { cfg?: OnDeviceConfig; facts?: DeviceFacts; path?: string | null } = {}) {
  const native = new FakeNative();
  const deps: OnDeviceDeps = {
    native: async () => native,
    device: async () => opts.facts ?? PHONE,
    modelPath: async () => (opts.path === undefined ? '/data/models/test-model-q4.gguf' : opts.path),
    persona: () => [{ id: 'persona.core', text: 'You are Hollis.', stability: 'frozen' }],
  };
  return { native, deps, cfg: opts.cfg ?? config() };
}

export async function collect(it: AsyncIterable<ModelEvent>): Promise<ModelEvent[]> {
  const out: ModelEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}

export const terminal = (evs: readonly ModelEvent[]): string | null => {
  const last = evs.at(-1);
  if (last?.type === 'finish') return `finish:${last.reason}`;
  if (last?.type !== 'error') return null;
  return last.error.kind === 'cancelled' ? 'cancelled' : last.error.code;
};

/** An in-memory file system plus a range fetcher that serves `body` from a byte offset. */
export function fakeDownloadDeps(o: {
  body: number;
  network?: NetworkKind;
  hash?: string;
  failAt?: number;
  facts?: DeviceFacts;
}) {
  const files = new Map<string, number>();
  const ranges: { fromByte: number }[] = [];
  const net: { kind: NetworkKind } = { kind: o.network ?? 'wifi' };
  const deps: DownloadDeps = {
    dir: '/data/models',
    device: async () => o.facts ?? PHONE,
    network: async () => net.kind,
    fs: {
      size: async (p) => files.get(p) ?? 0,
      sha256: async () => o.hash ?? SHA,
      move: async (from, to) => {
        files.set(to, files.get(from) ?? 0);
        files.delete(from);
      },
      remove: async (p) => {
        files.delete(p);
      },
    },
    fetchRange: async (req: RangeRequest) => {
      ranges.push({ fromByte: req.fromByte });
      for (let b = req.fromByte; b < o.body; b += 100) {
        if (req.signal.aborted) return;
        if (o.failAt !== undefined && b >= o.failAt) throw new Error('connection reset');
        const next = Math.min(o.body, b + 100);
        files.set(req.path, next);
        req.onProgress(next);
        await Promise.resolve();
      }
    },
  };
  return { deps, files, ranges, net };
}
