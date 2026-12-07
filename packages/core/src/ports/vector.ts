/**
 * VectorIndex port (06 §6, ALGORITHMS). Default adapter: JsQuantizedIndex (int8 + 1-bit) in packages/memory.
 * Budget: S-1 vector p95 ≤ 25 ms at 10k on RefDevice-A (UNVERIFIED until spike 6).
 */
export interface VectorHit {
  readonly id: string;
  readonly score: number;
}

export interface VectorIndex {
  readonly dim: number;
  readonly size: number;
  upsert(id: string, vector: Float32Array): void;
  remove(id: string): void;
  /** @complexity time O(n·d) scan + O(n log k) select; space O(k) */
  search(query: Float32Array, k: number): readonly VectorHit[];
}
