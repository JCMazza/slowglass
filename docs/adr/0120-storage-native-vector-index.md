# ADR-0120: Native vector kernel for on-device memory search (spike 6)

- Status: **proposed** (W2-S1). It needs O to accept it and a founder decision on the RefDevice-A gate.
- Date: 2026-12-07
- Deciders: O (docs/adr owner), W2 (storage and memory), founder (RefDevice-A purchase or loan)
- Informs: ALGORITHMS H5 and A1; ADR-0009; 06 §6.1; SPEC-011 (memory retrieval, W2-S2); SG-MEM-004

## Context and problem statement

Memory retrieval (H5) needs a vector top-k over up to 20k note embeddings (d = 384). The budget is p95 ≤ 25 ms at 10k on RefDevice-A.

Spike 6 measured the H5 `JsQuantizedIndex` on the emulator under Hermes:

- p95 was 19–21 ms at 10k (docs/spikes/M0-spikes.md §6).
- RefDevice-A cores are roughly 2–4× slower than the host (UNVERIFIED), so the JS path will likely miss the budget there.

The native freeze is Dec 14. Any native module has to be in the binary by then. If it isn't, it waits for the next store build.

## Considered options

| # | Option | Query cost at 10k (est.) | iOS | Android 16 KB pages | Works with SQLCipher DB | Freeze risk | Licence |
|---|---|---|---|---|---|---|---|
| 1 | `JsQuantizedIndex` only (today) | 19–21 ms on emulator; ~40–80 ms on RefDevice-A (UNVERIFIED) | yes | n/a | yes (vectors loaded from it) | none | ours |
| 2 | `NativeKernelIndex`: a local Expo module (~100–150 lines of C/C++), Hamming prefilter plus int8 dot. NEON on arm64, Accelerate/`simd` on iOS. Takes the same typed arrays as option 1 (`vecs`, `bits`, `flags`) through a JSI ArrayBuffer, so no copy per query | 1–4 ms (ALGORITHMS, UNVERIFIED) | yes (to write; no Mac to test) | yes: we control the NDK flags (`-Wl,-z,max-page-size=16384`) | yes; it never touches SQLite | medium: must land by Dec 14 | ours |
| 3 | expo-sqlite's bundled sqlite-vec (`vec0`) | ~5–15 ms brute force (UNVERIFIED) | **no** iOS framework | **4 KB-aligned `.so`**; Play blocks it from 1 Feb 2027 | unknown in the SQLCipher build | high | Apache-2.0/MIT |
| 4 | `op-sqlite` with sqlite-vec (swap the whole driver) | as option 3 | yes, but clashes with `expo-updates` unless `useThirdPartySQLitePod` | yes (UNVERIFIED) | yes (SQLCipher 4.19) | very high: replaces the storage driver a week before the freeze (ADR-0009 rejected it for v1) | MIT |
| 5 | FTS-only memory search on slow devices (SG-MEM-004) | 0 ms vector cost | yes | n/a | yes | none | n/a |

## Decision outcome

**Proposed:** option 2 behind the existing `VectorIndex` port, with options 1 and 5 kept as fallbacks.

- Build `NativeKernelIndex` as a second local Expo module (`apps/mobile/modules/vector-kernel`, W2) before Dec 14. Its query path is the same two-stage algorithm as `JsQuantizedIndex`, so `rank.ts` does not change (ALGORITHMS §H5).
- `JsQuantizedIndex` stays the default in tests, for small N and when the native module is missing (the composition root picks it).
- The adapter is chosen at runtime: native if present and if a warm-up query self-checks against the JS result on 64 random queries (same top-k). Otherwise JS.
- If RefDevice-A still misses with the native kernel, lower the vector N cap. Failing that, use FTS-only on that device class (option 5).
- Do not use options 3 and 4 in v1. Their blockers are platform facts (no iOS framework, 4 KB alignment, a driver swap), not performance.

### Consequences

- Good: the budget is likely met with an order-of-magnitude margin. The search is unchanged and tested against the JS oracle. No new third-party native code. 16 KB alignment is under our control.
- Bad: a second native module to land before the freeze. The iOS half is unverified on this Windows machine (no Mac), like the key-escrow Swift. The int8/bit layout becomes a native ABI, so changing it needs a native build.
- Neutral: memory use is the same as option 1 (the arrays are shared, not copied).

### Confirmation

- A differential property test runs native against JS over the same arrays, giving the same top-k and ties (on-device dev drill; Jest uses the JS oracle).
- BENCH-MEM-RETRIEVE (vector stage) p95 ≤ 25 ms at 10k, run on RefDevice-A, is the gate.
- The CI 16 KB `.so` alignment check (W6) covers the new module.

## Open items (need O or the founder)

- RefDevice-A is not in hand. Every on-device number above is an emulator indication or UNVERIFIED.
- Ownership: `docs/adr/**` is O-owned. W2 proposes this file in the W2-S1 PR, and O may renumber it.
- Native freeze capacity: W2-S2 (retrieval) would carry the module. It is not implemented in W2-S1 by design.

## References

- docs/spikes/M0-spikes.md §6
- docs/engineering/ALGORITHMS.md H5 and A1
- ADR-0009
- sqlite-vec: https://github.com/asg017/sqlite-vec
- op-sqlite: https://github.com/op-engineering/op-sqlite
- Android 16 KB pages: https://developer.android.com/guide/practices/page-sizes
