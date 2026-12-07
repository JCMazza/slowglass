/**
 * Windows-only: move every library's CMake staging folder (`.cxx`) next to the Android project.
 * O-owned config plugin; no effect on Linux/macOS (CI, EAS) builds.
 *
 * Why: pnpm's isolated layout puts libraries at node_modules/.pnpm/<name@version_hash>/node_modules/<name>,
 * so `<lib>/android/.cxx/Debug/<hash>/<abi>/../prefab/.../fbjniConfigVersion.cmake` passes Windows'
 * 260-character limit. The NDK's bundled ninja then cannot stat it, treats build.ninja as dirty forever and
 * fails with "manifest 'build.ninja' still dirty after 100 tries" (seen on expo-sqlite, M0). Staging under
 * apps/mobile/android/.cxx/<module> keeps those paths ~60 characters shorter without hoisting node_modules.
 *
 * Objects compiled from sources outside the CMake source tree embed the source's absolute path
 * (CMakeFiles/<t>.dir/C_/Users/.../node_modules/.pnpm/...), which still passes 260 characters (seen on eight
 * modules). CMAKE_OBJECT_PATH_MAX makes CMake hash the long part of those object paths; Windows hosts only.
 */
import { withProjectBuildGradle, type ConfigPlugin } from 'expo/config-plugins';

const MARKER = '// @slowglass short-native-paths';
/** Under Windows' 260 (MAX_PATH includes the terminator), with room for ninja's temp suffixes. */
const OBJECT_PATH_MAX = 240;

export const SHORT_CXX_GRADLE = `
${MARKER}
// Windows MAX_PATH: stage library CMake builds under android/.cxx/<module> (plugins/with-android-short-native-paths.ts).
if (System.getProperty('os.name').toLowerCase().contains('windows')) {
  subprojects { sub ->
    sub.plugins.withId('com.android.library') {
      sub.android.externalNativeBuild.cmake.buildStagingDirectory = new File(rootProject.projectDir, ".cxx/\${sub.name}")
      sub.android.defaultConfig.externalNativeBuild.cmake.arguments('-DCMAKE_OBJECT_PATH_MAX=${OBJECT_PATH_MAX}')
    }
  }
}
`;

/** Idempotent append to the root build.gradle (Groovy). */
export function appendShortCxx(contents: string): string {
  return contents.includes(MARKER) ? contents : `${contents.trimEnd()}\n${SHORT_CXX_GRADLE}`;
}

const withAndroidShortNativePaths: ConfigPlugin = (config) =>
  withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('with-android-short-native-paths: expected a Groovy root build.gradle.');
    }
    return { ...cfg, modResults: { ...cfg.modResults, contents: appendShortCxx(cfg.modResults.contents) } };
  });

export default withAndroidShortNativePaths;
