/**
 * Sentry native defaults (STANDARDS §8.1 R9, privacy spec D6 / SG-TEL-003/006). O-owned config plugin.
 *
 * Telemetry is OFF until the user opts in, so nothing may initialise Sentry natively at app start:
 * - Android: `io.sentry.auto-init=false` stops sentry-android's content provider from starting the SDK
 *   on its own; `io.sentry.send-default-pii=false` keeps PII off if a manifest DSN is ever added.
 * - We deliberately do NOT use `@sentry/react-native/expo` with `useNativeInit` (it starts the native
 *   SDK before JS, i.e. before consent). JS init happens in platform/telemetry after consent, with
 *   `sendDefaultPii:false`, no screenshots/view hierarchy/replay/logs and a `beforeSend` that drops `user`.
 *
 * Deferred (W6 telemetry slice, before Sentry is ever enabled): native `BeforeSendCallback` (Android) and
 * Cocoa `beforeSend` that drop `user`/installation id and scrub exception.value/message, plus the
 * `sentry-envelope.e2e` test. Until then the consent gate keeps the SDK uninitialised.
 */
import { AndroidConfig, withAndroidManifest, type ConfigPlugin } from 'expo/config-plugins';

export const SENTRY_META = {
  'io.sentry.auto-init': 'false',
  'io.sentry.send-default-pii': 'false',
} as const;

const withSentryPrivacy: ConfigPlugin = (config) =>
  withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    for (const [name, value] of Object.entries(SENTRY_META)) {
      AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, name, value);
    }
    return cfg;
  });

export default withSentryPrivacy;
