/**
 * On-device model allowlist (O-owned; 06 §4.5). Empty in v1: no v1 route needs an on-device model, and
 * each on-device adapter is a native dependency that ships in a later store build. A new entry needs an
 * adapter folder, an eval-lock record and a flagged rollout (06 §4.6).
 */
import type { ProviderModel } from '@slowglass/core';

export const DEVICE_MODELS: readonly ProviderModel[] = [];
