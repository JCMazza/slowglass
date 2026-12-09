/**
 * Pinned on-device model files (docs/research/08-on-device-llm.md §4–5). Each entry pins a Hugging Face
 * revision and the file's SHA-256 (the LFS oid), so a changed upload is never loaded. Weights are fetched on
 * first run, never bundled in the APK. Adding or swapping a model is a new entry plus an eval-lock record.
 */
import type { OnDeviceConfig, OnDeviceModel } from './config';

const GB = 1024 ** 3;
const hf = (repo: string, rev: string, file: string): string =>
  `https://huggingface.co/${repo}/resolve/${rev}/${file}`;

/** Recommended: best safety and grounding in the bake-off among phone-sized models; Apache-2.0 weights. */
export const QWEN35_4B_Q4KM: OnDeviceModel = {
  modelKey: 'qwen3-5-4b-q4km',
  providerModelId: 'Qwen3.5-4B-Q4_K_M.gguf',
  url: hf('unsloth/Qwen3.5-4B-GGUF', 'e87f176479d0855a907a41277aca2f8ee7a09523', 'Qwen3.5-4B-Q4_K_M.gguf'),
  sha256: '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4',
  bytes: 2_740_937_888,
  minRamBytes: 8 * GB,
  contextTokens: 4096,
  maxOutputTokens: 256,
  gpuLayers: 0,
  temperature: 0.3,
};

/** Runner-up: Gemma Terms of Use (prohibited-use policy must be passed on). Q4_0 so Adreno OpenCL can offload it. */
export const GEMMA3_4B_Q40: OnDeviceModel = {
  modelKey: 'gemma-3-4b-q40',
  providerModelId: 'gemma-3-4b-it-Q4_0.gguf',
  url: hf(
    'unsloth/gemma-3-4b-it-GGUF',
    '5a3566e716d80f709ed7b79817eaf7733d2a1fce',
    'gemma-3-4b-it-Q4_0.gguf',
  ),
  sha256: 'a3aa2db653fc95923d76e5d9039861d56f10dfb3c906afe6bcf8f72340ef2cbf',
  bytes: 2_370_065_536,
  minRamBytes: 8 * GB,
  contextTokens: 4096,
  maxOutputTokens: 256,
  gpuLayers: 0,
  temperature: 0.3,
};

/** The flag is off: nothing downloads or runs until the device eval gate passes. */
export const ON_DEVICE_DEFAULTS: OnDeviceConfig = {
  enabled: false,
  requiredAbi: 'arm64-v8a',
  model: QWEN35_4B_Q4KM,
};
