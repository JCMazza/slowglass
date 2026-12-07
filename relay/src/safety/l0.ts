/**
 * Relay L0 crisis matcher (owner W3). Runs on the WHOLE last user message of every first step, before
 * admission (06 §5.3 step 2; SPEC-008 SG-SAFE-014). The input is already bounded by the route's body cap
 * (validated at entry: 256 KB text routes, 4 MB image routes), so no further truncation happens here: a
 * crisis phrase at the start of a long message is caught.
 *
 * Normalization and matching are fused into one pass over the lower-cased text (no normalized copy, no
 * per-character allocation), with exactly the semantics of `normalizeL0` (l0-build.ts), which the
 * differential test checks. The automaton is the prebuilt CSR typed arrays in l0.generated.ts; no build
 * work on a cold isolate.
 * @complexity time O(n · σ) worst case (σ ≤ 37 edges scanned per state), O(n) typical; space O(n) for the
 * lower-cased string (native), O(1) otherwise
 */
import { L0_ACCEPT, L0_EDGE_CHAR, L0_EDGE_START, L0_EDGE_TARGET, L0_FAIL } from './l0.generated';

const SPACE = 0x20;
/** Apostrophes dropped by normalizeL0: ' (U+0027), ’ (U+2019), ʼ (U+02BC). */
const APOS_ASCII = 0x27;
const APOS_RIGHT = 0x2019;
const APOS_MODIFIER = 0x02bc;

/** Root transitions as a direct table over the ASCII alphabet (built once per isolate: ≤ 37 edges, O(σ)). */
const ROOT = ((): Uint16Array => {
  const t = new Uint16Array(128);
  const end = L0_EDGE_START[1] ?? 0;
  for (let e = L0_EDGE_START[0] ?? 0; e < end; e++) t[L0_EDGE_CHAR[e] ?? 0] = L0_EDGE_TARGET[e] ?? 0;
  return t;
})();

function step(state: number, c: number): number {
  for (let s = state; s !== 0; s = L0_FAIL[s] ?? 0) {
    const end = L0_EDGE_START[s + 1] ?? 0;
    for (let e = L0_EDGE_START[s] ?? 0; e < end; e++) {
      if (L0_EDGE_CHAR[e] === c) return L0_EDGE_TARGET[e] ?? 0;
    }
  }
  return ROOT[c] ?? 0;
}

const isKept = (c: number): boolean => (c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39);

/**
 * True if any lexicon phrase occurs anywhere in `text` (whole words, case-insensitive).
 * Code units outside a-z0-9 (including both halves of a surrogate pair) fold to one space, as in normalizeL0.
 */
export function l0Hit(text: string): boolean {
  const lower = text.toLowerCase();
  let state = step(0, SPACE);
  let lastSpace = true;
  for (let i = 0; i < lower.length; i++) {
    const c = lower.charCodeAt(i);
    if (c === APOS_ASCII || c === APOS_RIGHT || c === APOS_MODIFIER) continue;
    if (isKept(c)) {
      lastSpace = false;
      state = step(state, c);
    } else if (!lastSpace) {
      lastSpace = true;
      state = step(state, SPACE);
    } else continue;
    if (L0_ACCEPT[state] === 1) return true;
  }
  if (!lastSpace) state = step(state, SPACE);
  return L0_ACCEPT[state] === 1;
}
