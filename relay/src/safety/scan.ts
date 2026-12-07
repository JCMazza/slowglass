/**
 * Incremental Aho–Corasick scan over a CSR automaton with the fused L0 normalization (owner W3). The same
 * alphabet and whole-word semantics as `l0Hit` / `normalizeL0`: a-z0-9 kept, apostrophes dropped, every
 * other run of code units folds to one space, padded with a space at both ends. The scan state carries
 * across chunks, so a phrase split over any chunk boundary is matched exactly as in one string.
 * @complexity time O(n · σ) worst case, O(n) typical, σ ≤ 37; space O(1) besides the input
 */
import type { L0Automaton } from './l0-build';

const SPACE = 0x20;
const APOS_ASCII = 0x27;
const APOS_RIGHT = 0x2019;
const APOS_MODIFIER = 0x02bc;

/** The automaton as typed arrays (`accept` holds a category mask per state). */
export interface Csr {
  readonly edgeStart: Uint32Array;
  readonly edgeChar: Uint8Array;
  readonly edgeTarget: Uint32Array;
  readonly fail: Uint32Array;
  readonly accept: Uint8Array;
}

export const toCsr = (a: L0Automaton): Csr => ({
  edgeStart: Uint32Array.from(a.edgeStart),
  edgeChar: Uint8Array.from(a.edgeChar),
  edgeTarget: Uint32Array.from(a.edgeTarget),
  fail: Uint32Array.from(a.fail),
  accept: Uint8Array.from(a.accept),
});

function step(a: Csr, state: number, c: number): number {
  for (let s = state; ; s = a.fail[s] ?? 0) {
    const end = a.edgeStart[s + 1] ?? 0;
    for (let e = a.edgeStart[s] ?? 0; e < end; e++) if (a.edgeChar[e] === c) return a.edgeTarget[e] ?? 0;
    if (s === 0) return 0;
  }
}

const isKept = (c: number): boolean => (c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39);
const isApostrophe = (c: number): boolean => c === APOS_ASCII || c === APOS_RIGHT || c === APOS_MODIFIER;

/** A scan position (automaton state, and whether the last normalized symbol was a space) over one text. */
export class StreamScan {
  readonly #a: Csr;
  #state: number;
  #lastSpace = true;

  constructor(a: Csr) {
    this.#a = a;
    this.#state = step(a, 0, SPACE);
  }

  /** Scans the next chunk; returns the OR of every category mask matched in it. */
  chunk(text: string): number {
    const lower = text.toLowerCase();
    let mask = 0;
    for (let i = 0; i < lower.length; i++) {
      const c = lower.charCodeAt(i);
      if (isApostrophe(c)) continue;
      if (isKept(c)) {
        this.#lastSpace = false;
        this.#state = step(this.#a, this.#state, c);
      } else if (!this.#lastSpace) {
        this.#lastSpace = true;
        this.#state = step(this.#a, this.#state, SPACE);
      } else continue;
      mask |= this.#a.accept[this.#state] ?? 0;
    }
    return mask;
  }

  /**
   * The categories the closing pad space WOULD complete if the text ended here, without moving the scan:
   * a phrase whose last word is whole so far counts as complete when held text has to be released
   * mid-reply (SPEC-008/P4). @complexity O(σ)
   */
  peekEnd(): number {
    if (this.#lastSpace) return 0;
    return this.#a.accept[step(this.#a, this.#state, SPACE)] ?? 0;
  }

  /** Back to the start of a text (the opening pad space). */
  reset(): void {
    this.#state = step(this.#a, 0, SPACE);
    this.#lastSpace = true;
  }

  /** Feeds the closing pad space at the end of the text; returns the categories it completes. */
  end(): number {
    if (this.#lastSpace) return 0;
    this.#lastSpace = true;
    this.#state = step(this.#a, this.#state, SPACE);
    return this.#a.accept[this.#state] ?? 0;
  }
}
