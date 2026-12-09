/**
 * Holds the one loaded model per app session. Loading takes seconds and ~1–3 GB, so it happens on the
 * first turn and is kept until `release()`. A load failure (out of memory, unreadable file) is remembered
 * for the path, so every later turn falls back at once instead of retrying a load that will fail again.
 * Boundary file: the native load is the one call that may throw here.
 * @complexity O(1) per get after the first load
 */
import type { OnDeviceConfig } from './config';
import type { NativeLlm, NativeSession } from './engine';

export class SessionHolder {
  private readonly cfg: OnDeviceConfig;
  private readonly native: () => Promise<NativeLlm>;
  private loading: Promise<NativeSession | null> | null = null;
  private path: string | null = null;
  private failedPath: string | null = null;

  constructor(cfg: OnDeviceConfig, native: () => Promise<NativeLlm>) {
    this.cfg = cfg;
    this.native = native;
  }

  /** The loaded session for this verified file, or null when it cannot be loaded on this phone. */
  async get(path: string): Promise<NativeSession | null> {
    if (path === this.failedPath) return null;
    if (this.loading !== null && path === this.path) return this.loading;
    await this.release();
    this.path = path;
    this.loading = this.load(path);
    return this.loading;
  }

  private async load(path: string): Promise<NativeSession | null> {
    try {
      const llm = await this.native();
      const { contextTokens, gpuLayers } = this.cfg.model;
      return await llm.load({ modelPath: path, contextTokens, gpuLayers });
    } catch {
      this.failedPath = path;
      this.loading = null;
      return null;
    }
  }

  async release(): Promise<void> {
    const pending = this.loading;
    this.loading = null;
    this.path = null;
    const session = await pending;
    await session?.release().catch(() => undefined);
  }
}
