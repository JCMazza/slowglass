/** Runtime ports (STANDARDS §1.1). Seeded fakes live in @slowglass/core/testing. */
import type { EpochMs } from '@slowglass/contracts';

export interface Clock {
  /** Wall-clock time, integer epoch ms UTC. */
  now(): EpochMs;
  /** Monotonic milliseconds for durations (never compared across processes). */
  monotonicMs(): number;
}

/** Deterministic in tests and benches. */
export interface Random {
  /** Uniform in [0, 1). */
  next(): number;
  /** Fills with random bytes (CSPRNG in production adapters). */
  bytes(n: number): Uint8Array;
}
