/**
 * `on-device` model adapter (device; owner W3). Runs a small instruct model on the phone through llama.cpp
 * (llama.rn), with a first-run download that is resumable, Wi-Fi first and checksummed. OFF by default:
 * `OnDeviceConfig.enabled` is the flag (docs/research/08-on-device-llm.md). This file imports no native
 * code; the composition root passes `native: loadLlamaRn` (a dynamic import), so llama.rn loads only when
 * a local turn actually runs.
 */
import { ok, parseAt, type ModelProviderFactory } from '@slowglass/core';
import { OnDeviceConfig, type OnDeviceDeps } from './config';
import type { NativeLlm } from './engine';
import { createOnDeviceProvider } from './provider';

export {
  OnDeviceConfig,
  OnDeviceModel,
  type DeviceFacts,
  type ModelLocator,
  type OnDeviceDeps,
} from './config';
export { checkDevice, checkDisk, type DeviceVerdict } from './device';
export type {
  ChatTurn,
  CompletionInput,
  NativeCompletion,
  NativeLlm,
  NativeSession,
  NativeStop,
} from './engine';
export {
  ModelDownload,
  type DownloadDeps,
  type DownloadFs,
  type DownloadState,
  type FailReason,
  type NetworkKind,
  type RangeRequest,
} from './download';
export { useModelDownload, progressPercent } from './use-model-download';
export {
  createOnDeviceProvider,
  onDeviceCaps,
  ON_DEVICE_PROVIDER_ID,
  type OnDeviceProvider,
} from './provider';
export { GEMMA3_4B_Q40, ON_DEVICE_DEFAULTS, QWEN35_4B_Q4KM } from './models';

export const create: ModelProviderFactory<OnDeviceDeps> = (cfg, deps) => {
  const r = parseAt(OnDeviceConfig, cfg, 'env');
  return r.ok ? ok(createOnDeviceProvider(r.value, deps)) : r;
};

/**
 * The llama.rn binding, loaded on first use (a dynamic import, so the native library stays out of app
 * start-up and tests). The composition root passes this as `OnDeviceDeps.native`.
 */
export const loadLlamaRn = (): Promise<NativeLlm> => import('./native-llama').then((m) => m.llamaRn);
