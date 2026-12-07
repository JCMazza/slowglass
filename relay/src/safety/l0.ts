/**
 * Relay L0 crisis matcher (owner W3). Runs on the last user message of every first step, before admission
 * (06 §5.3 step 2). Loads the prebuilt automaton (l0.generated.ts) as typed arrays; no build work on a
 * cold isolate. Pure and allocation-light: one normalized copy of the input.
 * @complexity time O(n · σ) worst case (σ ≤ 37 edges scanned per state), O(n) typical; space O(n)
 */
import { L0_ACCEPT, L0_EDGE_CHAR, L0_EDGE_START, L0_EDGE_TARGET, L0_FAIL } from './l0.generated';
import { normalizeL0 } from './l0-build';

/** Upper bound on scanned characters (the L2 classifier sees at most ~8k chars too, 06 §5.1). */
export const L0_MAX_CHARS = 8192;

function step(state: number, c: number): number {
  for (let s = state; ; s = L0_FAIL[s] ?? 0) {
    const end = L0_EDGE_START[s + 1] ?? 0;
    for (let e = L0_EDGE_START[s] ?? 0; e < end; e++) {
      if (L0_EDGE_CHAR[e] === c) return L0_EDGE_TARGET[e] ?? 0;
    }
    if (s === 0) return 0;
  }
}

/** True if any lexicon phrase occurs in `text` (whole words, case-insensitive). */
export function l0Hit(text: string): boolean {
  const bytes = normalizeL0(text.length > L0_MAX_CHARS ? text.slice(-L0_MAX_CHARS) : text);
  let state = 0;
  for (const c of bytes) {
    state = step(state, c);
    if (L0_ACCEPT[state] === 1) return true;
  }
  return false;
}
