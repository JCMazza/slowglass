/**
 * M0 spike probes (dev builds only; docs/spikes/M0-spikes.md). Each probe runs one measurement on the device
 * and returns content-free lines for the (dev)/spikes screen. Platform probes are wired by the composition
 * root; release builds get `null`. Owner: O (M0); retired when the owning streams land their benches.
 */
export interface SpikeReport {
  readonly id: string;
  readonly pass: boolean;
  readonly lines: readonly string[];
}

export interface SseSpikeOptions {
  /** Relay origin as seen from the device, e.g. http://localhost:8787 with `adb reverse tcp:8787 tcp:8787`. */
  readonly origin: string;
  /** Text of the single user message (fixture markers select transcripts). */
  readonly text: string;
}

export interface DevSpikes {
  /** S1: POST /v1/turn through `expo/fetch` and read the SSE body incrementally. */
  readonly sse: (o: SseSpikeOptions) => Promise<SpikeReport>;
  /** S2: SQLCipher open with the right key, a wrong key, and an un-keyed open of the encrypted file. */
  readonly sqlcipher: () => Promise<SpikeReport>;
  /** S7: ExecuTorch text embedder: download, load, cold and warm embed latency. */
  readonly embedder: () => Promise<SpikeReport>;
  /** SPEC-009 SG-STORE-027: the storage drill on throwaway keys and files (real SQLCipher). */
  readonly storageDrill: () => Promise<SpikeReport>;
  /** SPEC-016: the key-escrow drill (module present, E2E available, local round trip). */
  readonly escrowDrill: () => Promise<SpikeReport>;
}

/** Nearest-rank percentile over a copy of `xs` (ms). @complexity time O(n log n) space O(n) */
export function percentile(xs: readonly number[], p: number): number {
  if (xs.length === 0) return Number.NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[rank] ?? Number.NaN;
}

export const ms = (x: number): string => `${x.toFixed(1)} ms`;
