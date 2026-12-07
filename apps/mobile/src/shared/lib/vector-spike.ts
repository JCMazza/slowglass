/**
 * M0 spike S-1 (dev only): the `JsQuantizedIndex` query path from ALGORITHMS §H5, timed on the device's
 * JS engine (Hermes). Layout as specified: `vecs: Int8Array(N·d)` (L2-normalized, scalar-quantized),
 * `bits: Uint32Array(N·d/32)` sign bits, `flags: Uint8Array(N)` for filter-before-score.
 * Query = Hamming prefilter (XOR + popcount) over eligible rows → the best k′ = 80 by a counting-sort
 * threshold (distances are bounded by d, so selection is O(N + d), no sort) → exact int8 dot on the
 * survivors → top k = 8 by insertion. Pass condition (S-1): p95 ≤ 25 ms at N = 10k on RefDevice-A; an
 * emulator number is an indication only. W2 owns the real index in packages/memory/src/hot.
 * @complexity time O(N·d/32 + N + d + k′·d) per query; space O(N·d) resident + O(N) scratch
 */
import { ms, percentile, type SpikeReport } from './dev-spikes';

const D = 384;
const W = D / 32;
const K_PRIME = 80;
const K = 8;
const EXCLUDED = 1;
const FAR = D + 1;

/** mulberry32: deterministic corpora so runs are comparable. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function popcount32(v: number): number {
  let x = v - ((v >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24) & 0xff;
}

/** Preallocated index plus per-query scratch; a class so the kernels mutate only their own arrays. */
class QuantizedIndex {
  readonly n: number;
  readonly vecs: Int8Array;
  readonly bits: Uint32Array;
  readonly flags: Uint8Array;
  private readonly ham: Uint16Array;
  private readonly hist = new Uint32Array(FAR + 1);
  private readonly cand = new Int32Array(K_PRIME);
  private readonly top = new Int32Array(K);
  private readonly score = new Float64Array(K);

  constructor(n: number) {
    this.n = n;
    this.vecs = new Int8Array(n * D);
    this.bits = new Uint32Array(n * W);
    this.flags = new Uint8Array(n);
    this.ham = new Uint16Array(n);
  }

  /** Fills every row with a seeded random unit vector; every 50th row is excluded (2% tombstones). */
  fill(seed: number): this {
    const next = rng(seed);
    const f = new Float32Array(D);
    for (let r = 0; r < this.n; r += 1) {
      let norm = 0;
      for (let j = 0; j < D; j += 1) {
        f[j] = next() - 0.5;
        norm += (f[j] ?? 0) ** 2;
      }
      this.writeRow(r, f, 127 / Math.sqrt(norm));
      if (r % 50 === 0) this.flags[r] = EXCLUDED;
    }
    return this;
  }

  private writeRow(r: number, f: Float32Array, scale: number): void {
    for (let j = 0; j < D; j += 1) {
      const q = Math.round((f[j] ?? 0) * scale);
      this.vecs[r * D + j] = q;
      const w = r * W + (j >> 5);
      if (q > 0) this.bits[w] = ((this.bits[w] ?? 0) | (1 << (j & 31))) >>> 0;
    }
  }

  private hamming(r: number, qBits: Uint32Array): number {
    let c = 0;
    for (let w = 0; w < W; w += 1) c += popcount32(((this.bits[r * W + w] ?? 0) ^ (qBits[w] ?? 0)) >>> 0);
    return c;
  }

  /** Hamming over eligible rows; returns the distance threshold that admits ≥ k′ rows. */
  private prefilter(qBits: Uint32Array): number {
    this.hist.fill(0);
    for (let r = 0; r < this.n; r += 1) {
      const c = this.flags[r] === EXCLUDED ? FAR : this.hamming(r, qBits);
      this.ham[r] = c;
      this.hist[c] = (this.hist[c] ?? 0) + 1;
    }
    let acc = 0;
    for (let t = 0; t < FAR; t += 1) {
      acc += this.hist[t] ?? 0;
      if (acc >= K_PRIME) return t;
    }
    return D;
  }

  private dot(slot: number, q: Int8Array): number {
    let s = 0;
    const o = slot * D;
    for (let j = 0; j < D; j += 1) s += (this.vecs[o + j] ?? 0) * (q[j] ?? 0);
    return s;
  }

  private insert(slot: number, v: number): void {
    let p = K - 1;
    if (v <= (this.score[p] ?? -Infinity)) return;
    while (p > 0 && v > (this.score[p - 1] ?? -Infinity)) {
      this.score[p] = this.score[p - 1] ?? -Infinity;
      this.top[p] = this.top[p - 1] ?? -1;
      p -= 1;
    }
    this.score[p] = v;
    this.top[p] = slot;
  }

  /** Top-k slots by exact int8 dot among ≤ k′ prefilter survivors (a view into scratch: copy to keep). */
  query(q: Int8Array, qBits: Uint32Array): Int32Array {
    const t = this.prefilter(qBits);
    let m = 0;
    for (let r = 0; r < this.n && m < K_PRIME; r += 1) if ((this.ham[r] ?? FAR) <= t) this.cand[m++] = r;
    this.top.fill(-1);
    this.score.fill(-Infinity);
    for (let i = 0; i < m; i += 1) this.insert(this.cand[i] ?? 0, this.dot(this.cand[i] ?? 0, q));
    return this.top;
  }
}

export function runVectorSpike(n = 10_000, queries = 60): SpikeReport {
  const t0 = performance.now();
  const ix = new QuantizedIndex(n).fill(42);
  const qs = new QuantizedIndex(queries).fill(7);
  const buildMs = performance.now() - t0;
  const times: number[] = [];
  let excludedHits = 0;
  for (let i = 0; i < queries; i += 1) {
    const t = performance.now();
    const top = ix.query(qs.vecs.subarray(i * D, (i + 1) * D), qs.bits.subarray(i * W, (i + 1) * W));
    times.push(performance.now() - t);
    for (const slot of top) if (slot >= 0 && ix.flags[slot] === EXCLUDED) excludedHits += 1;
  }
  const p95 = percentile(times, 95);
  return {
    id: 'S-1',
    pass: p95 <= 25 && excludedHits === 0,
    lines: [
      `N ${String(n)} · d ${String(D)} · k′ ${String(K_PRIME)} · k ${String(K)} · build ${ms(buildMs)} (not timed by S-1)`,
      `query p50 ${ms(percentile(times, 50))} · p95 ${ms(p95)} · max ${ms(Math.max(...times))} (n=${String(queries)})`,
      `excluded rows in results: ${String(excludedHits)} (must be 0)`,
    ],
  };
}
