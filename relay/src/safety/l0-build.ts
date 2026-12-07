/**
 * Relay L0 crisis-lexicon automaton builder (pure; runs at build time via scripts/gen-l0.ts, never in a
 * request). Aho-Corasick over a normalized byte alphabet, serialized as CSR typed arrays so the Worker
 * loads it with zero build cost on a cold isolate (06 §5.2 "prebuilt at deploy time").
 *
 * Normalization (shared with the matcher): lowercase ASCII letters and digits; every other run of
 * characters becomes one space; the text is padded with a space on each side, so a pattern written as
 * " want to die " matches whole words only.
 * @complexity build time O(total pattern length · σ) space O(states + edges); σ ≤ 37
 */

export interface L0Automaton {
  /** edgeStart[s]..edgeStart[s+1] indexes the sorted out-edges of state s (length states + 1). */
  readonly edgeStart: readonly number[];
  readonly edgeChar: readonly number[];
  readonly edgeTarget: readonly number[];
  readonly fail: readonly number[];
  /** Non-zero if the state or any state on its fail chain ends a pattern (L0: 1; tagged: category mask). */
  readonly accept: readonly number[];
}

const SPACE = 0x20;
const APOSTROPHES = new Set(["'", '’', 'ʼ']);

/**
 * Normalizes text into the automaton alphabet: a-z0-9, apostrophes dropped ("don't" → "dont"), any other
 * run → one space, padded with spaces so patterns match whole words. @complexity time O(n) space O(n)
 */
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

interface Node {
  readonly next: Map<number, number>;
  /** Bitmask of the categories whose patterns end here (or on the fail chain, after failLinks). */
  accept: number;
}

/** One lexicon pattern and the category bit(s) it reports. */
export interface TaggedPattern {
  readonly pattern: string;
  readonly mask: number;
}

function trie(patterns: readonly TaggedPattern[]): Node[] {
  const nodes: Node[] = [{ next: new Map(), accept: 0 }];
  for (const p of patterns) {
    let s = 0;
    for (const c of normalizeL0(p.pattern)) {
      const cur = nodes[s];
      if (cur === undefined) break;
      let t = cur.next.get(c);
      if (t === undefined) {
        t = nodes.length;
        nodes.push({ next: new Map(), accept: 0 });
        cur.next.set(c, t);
      }
      s = t;
    }
    const end = nodes[s];
    if (end !== undefined) end.accept |= p.mask;
  }
  return nodes;
}

interface Edge {
  readonly from: number;
  readonly c: number;
  readonly to: number;
}

/** The longest proper suffix state that can read `c` after `from` (the root reads anything). */
function suffixState(nodes: readonly Node[], fail: readonly number[], e: Edge): number {
  let f = fail[e.from] ?? 0;
  while (f !== 0 && nodes[f]?.next.has(e.c) !== true) f = fail[f] ?? 0;
  const g = nodes[f]?.next.get(e.c);
  return g !== undefined && g !== e.to ? g : 0;
}

/** Aho-Corasick failure links by BFS; accept propagates along them. @complexity time O(total · σ) */
function failLinks(nodes: Node[]): number[] {
  const fail = new Array<number>(nodes.length).fill(0);
  const queue: number[] = [...(nodes[0]?.next.values() ?? [])];
  // for-of visits elements pushed during iteration: a BFS over the growing queue.
  for (const from of queue) {
    for (const [c, to] of nodes[from]?.next ?? []) {
      const f = suffixState(nodes, fail, { from, c, to });
      fail[to] = f;
      const tn = nodes[to];
      if (tn !== undefined) tn.accept |= nodes[f]?.accept ?? 0;
      queue.push(to);
    }
  }
  return fail;
}

/** Builds the serialized automaton. Deterministic: same patterns → byte-identical arrays. */
export function buildL0(patterns: readonly string[]): L0Automaton {
  const a = buildTagged([...new Set(patterns)].sort().map((pattern) => ({ pattern, mask: 1 })));
  return { ...a, accept: a.accept.map((m) => (m === 0 ? 0 : 1)) };
}

/**
 * The same automaton with a category bitmask per state (`accept` holds the OR of every category whose
 * pattern ends at the state or on its fail chain). Used by the output-side check (output-lexicon.ts),
 * built once per isolate on first use. @complexity time O(total pattern length · σ)
 */
export function buildTagged(patterns: readonly TaggedPattern[]): L0Automaton {
  const nodes = trie(patterns);
  const fail = failLinks(nodes);
  const edgeStart: number[] = [];
  const edgeChar: number[] = [];
  const edgeTarget: number[] = [];
  for (const n of nodes) {
    edgeStart.push(edgeChar.length);
    for (const [c, t] of [...n.next].sort((a, b) => a[0] - b[0])) {
      edgeChar.push(c);
      edgeTarget.push(t);
    }
  }
  edgeStart.push(edgeChar.length);
  return { edgeStart, edgeChar, edgeTarget, fail, accept: nodes.map((n) => n.accept) };
}
