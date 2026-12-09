/**
 * Build-time app settings the composition root reads (O-owned). They come from `extra` in app.config.ts and
 * are validated here, at the trust boundary, before anything uses them. Nothing in this file is a secret:
 * the relay origin is public and the app holds no API key.
 *
 * Non-production builds talk to `wrangler dev` on the host through `adb reverse tcp:8799 tcp:8799`, so the
 * origin is loopback (`http://127.0.0.1:8799`). Android allows clear-text HTTP in debug builds; a local
 * release APK needs `SLOWGLASS_LOCAL_RELAY=1` at prebuild (loopback only). A production build has no origin
 * until the founder deploys the relay; the Pane then uses its on-device practice reply instead of failing.
 */
import * as z from 'zod';
import { parseAt, type Result, type ValidationError } from '@slowglass/core';

/** The persona artifact this build speaks (relay/src/persona); the relay rejects an unknown version. */
export const PERSONA_VERSION = '0.2.0';

const Extra = z.object({
  /** Relay origin without a path, or null when this build has none. */
  relayOrigin: z.url({ protocol: /^https?$/ }).nullable(),
});

export interface AppConfig {
  readonly relayOrigin: string | null;
  readonly personaVersion: string;
}

/** `extra` is `Constants.expoConfig?.extra`: unknown until parsed. @complexity time O(1) space O(1) */
export function readAppConfig(extra: unknown): Result<AppConfig, ValidationError> {
  const r = parseAt(Extra, extra, 'env');
  return r.ok
    ? { ok: true, value: { relayOrigin: r.value.relayOrigin, personaVersion: PERSONA_VERSION } }
    : r;
}

/** What a build runs with when its `extra` is missing or malformed: no relay, never a crash at start-up. */
export const NO_RELAY: AppConfig = { relayOrigin: null, personaVersion: PERSONA_VERSION };
