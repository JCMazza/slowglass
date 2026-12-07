/**
 * iOS storage protection (06 §6.2). O-owned config plugin.
 *
 * - File protection class C (`NSFileProtectionCompleteUntilFirstUserAuthentication`) as the app default:
 *   background tasks must open the DB while the phone is locked; class A would break them.
 * - The SQLite folder (expo-sqlite keeps databases in Documents/SQLite) is excluded from iCloud/device
 *   backup at every launch (Apple 5.1.3(ii)); the DB is restored only through the user's own Keepsake.
 *
 * UNVERIFIED until the first iOS build (no Mac; EAS cloud build is deferred until the Apple account):
 * the AppDelegate anchor below matches the SDK 58 Swift template. `insertAfterAnchor` fails loudly at
 * prebuild if the anchor disappears, so a template change cannot silently drop the exclusion.
 */
import { withAppDelegate, withEntitlementsPlist, type ConfigPlugin } from 'expo/config-plugins';

export const FILE_PROTECTION_CLASS_C = 'NSFileProtectionCompleteUntilFirstUserAuthentication';
const MARKER = '// @slowglass exclude-db-from-backup';
const ANCHOR = /didFinishLaunchingWithOptions[^{]*\{\n/;

export const EXCLUDE_DB_SWIFT = `    ${MARKER}
    if let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first {
      var dbDir = docs.appendingPathComponent("SQLite", isDirectory: true)
      try? FileManager.default.createDirectory(at: dbDir, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? dbDir.setResourceValues(values)
    }
`;

/** Idempotent: inserts `snippet` right after the first line matching `anchor`. */
export function insertAfterAnchor(source: string, anchor: RegExp, snippet: string): string {
  if (source.includes(MARKER)) return source;
  const match = anchor.exec(source);
  if (match === null) {
    throw new Error('with-ios-data-protection: AppDelegate anchor not found; update the plugin.');
  }
  const at = match.index + match[0].length;
  return source.slice(0, at) + snippet + source.slice(at);
}

const withIosDataProtection: ConfigPlugin = (config) => {
  const withEntitlements = withEntitlementsPlist(config, (cfg) => ({
    ...cfg,
    modResults: { ...cfg.modResults, 'com.apple.developer.default-data-protection': FILE_PROTECTION_CLASS_C },
  }));
  return withAppDelegate(withEntitlements, (cfg) => {
    if (cfg.modResults.language !== 'swift') {
      throw new Error('with-ios-data-protection: expected a Swift AppDelegate.');
    }
    const contents = insertAfterAnchor(cfg.modResults.contents, ANCHOR, EXCLUDE_DB_SWIFT);
    return { ...cfg, modResults: { ...cfg.modResults, contents } };
  });
};

export default withIosDataProtection;
