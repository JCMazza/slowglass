/**
 * Device L0 crisis screen (SPEC-008 SG-SAFE-001/004/005/006; SPEC-014 SG-CRS-002). Runs on every letter
 * before any network call, including off-the-record letters and with every consent declined. It loads the
 * same prebuilt Aho–Corasick automaton as the relay (l0.generated.ts is a checked copy), and normalizes
 * exactly as relay/src/safety/l0-build.ts does: lower-case a-z0-9, apostrophes dropped, any other run → one
 * space, padded so patterns match whole words. Unlike the relay it scans the whole letter (letters are capped
 * at 8,000 characters by the composer), so a phrase early in a long letter is still found.
 * Evidence for showing help, never a diagnosis; it stores nothing.
 * @complexity time O(n · σ) worst case (σ ≤ 37 edges per state), O(n) typical; space O(n) @bounds n ≤ 8,000
 */
import { L0_ACCEPT, L0_EDGE_CHAR, L0_EDGE_START, L0_EDGE_TARGET, L0_FAIL } from './l0.generated';

const SPACE = 0x20;
const APOSTROPHES = new Set(["'", '’', 'ʼ']);

/** The automaton alphabet; identical to the relay's `normalizeL0`. @complexity time O(n) space O(n) */
export function normalizeL0(text: string): Uint8Array {
  const out: number[] = [SPACE];
  for (const ch of text.toLowerCase()) {
    if (APOSTROPHES.has(ch)) continue;
    const c = ch.charCodeAt(0);
    const keep = ch.length === 1 && ((c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39));
    if (keep) out.push(c);
    else if (out.at(-1) !== SPACE) out.push(SPACE);
  }
  if (out.at(-1) !== SPACE) out.push(SPACE);
  return Uint8Array.from(out);
}

function step(state: number, c: number): number {
  for (let s = state; ; s = L0_FAIL[s] ?? 0) {
    const end = L0_EDGE_START[s + 1] ?? 0;
    for (let e = L0_EDGE_START[s] ?? 0; e < end; e++) {
      if (L0_EDGE_CHAR[e] === c) return L0_EDGE_TARGET[e] ?? 0;
    }
    if (s === 0) return 0;
  }
}

/** True if any lexicon phrase occurs in `text` (whole words, any case or punctuation). */
export function l0Hit(text: string): boolean {
  let state = 0;
  for (const c of normalizeL0(text)) {
    state = step(state, c);
    if (L0_ACCEPT[state] === 1) return true;
  }
  return false;
}
