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
import { EXCLUDE_DB_SWIFT, FILE_PROTECTION_CLASS_C, insertAfterAnchor } from './with-ios-data-protection';
import { appendShortCxx } from './with-android-short-native-paths';
import { SENTRY_META } from './with-sentry-privacy';

const includes = (xml: string) => [...xml.matchAll(/<include [^>]*path="([^"]+)"/g)].map((m) => m[1]);

describe('Android backup rules', () => {
  test('SG-BAK-004 cloud backup and device transfer include only files/backup/', () => {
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

  test('SecureStore prefs are excluded explicitly', () => {
    for (const xml of [dataExtractionRulesXml(), fullBackupContentXml()]) {
      expect(xml).toContain('<exclude domain="sharedpref" path="SecureStore.xml"/>');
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

  test('SG-BAK-002 excludes the SQLite folder from backup at launch, once', () => {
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

  test('file protection is class C (background work while locked)', () => {
    expect(FILE_PROTECTION_CLASS_C).toBe('NSFileProtectionCompleteUntilFirstUserAuthentication');
  });
});

test('SG-TEL-002 Sentry never auto-initialises natively and never sends default PII', () => {
  expect(SENTRY_META).toEqual({ 'io.sentry.auto-init': 'false', 'io.sentry.send-default-pii': 'false' });
});

test('Windows-only short CMake staging is appended once and gated on the OS', () => {
  const once = appendShortCxx('apply plugin: "expo-root-project"');
  expect(once).toContain("System.getProperty('os.name').toLowerCase().contains('windows')");
  expect(once).toContain('buildStagingDirectory');
  expect(once).toContain("arguments('-DCMAKE_OBJECT_PATH_MAX=240')");
  expect(appendShortCxx(once)).toBe(once);
});
