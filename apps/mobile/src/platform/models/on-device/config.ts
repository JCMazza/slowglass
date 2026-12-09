/**
 * Config and injected dependencies of the `on-device` model adapter. The composition root supplies them;
 * nothing here imports native code, so the generated adapter manifest stays safe to load in tests and at
 * start-up. The adapter is OFF unless `enabled` is true (docs/research/08-on-device-llm.md: behind a flag
 * until the device evals pass).
 */
import * as z from 'zod';
import type { SystemSegment } from '@slowglass/core';
import type { NativeLlm } from './engine';

const Sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);

/** One downloadable model file. Pinned by URL and checksum: a changed file is a new entry. */
export const OnDeviceModel = z.strictObject({
  /** The ModelKey the router uses, e.g. `gemma-3-4b-q4`. */
  modelKey: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),
  /** Shown in logs and `start` events only (no user content). */
  providerModelId: z.string().min(1).max(128),
  /** HTTPS only; a pinned revision, never `main`. */
  url: z.url({ protocol: /^https$/ }),
  sha256: Sha256Hex,
  bytes: z.int().positive(),
  /** Below this much total RAM the model is not offered (weights + KV cache + the app). */
  minRamBytes: z.int().positive(),
  contextTokens: z.int().min(1024).max(32_768),
  maxOutputTokens: z.int().min(16).max(2048),
  gpuLayers: z.int().min(0).max(999),
  temperature: z.number().min(0).max(2),
});
export type OnDeviceModel = z.infer<typeof OnDeviceModel>;

export const OnDeviceConfig = z.strictObject({
  /** The feature flag. False in every build until the device eval gate passes. */
  enabled: z.boolean(),
  model: OnDeviceModel,
  /** Only arm64 builds of llama.cpp are shipped. */
  requiredAbi: z.literal('arm64-v8a'),
});
export type OnDeviceConfig = z.infer<typeof OnDeviceConfig>;

/** What the device reports about itself, read once per app session. */
export interface DeviceFacts {
  readonly totalRamBytes: number;
  readonly abis: readonly string[];
  readonly freeDiskBytes: number;
}

/** Where the verified model file lives once downloaded, or null when it is not on the phone (yet). */
export type ModelLocator = () => Promise<string | null>;

export interface OnDeviceDeps {
  /** The runtime binding; loaded lazily by the composition root so tests never touch native code. */
  readonly native: () => Promise<NativeLlm>;
  readonly device: () => Promise<DeviceFacts>;
  readonly modelPath: ModelLocator;
  /**
   * The persona's frozen segments for the on-device profile. On the cloud path the relay adds them
   * (06 §5.6); here nothing else will, so the adapter puts them first in the system turn.
   */
  readonly persona: () => readonly SystemSegment[];
}
