/**
 * Expo app config (O-owned, frozen after M0; 06 §11.3). Native-affecting changes need a new store build;
 * the native dependency list freezes on Dec 14. Expo SDK 58 / React Native 0.88 (New Architecture only).
 *
 * Privacy-relevant settings live in the local config plugins (./plugins): Android backup rules
 * (include-only files/backup/), iOS backup exclusion + file protection class C, Sentry native defaults.
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';
import withAndroidBackupRules from './plugins/with-android-backup-rules.ts';
import withAndroidLocalRelay, {
  wantsLocalRelay,
  withoutAndroidLocalRelay,
} from './plugins/with-android-local-relay.ts';
import withAndroidShortNativePaths from './plugins/with-android-short-native-paths.ts';
import withIosDataProtection from './plugins/with-ios-data-protection.ts';
import withSentryPrivacy from './plugins/with-sentry-privacy.ts';

const BUNDLE_ID = 'com.jcmazza.slowglass';
/** Read at config time only (not a secret). 'production' switches the App Attest environment. */
const isProduction = process.env['APP_ENV'] === 'production';
/**
 * Non-production builds reach `wrangler dev` on the host (`pnpm --filter @slowglass/relay dev:local`, local
 * Ollama, no spend) through `adb reverse tcp:8799 tcp:8799`, so the origin is loopback. Clear-text HTTP is a
 * debug-build allowance; a local release APK needs `SLOWGLASS_LOCAL_RELAY=1` at prebuild (loopback-only
 * network security config, plugins/with-android-local-relay.ts). Not a secret. Read through
 * src/config/app-config.ts.
 */
const DEV_RELAY_ORIGIN = 'http://127.0.0.1:8799';
/** Read at config time only (not a secret). Throws when combined with APP_ENV=production. */
const localRelay = wantsLocalRelay(process.env);
/** TODO(founder): the production relay origin, once the relay is deployed on its own domain ("ready"). */
const PRODUCTION_RELAY_ORIGIN: string | null = null;

/** Package config plugins (each listed module ships an app.plugin.js). Local plugins wrap the result below. */
const PLUGINS: NonNullable<ExpoConfig['plugins']> = [
  'expo-router',
  ['expo-sqlite', { useSQLCipher: true, enableFTS: true, withSQLiteVecExtension: false }],
  // Our own backup rules replace expo-secure-store's (which would back up every other shared pref).
  ['expo-secure-store', { configureAndroidBackup: false }],
  [
    'expo-build-properties',
    {
      // react-native-executorch: Android 8.0+ (minSdk 26) and iOS 17.0+.
      android: {
        minSdkVersion: 26,
        // expo-gl ships no keep rules; R8 strips GLView's constructor and the live Hollis crashes on home.
        extraProguardRules: '-keep class expo.modules.gl.** { *; }',
      },
      ios: { deploymentTarget: '17.0' },
    },
  ],
  [
    'expo-local-authentication',
    { faceIDPermission: 'Slowglass can use Face ID to lock the app. Your data never leaves the phone.' },
  ],
  [
    'expo-calendar',
    {
      // Visit Brief only adds events; it never reads the user's calendar on iOS.
      writeOnlyAccess: true,
      writeOnlyCalendarPermission: 'Slowglass adds the appointments you choose to your calendar.',
      remindersPermission: false,
    },
  ],
  ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
  'expo-notifications',
  'expo-background-task',
  'expo-localization',
  'react-native-quick-crypto',
];

export default ({ config }: ConfigContext): ExpoConfig => {
  const base: ExpoConfig = {
    ...config,
    name: 'Slowglass',
    slug: 'slowglass',
    scheme: 'slowglass',
    version: '0.0.1',
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    // Fingerprint of the native layer: an OTA update only reaches binaries with the same native surface.
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
      // The first check waits until S2 has disclosed it (M0 brief); the app calls checkForUpdateAsync itself.
      // The EAS Update URL is added when the founder creates the (free) EAS project.
      checkAutomatically: 'NEVER',
    },
    ios: {
      bundleIdentifier: BUNDLE_ID,
      supportsTablet: false,
      entitlements: {
        'com.apple.developer.devicecheck.appattest-environment': isProduction ? 'production' : 'development',
        'com.apple.developer.declared-age-range': true,
      },
    },
    android: {
      package: BUNDLE_ID,
      // Backup stays on but include-only (files/backup/, empty until backup.os is granted): see the plugin.
      allowBackup: true,
      // Explicit list: without it prebuild adds Expo's defaults (overlay, external storage).
      permissions: ['android.permission.INTERNET', 'android.permission.VIBRATE'],
      // No exact-alarm "use" permission (Play policy reserves it for alarm/clock apps), no microphone,
      // no overlay, no shared storage. `tools:node="remove"` also strips them from library manifests.
      blockedPermissions: [
        'android.permission.USE_EXACT_ALARM',
        'android.permission.RECORD_AUDIO',
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
      ],
    },
    experiments: {
      typedRoutes: true,
    },
    extra: {
      ...config.extra,
      // null → the app builds no relay link and the Pane uses its on-device practice reply (never a crash).
      relayOrigin: isProduction ? PRODUCTION_RELAY_ORIGIN : DEV_RELAY_ORIGIN,
    },
    plugins: PLUGINS,
  };
  // Local plugins run after the package plugins above, so their manifest/entitlement edits win.
  const withLocal = localRelay ? withAndroidLocalRelay(base) : withoutAndroidLocalRelay(base);
  return withAndroidShortNativePaths(
    withSentryPrivacy(withIosDataProtection(withAndroidBackupRules(withLocal))),
  );
};
