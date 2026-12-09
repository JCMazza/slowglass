/**
 * Keep Android native build paths under Windows' 260-character limit (MAX_PATH). O-owned config plugin.
 *
 * pnpm's isolated layout puts libraries at node_modules/.pnpm/<name_hash>/node_modules/<name>, and the NDK's
 * bundled ninja (CMake 3.22.1) has no long-path support. Two failures were seen in M0, with two fixes:
 *
 * 1. Prefab paths under `<lib>/android/.cxx/...` passed 260 characters, so ninja failed with "manifest
 *    'build.ninja' still dirty after 100 tries" (expo-sqlite). Fix, Windows hosts only: stage every CMake
 *    build (each library and the app) under %LOCALAPPDATA%/sg-cxx/<module>. The app's own staging folder
 *    (android/app/.cxx) was still too deep for the codegen objects it compiles for every library.
 * 2. Objects built from sources outside the CMake tree embed the source's absolute path
 *    (CMakeFiles/<t>.dir/C_/Users/.../node_modules/.pnpm/...). Expo's root-project plugin raises
 *    CMAKE_OBJECT_PATH_MAX to 1024 for every module, so CMake never shortens them. Fix: set Expo's own
 *    `expo.android.cmakeObjectPathMax` property to 240, so CMake hashes the long middle part of those
 *    object paths instead. On Linux/macOS (CI, EAS) this only changes object file names, never outputs.
 *
 * 3. (2026-12-09) Even with both fixes, the app's codegen objects for react-native-gesture-handler passed 260
 *    characters, and ninja 1.10 cannot open them. Fix, when prebuild runs on Windows only: set Expo's
 *    `android.cmakeVersion` property to CMake 3.31.6, whose ninja 1.12 supports long paths. That needs the
 *    Windows LongPathsEnabled registry setting and `cmake;3.31.6` from sdkmanager on the build machine.
 *    Prebuild on Linux/macOS (CI, EAS) leaves the property unset, so AGP's default CMake is used there.
 */
import {
  type AndroidConfig,
  withAppBuildGradle,
  withGradleProperties,
  withProjectBuildGradle,
  type ConfigPlugin,
} from 'expo/config-plugins';

const MARKER = '// @slowglass short-native-paths';
export const OBJECT_PATH_MAX_PROPERTY = 'expo.android.cmakeObjectPathMax';
/** Under 260 (MAX_PATH includes the terminator), with room for ninja's temp suffixes. */
export const OBJECT_PATH_MAX = '240';

export const CMAKE_VERSION_PROPERTY = 'android.cmakeVersion';
/** CMake whose bundled ninja (1.12) handles paths over 260 characters on Windows (fix 3 above). */
export const WINDOWS_CMAKE_VERSION = '3.31.6';

const IS_WINDOWS = "System.getProperty('os.name').toLowerCase().contains('windows')";
const CXX_ROOT = "new File(System.getenv('LOCALAPPDATA') ?: System.getProperty('java.io.tmpdir'), 'sg-cxx')";

/** Root build.gradle: every Android library (evaluated after the root body). */
export const SHORT_CXX_GRADLE = `
${MARKER}
// Windows MAX_PATH: stage CMake builds under %LOCALAPPDATA%/sg-cxx/<module> (plugins/with-android-short-native-paths.ts).
if (${IS_WINDOWS}) {
  def cxxRoot = ${CXX_ROOT}
  subprojects { sub ->
    sub.plugins.withId('com.android.library') {
      sub.android.externalNativeBuild.cmake.buildStagingDirectory = new File(cxxRoot, sub.name)
    }
  }
}
`;

/** app/build.gradle: :app is evaluated before the root body (react-native's root plugin), so it is inline. */
export const APP_SHORT_CXX_GRADLE = `    ${MARKER}
    if (${IS_WINDOWS}) {
        externalNativeBuild { cmake { buildStagingDirectory = new File(${CXX_ROOT}, 'app') } }
    }
`;

/** Idempotent append to the root build.gradle (Groovy). */
export function appendShortCxx(contents: string): string {
  return contents.includes(MARKER) ? contents : `${contents.trimEnd()}\n${SHORT_CXX_GRADLE}`;
}

/** Idempotent insert at the top of app/build.gradle's android block; throws if the template changed. */
export function insertAppShortCxx(contents: string): string {
  if (contents.includes(MARKER)) return contents;
  const anchor = /^android \{\n/m;
  if (!anchor.test(contents)) throw new Error('with-android-short-native-paths: android { block not found.');
  return contents.replace(anchor, (m) => `${m}${APP_SHORT_CXX_GRADLE}`);
}

type PropertiesItem = AndroidConfig.Properties.PropertiesItem;

/** Sets (or replaces) the object-path cap in gradle.properties. */
export function setObjectPathMax(items: readonly PropertiesItem[]): PropertiesItem[] {
  const kept = items.filter((i) => !(i.type === 'property' && i.key === OBJECT_PATH_MAX_PROPERTY));
  return [...kept, { type: 'property', key: OBJECT_PATH_MAX_PROPERTY, value: OBJECT_PATH_MAX }];
}

/** Pins the long-path-capable CMake when prebuild runs on Windows; removes the pin elsewhere. */
export function setWindowsCmakeVersion(items: readonly PropertiesItem[], platform: string): PropertiesItem[] {
  const kept = items.filter((i) => !(i.type === 'property' && i.key === CMAKE_VERSION_PROPERTY));
  return platform === 'win32'
    ? [...kept, { type: 'property', key: CMAKE_VERSION_PROPERTY, value: WINDOWS_CMAKE_VERSION }]
    : kept;
}

const groovy = (language: string): void => {
  if (language !== 'groovy') throw new Error('with-android-short-native-paths: expected Groovy build files.');
};

const withAndroidShortNativePaths: ConfigPlugin = (config) => {
  const root = withProjectBuildGradle(config, (cfg) => {
    groovy(cfg.modResults.language);
    return { ...cfg, modResults: { ...cfg.modResults, contents: appendShortCxx(cfg.modResults.contents) } };
  });
  const app = withAppBuildGradle(root, (cfg) => {
    groovy(cfg.modResults.language);
    return {
      ...cfg,
      modResults: { ...cfg.modResults, contents: insertAppShortCxx(cfg.modResults.contents) },
    };
  });
  return withGradleProperties(app, (cfg) => ({
    ...cfg,
    modResults: setWindowsCmakeVersion(setObjectPathMax(cfg.modResults), process.platform),
  }));
};

export default withAndroidShortNativePaths;
