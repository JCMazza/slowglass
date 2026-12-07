# Writing the complexity budget

Sources: SPEC-PROCESS §8, `docs/engineering/ALGORITHMS.md` §1-2, STANDARDS §15.

## The row

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|

- **Operation:** a verb phrase naming one hot path ("rank retrieval candidates").
- **Runs when:** the trigger and frequency ("after each turn and at send"). Frequency decides whether it is hot.
- **Input bound:** an explicit cap, `n <= 20_000`. If you can't bound it, the design isn't done: add a cap, paging or a budgeted cut-off.
- **Time and space:** big-O in terms of the bounded inputs, including hidden factors (dimension d, candidate count k).
- **Data structure and algorithm:** name them in §6.4 with "why this one" (for example a heap top-k over a sort because k <= 16 and m <= 20k).
- **p95 budget:** milliseconds on **RefDevice-A** (a Galaxy A16/A25-class Android, 4-6 GB RAM, Hermes treated as an interpreter, roughly 5-20x slower than V8 for tight loops). Mark it UNVERIFIED until the device bench confirms it.
- **Resident memory:** what stays in RAM. App limits: foreground PSS 300 MB or less, JS heap 120 MB or less, all resident algorithm structures 15 MB or less in total.
- **Bench ID:** `BENCH-<AREA>-<NAME>`, with a `*.bench.ts` and a scenario on the dev bench screen at the declared bound with seeded inputs.
- **On breach:** a concrete degrade path ("fall back to FTS-only ranking") or "ADR trigger".

## Worked rows (from ALGORITHMS.md)

| Operation | Runs when | Input bound | Time | Space | p95 | Bench |
|---|---|---|---|---|---|---|
| Crisis pre-screen | every user message | text up to 8k chars, up to 3k patterns | O(n + z) Aho-Corasick, CSR typed arrays prebuilt at build time | O(sum of pattern lengths), about 1.1 MB | 2 ms or less per 8k chars | BENCH-SAFE-AC |
| SSE decode and dispatch | every chunk | event up to 64 KB | O(c) incremental splitter, zod union, switch | O(max event) | 0.3 ms or less per 4 KB | BENCH-CHAT-SSE |
| Forget | on demand | up to 10 versions per note | O(v log N + d) | O(1) | 250 ms or less | deletion coverage test |
| Memory write gate | per extracted candidate | quote up to 200 chars | O(q) | O(1) | 1 ms or less | BENCH-INJ-GATE |
| Rig frame | every frame | up to 48 bones, about 150 vertices | O(B*K + B + V*2) | preallocated | under 0.5 ms | rig frame bench |

## In code

- Hot paths live in `src/hot/**` of their package.
- Each export carries JSDoc tags (a local lint rule enforces them):

```ts
/**
 * @complexity time O(m*k) (k <= 16); space O(k)
 * @bounds m <= 20_000, k <= 16
 */
```

- Inside hot loops: no allocation (preallocate typed arrays), no closures, no `Array.prototype.sort` beyond the bounded candidate set, no regex alternation over a lexicon, no zod parsing per element.

## Measurement

1. **Correctness:** fast-check properties (differential against an obvious oracle, metamorphic, model-based) in CI.
2. **Relative performance:** Vitest `*.bench.ts` against a stored baseline. The 15% gate applies only on the self-hosted Windows runner; shared runners are report-only.
3. **Absolute performance:** the dev bench screen on RefDevice-A, run by W6 before each store build, with results in `docs/perf/YYYY-MM-DD-<device>.md`.

If a budget can't be met, amend the spec (or write an ADR for a budget exception). Never loosen the bench silently.
