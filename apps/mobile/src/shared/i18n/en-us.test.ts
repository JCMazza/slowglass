/**
 * The en-US catalogue (SPEC-030 SG-ONBOARD-006; SPEC-025 §6.7.4 word list and §6.7.7 keys). The CI copy lint
 * covers the same namespaces; this keeps the app's own catalogue honest in the meantime.
 */
import { ERROR_COPY_KEYS } from '@slowglass/core';
import { EN_US } from './en-us';
import { isCopyKey, t } from './t';

const LINTED = /^(errors|status|lines|paywall|home)\./;
const TECHNICAL = [
  'error',
  'failed',
  'failure',
  'invalid',
  'illegal',
  'forbidden',
  'denied',
  'corrupt',
  'fatal',
  'crash',
  'exception',
  'server',
  'relay',
  'api',
  'endpoint',
  'backend',
  'model',
  'llm',
  'network',
  'token',
  'quota',
  'rate limit',
  'timeout',
  'timed out',
  'request',
  'sync',
  'cache',
  'database',
  'sql',
  'cipher',
  'retry',
  'retrying',
  'pending',
  'queued',
];
const TONE = [
  'oops',
  'uh-oh',
  'whoops',
  'yikes',
  'hmm',
  'unfortunately',
  'please',
  'you must',
  'you need to',
  'simply',
  'just',
];
const LEXICON_07 = [
  'streak',
  'in a row',
  "don't break",
  'keep it going',
  'you missed',
  'miss you',
  'waiting',
  'needs you',
  'lonely',
];

const entries = Object.entries(EN_US);
const word = (w: string) => new RegExp(`(^|[^a-z])${w.replace(/[-]/g, '\\-')}([^a-z]|$)`, 'i');

test('SG-ONBOARD-006 SG-ERR-022: every errors.* key is a catalogue key from SPEC-025 §6.7.7', () => {
  const catalogue = new Set(ERROR_COPY_KEYS);
  const errorKeys = entries.map(([k]) => k).filter((k) => k.startsWith('errors.'));
  expect(errorKeys.length).toBeGreaterThan(10);
  expect(errorKeys.filter((k) => !catalogue.has(k))).toEqual([]);
});

test('SG-ERR-023: errors, status and lines copy uses none of the banned words', () => {
  const found: string[] = [];
  for (const [k, v] of entries) {
    if (!LINTED.test(k)) continue;
    for (const w of [...TECHNICAL, ...TONE, ...LEXICON_07]) if (word(w).test(v)) found.push(`${k}: ${w}`);
    if (v.includes('!')) found.push(`${k}: !`);
    if (/\b[1-5]\d{2}\b/.test(v)) found.push(`${k}: status number`);
  }
  expect(found).toEqual([]);
});

test('SG-ONBOARD-006: no copy carries a stray placeholder or an exclamation mark', () => {
  for (const [k, v] of entries) {
    expect(`${k}: ${v.replace(/\{[a-zA-Z]+\}/g, '')}`).not.toMatch(/[{}]/);
    expect(`${k}: ${v}`).not.toMatch(/!/);
  }
});

test('SG-ONBOARD-006: t fills named values and leaves the catalogue untouched', () => {
  expect(t('sitting.body', { name: 'Wren' })).toContain('Wren');
  expect(t('sitting.body', { name: 'Wren' })).not.toContain('{name}');
  expect(isCopyKey('door.enter')).toBe(true);
  expect(isCopyKey('door.nope')).toBe(false);
  expect(isCopyKey('toString')).toBe(false);
});
