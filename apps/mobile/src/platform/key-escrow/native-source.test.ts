/**
 * Static checks on the native sources of the local module `key-escrow` (SPEC-016 lite). The Kotlin runs in
 * the escrow drill; the Swift is UNVERIFIED (no Mac), so these source checks are its only automated guard.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const MODULE = join(__dirname, '..', '..', '..', 'modules', 'key-escrow');
const KOTLIN = readFileSync(
  join(MODULE, 'android', 'src', 'main', 'java', 'expo', 'modules', 'keyescrow', 'KeyEscrowModule.kt'),
  'utf8',
);
const SWIFT = readFileSync(join(MODULE, 'ios', 'KeyEscrowModule.swift'), 'utf8');

test.each([
  ['kotlin', KOTLIN],
  ['swift', SWIFT],
])('SG-BACKUP-008 %s never logs and never puts the value into an error', (_lang, src) => {
  expect(src).not.toMatch(/\b(?:Log\.[dviwe]|println|print\(|NSLog|os_log|Logger\()/u);
  expect(src).not.toMatch(/Exception\([^)]*\$\{?hex|Exception\([^)]*\\\(hex/u);
});

test('SG-BACKUP-005 native code raises only the error codes the adapter maps', () => {
  const known = ['ERR_ESCROW_UNAVAILABLE', 'ERR_ESCROW_INPUT', 'ERR_ESCROW_IO'];
  const codes = (src: string) => [...src.matchAll(/"(ERR_[A-Z_]+)"/gu)].map((m) => m[1]);
  expect(new Set(codes(KOTLIN))).toEqual(new Set(known));
  // iOS has no "unavailable" case: the Keychain is always there.
  expect(new Set(codes(SWIFT))).toEqual(new Set(['ERR_ESCROW_INPUT', 'ERR_ESCROW_IO']));
});

test('SG-BACKUP-001 both platforms expose the four functions under the module name KeyEscrow', () => {
  for (const fn of ['isEndToEndEncryptionAvailable', 'store', 'retrieve', 'remove']) {
    expect(KOTLIN).toContain(`AsyncFunction("${fn}")`);
    expect(SWIFT).toContain(`AsyncFunction("${fn}")`);
  }
  expect(KOTLIN).toContain('Name("KeyEscrow")');
  expect(SWIFT).toContain('Name("KeyEscrow")');
});
