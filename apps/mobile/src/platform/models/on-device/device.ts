/**
 * Can this phone run the configured model? Pure: decided from DeviceFacts read once by the composition
 * root. The answer drives both the provider (DeviceModelUnavailable, so the router falls back and the
 * letter is kept) and the settings copy that says so kindly.
 * @complexity time O(abis) space O(1)
 */
import type { DeviceFacts, OnDeviceConfig } from './config';

/** Headroom on top of the file when it is downloaded: the partial file plus the verified copy's margin. */
const DISK_HEADROOM = 1.1;

export type DeviceVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'flag-off' | 'unsupported-abi' | 'not-enough-memory' };

export type DiskVerdict = { readonly ok: true } | { readonly ok: false; readonly needBytes: number };

/** Whether the model may run here at all (independent of whether it is downloaded). */
export function checkDevice(cfg: OnDeviceConfig, facts: DeviceFacts): DeviceVerdict {
  if (!cfg.enabled) return { ok: false, reason: 'flag-off' };
  if (!facts.abis.includes(cfg.requiredAbi)) return { ok: false, reason: 'unsupported-abi' };
  if (facts.totalRamBytes < cfg.model.minRamBytes) return { ok: false, reason: 'not-enough-memory' };
  return { ok: true };
}

/** Whether there is room to download the rest of the file. */
export function checkDisk(cfg: OnDeviceConfig, facts: DeviceFacts, haveBytes: number): DiskVerdict {
  const needBytes = Math.ceil((cfg.model.bytes - haveBytes) * DISK_HEADROOM);
  return facts.freeDiskBytes >= needBytes ? { ok: true } : { ok: false, needBytes };
}
