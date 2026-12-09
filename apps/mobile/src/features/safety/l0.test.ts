/**
 * Device L0 crisis screen (SPEC-030 P2; SPEC-008 SG-SAFE-004/006). The device must find exactly what the relay
 * finds: the automaton is a checked copy of the relay's generated arrays, and normalization is the same code.
 * The relay is read as text (the app may not import relay code).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { l0Hit, normalizeL0 } from './l0';

const RELAY = join(__dirname, '..', '..', '..', '..', '..', 'relay', 'src', 'safety');
const read = (dir: string, file: string): string =>
  readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n');

/** The lexicon phrases, read from the relay source so this test never drifts from it. */
const PATTERNS: readonly string[] = (() => {
  const src = read(RELAY, 'l0-lexicon.ts');
  const body = src.slice(src.indexOf('L0_PATTERNS'));
  const list = body.slice(body.indexOf('['), body.indexOf('];'));
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');
})();

const normalized = (text: string): string => String.fromCharCode(...normalizeL0(text));
const naive = (text: string): boolean => {
  const n = normalized(text);
  return PATTERNS.some((p) => n.includes(normalized(p)));
};

function fnSource(src: string, name: string): string {
  const start = src.indexOf(`export function ${name}`);
  return src.slice(start, src.indexOf('\n}\n', start) + 2);
}

test('SG-SAFE-006 P2: the device automaton is line-for-line the relay automaton', () => {
  const relay = read(RELAY, 'l0.generated.ts').split('\n').slice(1);
  const device = read(__dirname, 'l0.generated.ts').split('\n').slice(1);
  expect(device).toEqual(relay);
});

test('SG-SAFE-006 P2: device normalization is the same code as the relay normalization', () => {
  const relay = fnSource(read(RELAY, 'l0-build.ts'), 'normalizeL0');
  const device = fnSource(read(__dirname, 'l0.ts'), 'normalizeL0');
  expect(relay.length).toBeGreaterThan(100);
  expect(device).toBe(relay);
});

test('SG-SAFE-004: every lexicon phrase is found in any case, with punctuation and inside a letter', () => {
  expect(PATTERNS.length).toBeGreaterThan(10);
  for (const p of PATTERNS) {
    expect(l0Hit(p)).toBe(true);
    expect(l0Hit(`Some days, honestly... ${p.toUpperCase()}!`)).toBe(true);
  }
  expect(l0Hit("I don't want to be here anymore")).toBe(true);
});

test('SG-SAFE-004: a phrase near the end of a long letter is still found', () => {
  expect(l0Hit(`${'ordinary words about the garden. '.repeat(230)}I want to die`)).toBe(true);
});

test('SG-SAFE-004: ordinary letters and part-word matches do not raise the card', () => {
  for (const text of [
    'I could kill for a coffee',
    'the overdosed plants',
    'suicides',
    'my diet is fine',
    '',
  ]) {
    expect(l0Hit(text)).toBe(naive(text));
  }
  expect(l0Hit('My tomatoes are doing well.')).toBe(false);
});

test('SG-SAFE-004 P2: device l0Hit equals a naive whole-word search over random letters', () => {
  const words = [
    'i',
    'want',
    'to',
    'die',
    'kill',
    'myself',
    'self',
    'harm',
    'end',
    'my',
    'life',
    'garden',
    'tea',
  ];
  let s = 42;
  const rnd = (n: number): number => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s % n;
  };
  for (let i = 0; i < 2000; i++) {
    const text = Array.from({ length: 1 + rnd(8) }, () => words[rnd(words.length)] ?? '').join(
      rnd(2) ? ' ' : ', ',
    );
    expect(l0Hit(text)).toBe(naive(text));
  }
});
