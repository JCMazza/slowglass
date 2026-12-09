/**
 * Config-plugin outputs (privacy spec SG-BAK-002/004, SG-TEL-002). The prebuild output was also checked
 * by hand on Android (docs/spikes/m0-android-dev-build.md).
 */
import {
  applyBackupAttributes,
  BACKUP_DIR,
  dataExtractionRulesXml,
  fullBackupContentXml,
} from './with-android-backup-rules';
import {
  applyNetworkSecurityConfig,
  dropNetworkSecurityConfig,
  networkSecurityConfigXml,
  wantsLocalRelay,
} from './with-android-local-relay';
import { EXCLUDE_DB_SWIFT, FILE_PROTECTION_CLASS_C, insertAfterAnchor } from './with-ios-data-protection';
import {
  appendShortCxx,
  insertAppShortCxx,
  setObjectPathMax,
  setWindowsCmakeVersion,
} from './with-android-short-native-paths';
import { SENTRY_META } from './with-sentry-privacy';

const includes = (xml: string) => [...xml.matchAll(/<include [^>]*path="([^"]+)"/g)].map((m) => m[1]);

describe('Android backup rules', () => {
  test('SG-STORE-016 SG-BAK-004 cloud backup and device transfer include only files/backup/', () => {
    const xml = dataExtractionRulesXml();
    expect(includes(xml)).toEqual([BACKUP_DIR, BACKUP_DIR]);
    expect(xml).toMatch(/<include domain="file" path="backup\/"\/>/);
    expect(xml).not.toMatch(/domain="(database|sharedpref|root|external)" path="[^"]*"\/>\s*<\/?include/);
  });

  test('SG-BAK-004 cloud backup requires client-side encryption on every Android version', () => {
    expect(dataExtractionRulesXml()).toContain('<cloud-backup disableIfNoEncryptionCapabilities="true">');
    expect(fullBackupContentXml()).toContain(
      '<include domain="file" path="backup/" requireFlags="clientSideEncryption"/>',
    );
  });

  test('SG-BAK-004 nothing outside files/backup/ is named, so SecureStore prefs can never be backed up', () => {
    for (const xml of [dataExtractionRulesXml(), fullBackupContentXml()]) {
      expect(xml).not.toMatch(/domain="(sharedpref|database|root|external|device_[a-z]+)"/);
      expect(xml).not.toContain('<exclude');
    }
  });

  test('the application element points at our rule files and keeps other attributes', () => {
    const app = applyBackupAttributes({ $: { 'android:name': '.MainApplication' } });
    expect(app.$).toMatchObject({
      'android:name': '.MainApplication',
      'android:allowBackup': 'true',
      'android:fullBackupContent': '@xml/slowglass_backup_rules',
      'android:dataExtractionRules': '@xml/slowglass_data_extraction_rules',
    });
  });
});

describe('iOS data protection', () => {
  const appDelegate = [
    'public class AppDelegate: ExpoAppDelegate {',
    '  public override func application(',
    '    _ application: UIApplication,',
    '    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil',
    '  ) -> Bool {',
    '    let delegate = ReactNativeDelegate()',
    '  }',
    '}',
  ].join('\n');

  test('SG-STORE-015 SG-BAK-002 excludes the SQLite folder from backup at launch, once', () => {
    const once = insertAfterAnchor(appDelegate, /didFinishLaunchingWithOptions[^{]*\{\n/, EXCLUDE_DB_SWIFT);
    expect(once).toContain('values.isExcludedFromBackup = true');
    expect(once.indexOf('isExcludedFromBackup')).toBeLessThan(once.indexOf('ReactNativeDelegate()'));
    expect(insertAfterAnchor(once, /didFinishLaunchingWithOptions[^{]*\{\n/, EXCLUDE_DB_SWIFT)).toBe(once);
  });

  test('a template change that removes the anchor fails prebuild instead of dropping the exclusion', () => {
    expect(() => insertAfterAnchor('class X {}', /didFinishLaunchingWithOptions[^{]*\{\n/, 'x')).toThrow(
      /anchor not found/,
    );
  });

  test('SG-STORE-015 file protection is class C (background work while locked)', () => {
    expect(FILE_PROTECTION_CLASS_C).toBe('NSFileProtectionCompleteUntilFirstUserAuthentication');
  });
});

test('SG-TEL-002 Sentry never auto-initialises natively and never sends default PII', () => {
  expect(SENTRY_META).toEqual({ 'io.sentry.auto-init': 'false', 'io.sentry.send-default-pii': 'false' });
});

describe('Windows-only short CMake staging', () => {
  const windowsOnly = "if (System.getProperty('os.name').toLowerCase().contains('windows'))";

  test('libraries: appended once to the root build.gradle, gated on the OS', () => {
    const once = appendShortCxx('apply plugin: "expo-root-project"');
    expect(once).toContain(windowsOnly);
    expect(once).toContain('buildStagingDirectory = new File(cxxRoot, sub.name)');
    expect(appendShortCxx(once)).toBe(once);
  });

  test('app: inserted once at the top of the android block, gated on the OS', () => {
    const gradle = 'apply plugin: "com.android.application"\n\nandroid {\n    ndkVersion "x"\n}\n';
    const once = insertAppShortCxx(gradle);
    expect(once.indexOf(windowsOnly)).toBeGreaterThan(once.indexOf('android {'));
    expect(once.indexOf(windowsOnly)).toBeLessThan(once.indexOf('ndkVersion'));
    expect(insertAppShortCxx(once)).toBe(once);
    expect(() => insertAppShortCxx('plugins {}')).toThrow(/android \{ block not found/);
  });
});

test("CMake hashes long object paths: Expo's 1024 default is replaced by 240", () => {
  const items = setObjectPathMax([
    { type: 'comment', value: 'x' },
    { type: 'property', key: 'expo.android.cmakeObjectPathMax', value: '1024' },
    { type: 'property', key: 'newArchEnabled', value: 'true' },
  ]);
  expect(items.filter((i) => i.type === 'property')).toEqual([
    { type: 'property', key: 'newArchEnabled', value: 'true' },
    { type: 'property', key: 'expo.android.cmakeObjectPathMax', value: '240' },
  ]);
});

test('CMake 3.31.6 (long-path ninja) is pinned only when prebuild runs on Windows', () => {
  const stale = [{ type: 'property', key: 'android.cmakeVersion', value: '3.22.1' }] as const;
  expect(setWindowsCmakeVersion(stale, 'win32')).toEqual([
    { type: 'property', key: 'android.cmakeVersion', value: '3.31.6' },
  ]);
  expect(setWindowsCmakeVersion(stale, 'linux')).toEqual([]);
  expect(setWindowsCmakeVersion([], 'darwin')).toEqual([]);
});

describe('Local relay clear text (SLOWGLASS_LOCAL_RELAY=1 only)', () => {
  test('clear text is allowed only to 127.0.0.1 and localhost, never subdomains, blocked everywhere else', () => {
    const xml = networkSecurityConfigXml();
    expect(xml).toContain('<base-config cleartextTrafficPermitted="false"/>');
    const domains = [...xml.matchAll(/<domain includeSubdomains="false">([^<]+)<\/domain>/g)].map(
      (m) => m[1],
    );
    expect(domains).toEqual(['127.0.0.1', 'localhost']);
    expect(xml).not.toContain('includeSubdomains="true"');
    expect(xml.match(/cleartextTrafficPermitted="true"/g)).toHaveLength(1);
  });

  test('the application element points at the config and drops a blanket clear-text switch', () => {
    const app = applyNetworkSecurityConfig({
      $: { 'android:name': '.MainApplication', 'android:usesCleartextTraffic': 'true' },
    });
    expect(app.$).toEqual({
      'android:name': '.MainApplication',
      'android:networkSecurityConfig': '@xml/slowglass_network_security_config',
    });
  });

  test('a build without the flag removes a config left by an earlier flagged prebuild, and nothing else', () => {
    const stale = dropNetworkSecurityConfig({
      $: {
        'android:name': '.MainApplication',
        'android:networkSecurityConfig': '@xml/slowglass_network_security_config',
      },
    });
    expect(stale.$).toEqual({ 'android:name': '.MainApplication' });
    const other = dropNetworkSecurityConfig({
      $: { 'android:name': '.MainApplication', 'android:networkSecurityConfig': '@xml/someone_else' },
    });
    expect(other.$['android:networkSecurityConfig']).toBe('@xml/someone_else');
  });

  test('opt-in by flag, and refused for a production build', () => {
    expect(wantsLocalRelay({})).toBe(false);
    expect(wantsLocalRelay({ SLOWGLASS_LOCAL_RELAY: 'true' })).toBe(false);
    expect(wantsLocalRelay({ SLOWGLASS_LOCAL_RELAY: '1' })).toBe(true);
    expect(() => wantsLocalRelay({ SLOWGLASS_LOCAL_RELAY: '1', APP_ENV: 'production' })).toThrow(
      /local builds only/,
    );
  });
});
