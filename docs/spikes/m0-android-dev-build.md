# M0: Android dev build on the emulator (Windows 11)

Date: 2026-12-07. Branch `ws/m0-scaffold`. Result: **PASS**. The local debug dev build installs and launches.
The Bench, the dev gallery and the route error boundary render. SQLCipher answers on the device.

## Setup (free tools only)

| Piece        | Version / location                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| Expo SDK     | 58.1.1 (React Native 0.88.1, React 19.3.0, New Architecture only)                                       |
| JDK          | Temurin 17.0.21.1 at `C:\Users\jchri\tools\jdk-17` (the user `JAVA_HOME` points at a missing Android Studio JBR) |
| Android SDK  | `%LOCALAPPDATA%\Android\Sdk`: platform 35, emulator 34.2.16, CMake 3.22.1 (ninja 1.10.2); Gradle fetched NDK 27.1, build-tools/platform 37 |
| AVD          | `slowglass_api35`: API 35 Google Play x86_64, 4 GB RAM, WHPX acceleration                              |
| Build        | `gradlew app:assembleDebug -PreactNativeArchitectures=x86_64` with JDK 17. No EAS, no store accounts.  |

Reproduce:

```sh
cd apps/mobile && npx expo prebuild -p android --no-install
cd android && JAVA_HOME=C:/Users/jchri/tools/jdk-17 ./gradlew.bat app:assembleDebug -PreactNativeArchitectures=x86_64
adb install -r app/build/outputs/apk/debug/app-debug.apk
cd .. && npx expo start --dev-client      # then: adb reverse tcp:8081 tcp:8081
```

A cold native build takes about 25 minutes. Most of that is ExecuTorch, Skia, Reanimated/Worklets, Nitro and quick-crypto.

## What was checked on the emulator

| Check                                   | Evidence                                   | Result |
| --------------------------------------- | ------------------------------------------ | ------ |
| The app launches and the Bench renders. The crisis line sits outside every boundary. | `m0-android-bench.png` | PASS |
| Dev gallery, first run: SQLCipher 4.17.0 community, schema v1, 1 migration applied. Fabric is on. | `m0-android-dev-gallery.png` | PASS |
| Dev gallery, warm start (force-stop and relaunch): same key, schema v1, 0 applied. | `m0-android-dev-gallery-warm.png` | PASS |
| The route ErrorBoundary catches a render error and shows the fogged glass. The 988 line stays. | `m0-android-route-boundary.png` | PASS |
| The DB on disk is ciphertext: `files/SQLite/slowglass.db` has no `SQLite format 3` header. Neither the DB nor its WAL contains `key_version`. | `run-as` pull, grep | PASS |
| Packaged manifest: no `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM` or `RECORD_AUDIO`. Backup rules point at `@xml/slowglass_*`. Sentry `auto-init` and `send-default-pii` are false. | `processDebugManifestForPackage` | PASS |

Spike 2 (SQLCipher) is covered on the device only for "open and migrate". The wrong-key and
missing-cipher paths are covered by `packages/storage/src/bootstrap.test.ts` and the driver tests. A
device-level wrong-key run is still open: it needs a dev-only "rekey with a bad key" action, owned by W2.

## Windows build problems and fixes

All three problems come from Windows' 260-character path limit (MAX_PATH). It collides with pnpm's
isolated layout (`node_modules/.pnpm/<name>/node_modules/<name>`) and with the NDK's ninja 1.10.2, which has no
long-path support. Linux and macOS (CI, EAS) are not affected. Each fix lives in an O-owned plugin or a root config:

1. **`build.ninja` still dirty after 100 tries** (expo-sqlite). Prefab paths under `<lib>/android/.cxx` were
   too long. Fix: `plugins/with-android-short-native-paths.ts` stages every CMake build under
   `%LOCALAPPDATA%/sg-cxx/<module>`, on Windows hosts only. The app's own staging folder is set inline in
   `app/build.gradle`: react-native's root plugin evaluates `:app` before the body of the root build.gradle.
2. **`mkdir(...)`: No such file / Filename longer than 260 characters** (eight libraries, then the app's
   autolinked codegen). Objects compiled from sources outside the CMake tree embed the absolute source path.
   Expo raises `CMAKE_OBJECT_PATH_MAX` to 1024 by default, so CMake never shortens those paths. Fix: the
   plugin sets Expo's `expo.android.cmakeObjectPathMax=240`, so CMake hashes the long part.
3. **Codegen source at 271 characters** (react-native-blob-util). Fix: `virtualStoreDirMaxLength: 40` in
   `pnpm-workspace.yaml`, which shortens every `.pnpm` folder name by 20 characters. There is no lockfile change.

Not used: Expo's other knob, `android.cmakeVersion` with a newer CMake, needs the machine-wide
`LongPathsEnabled` registry setting. A `subst` drive or moving the repo would also work, but needs the founder's hands.

Two more things to know:

- `pnpm install` must not run while a Gradle or Kotlin daemon, or a vitest-spawned workerd/esbuild, holds files
  in `node_modules`. Stop them first (`gradlew --stop`).
- pnpm's side-effects cache can restore an ExecuTorch postinstall that was built with the default backends.
  Rerun `node scripts/download-libs.js` with `INIT_CWD` set to the repo root, or check that
  `rne-build-config.json` shows only XNNPACK and Core ML.

## Manifest notes for the privacy and launch review (not blocking M0)

- `READ_CALENDAR` is declared by the expo-calendar plugin even with `writeOnlyAccess` (that option is iOS only).
- expo-notifications brings the ShortcutBadger launcher-badge permissions.
- The debug build adds `SYSTEM_ALERT_WINDOW` (dev overlay) plus expo-dev-client's local-network permissions.
  Audit the release manifest before the first AAB.
