/**
 * First-run model download: resumable, Wi-Fi first, checksummed, observable.
 * - Resumable: bytes land in `<key>.part`; a restart asks the server for the rest (HTTP Range) and appends.
 * - Wi-Fi first: on a cellular or unknown network it waits (`waiting-for-wifi`) unless the person said yes
 *   to mobile data for this download.
 * - Checksum: the whole file is hashed (SHA-256, natively) before it is renamed to `<key>.gguf`; a
 *   mismatch deletes the partial file, so a bad download is never loaded.
 * - Observable: `subscribe` / `getSnapshot` fit React's useSyncExternalStore (use-model-download.ts).
 * Boundary file: the one try/catch around the native file and network calls lives here.
 * @complexity time O(file) for the hash (native); O(1) per progress tick; space O(listeners)
 */
import type { DeviceFacts, OnDeviceConfig } from './config';
import { checkDevice, checkDisk } from './device';

export type NetworkKind = 'wifi' | 'cellular' | 'none' | 'unknown';

export interface DownloadFs {
  /** Size of the file, or 0 when it does not exist. */
  size(path: string): Promise<number>;
  sha256(path: string): Promise<string>;
  move(from: string, to: string): Promise<void>;
  remove(path: string): Promise<void>;
}

export interface RangeRequest {
  readonly url: string;
  readonly path: string;
  /** Append from this byte (the partial file's size). */
  readonly fromByte: number;
  readonly signal: AbortSignal;
  /** Total bytes now on disk for this file. */
  readonly onProgress: (bytesOnDisk: number) => void;
}

export interface DownloadDeps {
  readonly fs: DownloadFs;
  /** Resolves when the body is fully written or the signal aborts; rejects on a network failure. */
  readonly fetchRange: (req: RangeRequest) => Promise<void>;
  readonly network: () => Promise<NetworkKind>;
  readonly device: () => Promise<DeviceFacts>;
  /** App-private directory for model files (not backed up, not shared). */
  readonly dir: string;
}

export type FailReason = 'no-space' | 'checksum' | 'network' | 'storage' | 'unsupported';

export type DownloadState =
  | { readonly phase: 'absent' }
  | { readonly phase: 'waiting-for-wifi'; readonly doneBytes: number; readonly totalBytes: number }
  | { readonly phase: 'downloading'; readonly doneBytes: number; readonly totalBytes: number }
  | { readonly phase: 'paused'; readonly doneBytes: number; readonly totalBytes: number }
  | { readonly phase: 'verifying'; readonly totalBytes: number }
  | { readonly phase: 'ready'; readonly path: string }
  | {
      readonly phase: 'failed';
      readonly reason: FailReason;
      readonly doneBytes: number;
      readonly totalBytes: number;
    };

export interface StartOptions {
  /** The person agreed to use mobile data for this download. */
  readonly allowCellular: boolean;
}

/** Emit progress at most once per this fraction of the file (keeps re-renders to ~200 per download). */
const PROGRESS_STEP = 0.005;

export class ModelDownload {
  private state: DownloadState = { phase: 'absent' };
  private readonly listeners = new Set<() => void>();
  private ac: AbortController | null = null;
  /** The start() in flight; concurrent callers share it, so two transfers never append to one file. */
  private inflight: Promise<DownloadState> | null = null;
  /** Bumped by pause() and remove(): continuations of an older run never overwrite newer state. */
  private epoch = 0;
  private lastEmitted = 0;

  private readonly cfg: OnDeviceConfig;
  private readonly deps: DownloadDeps;

  constructor(cfg: OnDeviceConfig, deps: DownloadDeps) {
    this.cfg = cfg;
    this.deps = deps;
  }

  get finalPath(): string {
    return `${this.deps.dir}/${this.cfg.model.modelKey}.gguf`;
  }

  private get partPath(): string {
    return `${this.deps.dir}/${this.cfg.model.modelKey}.part`;
  }

  private get total(): number {
    return this.cfg.model.bytes;
  }

  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  readonly getSnapshot = (): DownloadState => this.state;

  private set(next: DownloadState): void {
    this.state = next;
    for (const fn of this.listeners) {
      try {
        fn();
      } catch {
        // a broken listener must not stop the download or the other listeners
      }
    }
  }

  /** Sets state only if no pause()/remove() happened since `epoch` was read. */
  private settle(epoch: number, s: DownloadState): DownloadState {
    if (epoch === this.epoch) this.set(s);
    return this.state;
  }

  /** The verified file's path, or null. This is the provider's ModelLocator. */
  readonly locate = async (): Promise<string | null> => {
    const size = await this.deps.fs.size(this.finalPath).catch(() => 0);
    return size === this.total ? this.finalPath : null;
  };

  /** Reads what is already on disk. Call once at start-up; it never downloads. */
  async init(): Promise<DownloadState> {
    const epoch = this.epoch;
    if ((await this.locate()) !== null) return this.settle(epoch, { phase: 'ready', path: this.finalPath });
    const done = await this.deps.fs.size(this.partPath).catch(() => 0);
    if (done > 0) return this.settle(epoch, { phase: 'paused', doneBytes: done, totalBytes: this.total });
    return this.state;
  }

  /** Starts or resumes. Never rejects. Concurrent calls share one run. */
  start(opts: StartOptions): Promise<DownloadState> {
    if (this.state.phase === 'ready') return Promise.resolve(this.state);
    this.inflight ??= this.begin(this.epoch, opts).finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async begin(epoch: number, opts: StartOptions): Promise<DownloadState> {
    const facts = await this.deps.device().catch(() => null);
    const done = await this.deps.fs.size(this.partPath).catch(() => 0);
    const base = { doneBytes: done, totalBytes: this.total };
    if (facts === null) return this.settle(epoch, { phase: 'failed', reason: 'unsupported', ...base });
    const blocked = await this.blocker(facts, done, opts);
    if (blocked !== null) return this.settle(epoch, blocked);
    if (epoch !== this.epoch) return this.state;
    return this.run(epoch, done);
  }

  /** Why a download cannot start now, or null when it can. */
  private async blocker(facts: DeviceFacts, done: number, opts: StartOptions): Promise<DownloadState | null> {
    const base = { doneBytes: done, totalBytes: this.total };
    // Capability is checked whatever the flag says: a phone that can never run the model never downloads it.
    if (!checkDevice({ ...this.cfg, enabled: true }, facts).ok)
      return { phase: 'failed', reason: 'unsupported', ...base };
    if (!checkDisk(this.cfg, facts, done).ok) return { phase: 'failed', reason: 'no-space', ...base };
    const net = await this.deps.network().catch((): NetworkKind => 'unknown');
    if (net === 'none') return { phase: 'paused', ...base };
    if (net !== 'wifi' && !opts.allowCellular) return { phase: 'waiting-for-wifi', ...base };
    return null;
  }

  private progress(epoch: number): (bytes: number) => void {
    return (bytes) => {
      if (epoch !== this.epoch) return;
      if (bytes < this.total && bytes - this.lastEmitted < this.total * PROGRESS_STEP) return;
      this.lastEmitted = bytes;
      this.set({ phase: 'downloading', doneBytes: bytes, totalBytes: this.total });
    };
  }

  private async run(epoch: number, done: number): Promise<DownloadState> {
    const ac = new AbortController();
    this.ac = ac;
    this.lastEmitted = done;
    this.set({ phase: 'downloading', doneBytes: done, totalBytes: this.total });
    try {
      const req = { url: this.cfg.model.url, path: this.partPath, fromByte: done, signal: ac.signal };
      await this.deps.fetchRange({ ...req, onProgress: this.progress(epoch) });
    } catch {
      // the network dropped or the server refused: keep the partial file, report it, never throw
    } finally {
      if (this.ac === ac) this.ac = null;
    }
    const have = await this.deps.fs.size(this.partPath).catch(() => 0);
    const base = { doneBytes: have, totalBytes: this.total };
    if (ac.signal.aborted) return this.settle(epoch, { phase: 'paused', ...base });
    if (have !== this.total) return this.settle(epoch, { phase: 'failed', reason: 'network', ...base });
    return this.verify(epoch);
  }

  private async verify(epoch: number): Promise<DownloadState> {
    this.settle(epoch, { phase: 'verifying', totalBytes: this.total });
    const hash = await this.deps.fs.sha256(this.partPath).catch(() => '');
    if (epoch !== this.epoch) return this.state;
    if (hash !== this.cfg.model.sha256) {
      await this.deps.fs.remove(this.partPath).catch(() => undefined);
      return this.settle(epoch, {
        phase: 'failed',
        reason: 'checksum',
        doneBytes: 0,
        totalBytes: this.total,
      });
    }
    const moved = await this.deps.fs.move(this.partPath, this.finalPath).then(
      () => true,
      () => false,
    );
    if (!moved) {
      return this.settle(epoch, {
        phase: 'failed',
        reason: 'storage',
        doneBytes: this.total,
        totalBytes: this.total,
      });
    }
    return this.settle(epoch, { phase: 'ready', path: this.finalPath });
  }

  /** Stops the transfer and keeps the partial file for a later resume. */
  async pause(): Promise<DownloadState> {
    const running = this.inflight;
    this.ac?.abort();
    await running;
    return this.state;
  }

  /** Deletes the model (and any partial file) from the phone, after any running transfer has stopped. */
  async remove(): Promise<DownloadState> {
    this.epoch += 1;
    const running = this.inflight;
    this.ac?.abort();
    await running;
    await this.deps.fs.remove(this.partPath).catch(() => undefined);
    await this.deps.fs.remove(this.finalPath).catch(() => undefined);
    this.set({ phase: 'absent' });
    return this.state;
  }
}
