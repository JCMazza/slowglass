/** Consent notice versions (SPEC-030 P5, SG-ONBOARD-007; SPEC-014 D3). */
import { createHash } from 'node:crypto';
import { canonicalJson, noticeVersion } from './notice';
import { ONBOARDING_CONFIG } from './onboarding-config';
import { sha256Hex } from './sha256';

const node = (s: string): string => createHash('sha256').update(s, 'utf8').digest('hex');

/** Deterministic pseudo-random text including multi-byte characters (mulberry32). */
function randomText(seed: number, length: number): string {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const alphabet = [
    'a',
    'b',
    'c',
    ' ',
    'X',
    'Y',
    'Z',
    '0',
    '1',
    '9',
    'é',
    'ß',
    '中',
    '😀',
    '\n',
    '\t',
    '"',
    '{',
    '}',
  ];
  return Array.from({ length }, () => alphabet[Math.floor(next() * alphabet.length)] ?? 'a').join('');
}

test('SG-ONBOARD-007 P5: sha256 equals Node crypto for known vectors', () => {
  expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  // 55, 56 and 64 bytes cross the padding boundaries.
  for (const n of [55, 56, 63, 64, 65, 119, 120]) expect(sha256Hex('a'.repeat(n))).toBe(node('a'.repeat(n)));
});

test('SG-ONBOARD-007 P5: sha256 equals Node crypto for random inputs up to 4 KB', () => {
  for (let i = 0; i < 200; i++) {
    const text = randomText(i, (i * 37) % 4096);
    expect(sha256Hex(text)).toBe(node(text));
  }
});

test('SG-ONBOARD-007: canonical JSON sorts keys and has no whitespace', () => {
  expect(canonicalJson({ b: 1, a: [true, null, 'x'], c: { z: 1, y: 2 } })).toBe(
    '{"a":[true,null,"x"],"b":1,"c":{"y":2,"z":1}}',
  );
});

test('SG-ONBOARD-007 SG-CNS-006: a change to any disclosed field changes the notice version', () => {
  const r = ONBOARDING_CONFIG.recipients[0]?.recipient;
  if (r === undefined) throw new Error('config has no recipient');
  const v = noticeVersion('S4-2026-12-06', r);
  expect(v).toMatch(/^[0-9a-f]{64}$/);
  expect(noticeVersion('S4-2026-12-06', r)).toBe(v);
  expect(noticeVersion('S4-2026-12-07', r)).not.toBe(v);
  expect(noticeVersion('S4-2026-12-06', { ...r, retentionDays: r.retentionDays + 1 })).not.toBe(v);
  expect(noticeVersion('S4-2026-12-06', { ...r, legalName: 'Another Provider' })).not.toBe(v);
});
