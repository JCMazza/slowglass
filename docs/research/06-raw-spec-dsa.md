# 06 (raw) — Spec-driven process + data structures & algorithms for hot paths

Workstream topic: `spec-dsa`. Date: 2026-12-06. Author: research subagent (Opus 5.5).
Status: raw research input for the orchestrator. It is not yet an ADR.

Founder overrides applied here (they win over `docs/PLAN.md`): local-first with parity, privacy consent, free-first, model-agnostic `ModelProvider` port ("so we should be an easy adapter"), humane rate limiting, and engineering quality (specs first, Result types, complexity declared on every hot path).

How claims are marked:
- **[V]** means checked against a source in this session. The URL is given.
- **[UNVERIFIED]** means it comes from reasoning, an estimate, or memory. Measure it or check it before relying on it.

Note on method: WebFetch was failing in this session (a model-access error). The checks used Context7 (official docs for fast-check, Reassure, op-sqlite, sqlite-vec and SQLite) and WebSearch result extracts. Primary-source pages were not opened directly. Where only secondary sources agreed, this doc says so.

---

## Part A — Spec-driven development for an agentic team

### A1. What the current tools actually do

| Tool / method | What it is | Verified facts | What Slowglass takes from it |
|---|---|---|---|
| **GitHub Spec Kit** | An open-source CLI (`specify-cli`) with agent slash commands | **[V]** MIT licence. Latest release is 1.4.8 (Dec 4, 2026); 1.0.0 shipped Aug 2026. Installs with `uv tool install specify-cli --from git+https://github.com/github/spec-kit.git`, then `specify init --here --integration claude`. Commands: `constitution → specify → (clarify) → plan → (checklist) → tasks → (analyze) → implement (→ converge)`. Writes `.specify/memory/constitution.md` and `specs/NNN-slug/{spec.md, plan.md, research.md, data-model.md, contracts/, tasks.md}`. Only `specify` must come before `plan`. In Claude Code the commands are spelled `/speckit-specify`. Sources: [repo](https://github.com/github/spec-kit), [spec-driven.md](https://github.com/github/spec-kit/blob/main/spec-driven.md), [releases](https://github.com/github/spec-kit/releases), [qa.tech guide](https://qa.tech/blog/github-spec-kit) | The **constitution** idea. **Numbered spec folders.** Spec→plan→tasks separation. `analyze` as a consistency gate. It is free, so it fits the free-first rule. |
| **Kiro** (AWS IDE) | A spec workflow inside the IDE | **[V]** Three files under `.kiro/specs/<feature>/`: `requirements.md` (EARS), `design.md`, `tasks.md`. Tasks run in dependency waves. On GA, Kiro added "property-based testing for spec correctness": it extracts *correctness properties* from EARS requirements and turns them into PBTs (Hypothesis in its examples). Each design property cites "Validates: Requirements 2.1, 2.3". Its own docs say PBT is evidence, not proof. Sources: [kiro feature-specs](https://kiro.dev/docs/specs/feature-specs/), [Kiro PBT blog](https://kiro.dev/blog/property-based-testing/) | **EARS requirements** plus **numbered correctness properties linked to requirement IDs**. We don't adopt the IDE: it would be a paid or proprietary dependency, and PBT generation only runs in the IDE. |
| **EARS** (Mavin et al., Rolls-Royce, RE'09) | Templates for writing requirements | **[V]** Five patterns. Ubiquitous: "The S shall R". State-driven: "While P, the S shall R". Event-driven: "When T, the S shall R". Unwanted behaviour: "If T, then the S shall R". Optional feature: "Where F, the S shall R". Patterns can be combined (While + When). Clauses always appear in that order. Advice: use the If/Then pattern rather than negations. Sources: [alistairmavin.com/ears](https://alistairmavin.com/ears/), [Wikipedia](https://en.wikipedia.org/wiki/Easy_Approach_to_Requirements_Syntax) | The required requirement syntax. Each SHALL gets an ID and at least one test. |
| **ADRs, MADR 4.0** | Markdown decision records | **[V]** MADR 4.0.0 (2024-09-17), licensed MIT or CC0. Minimal sections: title, Context and Problem Statement, Considered Options, Decision Outcome (with Consequences and Confirmation). Optional: Decision Drivers, Pros and Cons, More Information, plus YAML front matter (status, date, decision-makers). Source: [adr.github.io/madr](https://adr.github.io/madr/) | Use the **MADR minimal** template for `docs/adr/NNNN-*.md`. The "Confirmation" section names the CI check that enforces the decision. |
| **Contract-first (zod 4)** | Schemas are the single source of truth | **[V]** zod 4 has a native `z.toJSONSchema()` that outputs draft 2020-12 by default. It drops `.refine()` and can't express transforms. Source: [zod.dev/json-schema](https://zod.dev/json-schema), via [search extract](https://www.buildwithmatija.com/blog/zod-v4-gemini-fix-structured-output-z-tojsonschema). **[UNVERIFIED]** `zod-fast-check` supports zod v4: its README says zod ≥3.5 and its types are v3 ([repo](https://github.com/DavidTimms/zod-fast-check)). | Contracts land first, in a frozen-interface PR by O. JSON-Schema snapshot diffs check compatibility. Write fast-check arbitraries **by hand** next to each schema in `packages/contracts/src/arbitraries/` instead of relying on zod-fast-check. |
| **fast-check** | Property-based and model-based testing in TS | **[V]** `@fast-check/vitest` provides `test.prop([...])` / `test.prop({...})`. Model-based testing uses `fc.commands([...], {size:'+1'})` + `fc.modelRun(setup, cmds)` with `Command{check, run, toString}`. Source: [fast-check docs via Context7](https://github.com/dubzzz/fast-check/blob/main/website/docs/advanced/model-based-testing.md) | Every correctness property becomes a `test.prop`. Stateful stores (outbox, notebook, rate limiter, scheduler reconcile) get **model-based tests**. |
| **Reassure** (Callstack) | Render and function perf regression for React / RN under Jest | **[V]** `measureRenders(ui, {runs, warmupRuns, scenario, wrapper})` and `measureFunction(fn, {runs, warmupRuns})`. CI runs `reassure --baseline` on the base branch, then `reassure` on the PR, and posts a Danger report. `reassure check-stability` should show <5% noise; 10% or more is too noisy. Source: [callstack/reassure README](https://github.com/callstack/reassure/blob/main/packages/reassure/README.md) | It catches **relative** regressions (render counts, durations) in CI. It runs in Node/V8 under Jest, so it says **nothing absolute about Hermes on a phone**. Absolute budgets need the on-device bench screen (A5). |

### A2. Recommended Slowglass spec system ("Slowspec"): lightweight, free, agent-friendly

**Layout.** This is Spec Kit's folders with Kiro's file split. Plain markdown in the repo, so CI doesn't need the tool.

```
specs/
  constitution.md                 # ≤1 page, owned by O (frozen interface)
  _templates/{spec,design,tasks}.md
  012-memory-retrieval/
    spec.md                       # WHAT + WHY: EARS reqs, properties, budgets, privacy, errors
    design.md                     # HOW: contracts, ports, DS&A table, sequence, ADR links
    tasks.md                      # waves of tasks, each citing requirement IDs
docs/adr/NNNN-*.md                # MADR-minimal; specs link ADRs, ADRs never link tasks
```

`specify-cli` is optional. Agents may run `/speckit-specify` locally, but the templates below are canonical and CI checks only the files.

**`constitution.md`: the articles every spec is checked against** (proposed; O owns it):
1. **Local-first with parity.** Data stays on the device unless keeping it local would make Hollis measurably dumber or slower. Any spec that moves something off-device must say what quality it would lose locally, with an eval or bench number.
2. **Hollis finishes his thought.** No limiter, quota or error path may cut a reply mid-stream. Limits apply only *between* turns.
3. **Safety is never paywalled, metered or network-dependent.** The crisis pre-screen and crisis card work offline.
4. **Model-agnostic.** No spec may name a vendor model outside an adapter or a config entry. Budgets come from `ModelCapabilities`.
5. **Errors are values.** Pure packages return `Result<T, E>`, where `E` is a tagged union from the error taxonomy. Only adapters and boundaries use `try/catch`.
6. **Complexity is declared.** Every hot-path function declares time and space complexity, the bound on its input size, and a p95 budget on the reference device.
7. **Specs come before code.** A PR that adds behaviour cites spec requirement IDs. A spec PR merges before, or together with, its first code PR.

**`spec.md` template** (target ≤2 pages; enforce with a line-count lint at ~250 lines):

```markdown
---
id: SPEC-012
title: Memory retrieval ranking
status: draft | proposed | accepted | implementing | verified | superseded-by:SPEC-0xx
owner: W2            # workstream
reviewers: [O, human-if: safety|prompt|migration|paywall]
adrs: [ADR-0007]
flags: [mem_hybrid_v1]
---
## Problem (2–4 sentences)  ## Non-goals
## Requirements (EARS, one per line, stable IDs)
- SG-MEM-001 (event)    When a turn completes, the Brain shall compute the next-turn working set within 150 ms p95 on RefDevice-A.
- SG-MEM-002 (unwanted) If a fact is tombstoned, then the Brain shall never return it or any fact whose content hash matches.
- SG-MEM-003 (state)    While off-the-record is on, the Brain shall not write episodes or ledger units.
- SG-MEM-004 (optional) Where on-device embeddings are unavailable, the Brain shall rank with BM25+recency+pin only.
## Correctness properties (each → ≥1 fast-check test; cites reqs)
- P1 (SG-MEM-002): ∀ store, query: result ∩ tombstoned = ∅
- P2 (SG-MEM-001): |result| ≤ k and result is sorted by score desc, ties by id asc (determinism)
## Error taxonomy (tagged union members this feature may return)
## Privacy & data placement (data classes, where stored, local-vs-cloud parity argument)
## Performance budget (input bounds, time p95, memory peak, on RefDevice-A)
## Acceptance (evals / Maestro flows / bench ids)
```

**`design.md`**: contracts touched (zod names), ports used, a **DS&A table** (structure | operation | time | space | n-bound | why this one), a sequence sketch, failure modes mapped to the error taxonomy, and the ADRs created.

**`tasks.md`**: waves (`## Wave 1 (parallel)`), and each task carries `[SG-MEM-001, P2]`. Agents tick `[x]` as tasks finish (Spec Kit convention).

**Lifecycle and gates**

| State | Entered when | Gate (CI or human) |
|---|---|---|
| draft | The agent opens a spec-only PR, `spec(012): …` | `spec-lint`: front matter valid, every requirement matches an EARS regex, IDs unique |
| proposed | The PR is ready for review | O reviews. A human reviews if the `reviewers` list has a human trigger (safety, prompt, migration or paywall, matching PLAN's human-review list) |
| accepted | The spec PR merges | Contract changes follow the O protocol (one contracts PR in flight) |
| implementing | The first code PR cites the spec | `spec-trace`: each code PR touches ≥1 requirement ID |
| verified | Every SHALL has a test and every budget has a bench | `spec-trace --strict`: each `SG-*` ID appears in ≥1 test title, each `P*` in a `test.prop`, each budget in a bench id |
| superseded | A new spec replaces it | The old spec keeps its IDs. New IDs are new numbers, and IDs are never reused |

**Traceability, with no paid tooling:** `scripts/spec-trace.ts` (~120 LOC) greps `SG-[A-Z]+-\d{3}` across `specs/**/spec.md` and across `**/*.test.ts`, `*.bench.ts`, `evals/**`, `.maestro/**`. It fails on (a) a requirement with no test, (b) a test citing an unknown ID, or (c) an accepted spec with unchecked tasks after `verified`. It is cheap: O(total file bytes) with one regex pass.

**Mini-spec path** for small changes (a bugfix or a change under one day): the PR description carries 1–5 EARS lines with new IDs added to an existing spec. That keeps the process light.

**Agent rules to add to CLAUDE.md** (a proposal; CLAUDE.md is frozen and owned by O):
- Read `constitution.md` and the spec before coding. Cite IDs in commit bodies.
- Never edit an accepted spec's requirements in a code PR. Open a `spec(NNN):` amendment PR instead.
- Hot-path code lives under `src/hot/**` in each package. A custom ESLint rule (proposal, `local/require-complexity-doc`) requires JSDoc `@complexity` and `@bounds` tags on its exports.

### A3. Error taxonomy convention for the DS&A modules

Every algorithm below is a **pure function in `packages/companion-brain` or `packages/core`**. Each returns `Result<T, E>` (a tiny in-house `ok/err` type; no dependency needed), where `E` is a discriminated union, for example:

```ts
type PackError =
  | { kind: 'MandatoryOverflow'; needed: number; budget: number }   // persona+pressed+safety don't fit
  | { kind: 'InvalidBudget'; budget: number };
type RetrievalError = { kind: 'IndexUnavailable'; index: 'fts' | 'vec' } | { kind: 'EmbeddingModelMismatch'; have: string; want: string };
```

Degradation is explicit. For example, `IndexUnavailable('vec')` makes the caller fall back to BM25+recency (SG-MEM-004). It must never throw.

### A4. Testing pattern per hot path

| Technique | Where |
|---|---|
| **Differential PBT** (fast algorithm vs a naive oracle) | Aho-Corasick vs `indexOf` over all patterns; bounded heap vs full sort; GCRA vs a simulated token bucket; packer vs exhaustive search for n ≤ 12 |
| **Model-based PBT** (`fc.commands`) | Outbox (enqueue, send ok/fail, crash, restart), Field Notes (Amend/Strike/Press/Forget/undo), notification reconcile, rate limiter |
| **Metamorphic PBT** | Retrieval: adding an irrelevant item never removes a pinned item. Packing: a bigger budget gives a superset of the value. Patterns: permuting the order of a cycle's check-ins leaves the result unchanged |
| **Bench** | `vitest bench` for pure packages in CI as a relative check ([UNVERIFIED] that `vitest bench` is stable in the Vitest version M0 pins). Reassure `measureFunction` and `measureRenders` for RN components. An on-device bench screen for absolute numbers |

### A5. Reference device and absolute budgets

- **RefDevice-A** [UNVERIFIED specs; pick a real unit and record it in an ADR]: a 2024–2025 mid-range Android phone, for example the Galaxy A16/A25 class, with 4–6 GB RAM, 2× Cortex-A76/A78 + 6× A55, and Android 14+. **Floor device:** 4 GB RAM.
- **JS engine:** Hermes V1 has been the default since RN 0.84 ([V] [RN 0.84 blog](https://reactnative.dev/blog/2026/02/11/react-native-0.84)). Whether it has a JIT is **not confirmed** by any official source. Assume interpreter-class speed for tight loops: **[UNVERIFIED] roughly 5–20× slower than Node/V8**. That gap is why Reassure and Vitest numbers can't be absolute.
- **On-device bench screen** (dev builds only, under `app/(dev)/bench`): it runs each `*.bench` scenario with fixed seeded inputs at the declared n-bounds and reports p50/p95. W6 runs it on RefDevice-A before each store build and records the results in `docs/perf/`. It needs no paid service. (Flashlight was in the post-launch list; it is optional.)
- **App-level memory budget (proposal):** foreground PSS ≤ 300 MB, of which the JS heap is ≤ 120 MB. The on-device embedding model, when loaded (≈150 MB on Android per the ExecuTorch docs below), is loaded **only** during background indexing and released after 60 s idle. So the peak during indexing is ≈ 450 MB on a 4 GB device. [UNVERIFIED] that this is safe from the low-memory killer; measure it.

---

## Part B — Data structures and algorithms per hot path

**Overall budget summary (RefDevice-A, p95, Hermes). All of these are [UNVERIFIED] targets, to be confirmed on the bench screen.**

| Hot path | Runs | Input bound | Algorithm | Time | Space | p95 budget | Resident memory |
|---|---|---|---|---|---|---|---|
| Crisis pre-screen | Every user message, device **and** relay | text ≤ 8k chars, lexicon ≤ 3k patterns | Aho-Corasick over 2 normalized views | O(n + z) | O(Σ\|p\|) | ≤ 2 ms | ≤ 1 MB |
| Retrieval ranking | After turn N, in the background | candidates m ≤ 150, corpus N ≤ 20k | FTS5 bm25 + exact vec KNN + RRF + recency/pin + bounded top-k (+MMR) | O(N·d) KNN in C, O(m log k) fusion | O(m + k) | ≤ 60 ms excluding embedding | ≤ 2 MB transient |
| Context packing | Each turn | items n ≤ 200 | mandatory-first + greedy value/token + best-single fix | O(n log n) | O(n) | ≤ 3 ms | negligible |
| Anti-repetition (avoid list) | Each turn | ledger U ≤ 2k units | top-k by topic sim + recency, packed to 300 tokens | O(U log k) | O(k) | ≤ 5 ms | negligible |
| Anti-repetition (check) | Async after each turn; blocking for unstreamed text | ledger ≤ 5k units | MinHash k=64 + LSH 16×4 (in SQLite), exact Jaccard verify; Bloom for verbatim 8-grams | O(s·k + b·log U + c) | 256 B/unit sig | ≤ 10 ms | Bloom ≤ 256 KB |
| Pattern detection | On check-in or dose log (incremental) | S ≤ 12 symptoms, W = 8 cycles | per-cycle argmax + mode + exact null-model threshold; median/MAD | O(S·W·7) | O(S·W) | ≤ 5 ms | negligible |
| Notification planning | On foreground, data change, background task | candidates n ≤ 300, slots B = 48 | filter → per-day caps → bounded top-B → set diff reconcile | O(n log B) | O(n) | ≤ 20 ms + native calls | negligible |
| Outbox | Every network command | pending ≤ 1k | append-only SQLite log, UUIDv7 keys, per-lane FIFO | O(log N) per op | O(pending) | ≤ 2 ms per op | 0 (on disk) |
| Rate limiting | Every relay request (edge) | 1 key | GCRA ×2 (rate, cost) in a per-install Durable Object | O(1) | 16 B per key | ≤ 1 ms CPU | — |
| Field Notes bitemporal | Notebook, Receipts, retrieval filters | ≤ 20k versions | B-tree (subject, predicate, valid_from) + partial "current" index; R*Tree only if N > 50k | O(log N + r) | O(N) | ≤ 5 ms | 0 (on disk) |
| Streaming render | Every delta (30–100/s) | reply ≤ 2k tokens | rAF/50 ms coalescing, frozen paragraphs, O(1)-per-char tag parser | O(Δ) per flush | O(reply) | ≤ 4 ms JS per flush | ≤ 100 KB |

### B1. Memory retrieval ranking: hybrid BM25 + vector + recency + pin, bounded top-k

**Where it runs (local-first).** Everything sits in the encrypted on-device DB: Field Notes, episodes and the utterance ledger. This replaces the plan's server-side `get_chat_context` and worker-computed `working_set`. The "compute after turn N, read on turn N+1" shape is kept, so send latency doesn't grow (constitution art. 1, parity).

**Storage engine. Verified building blocks:**
- op-sqlite package-level flags `"sqlcipher": true`, `"fts5": true`, `"sqliteVec": true` and `"rtree": true` **[V]** ([op-sqlite install docs](https://github.com/op-engineering/op-sqlite/blob/main/docs/docs/installation.md)). SQLCipher can't be combined with `libsql`, `turso` or `iosSqlite` **[V]**. **SQLCipher + sqliteVec together is not documented either way. [UNVERIFIED]** The podspec reads the flags independently ([podspec](https://github.com/OP-Engineering/op-sqlite/blob/main/op-sqlite.podspec)). **M0 spike required:** build both platforms with both flags and run a vec0 KNN on an encrypted DB. Fallbacks, in order: (a) expo-sqlite's `useSQLCipher` + `withSQLiteVecExtension`, which the search extract says exist **[V, secondary]** ([Expo SQLite docs](https://docs.expo.dev/versions/latest/sdk/sqlite/)); (b) keep vectors in a plain BLOB column and brute-force KNN in a JSI/C++ or WASM helper; (c) BM25-only (SG-MEM-004).
- FTS5 `bm25(table, w1, w2…)` returns **lower = better**. k1 = 1.2 and b = 0.75 are hard-coded. Column weights are supported **[V]** ([sqlite.org/fts5](https://www.sqlite.org/fts5.html)).
- sqlite-vec `vec0` does exact KNN with `WHERE emb MATCH :q AND k = 50`. It supports partition keys (unneeded on a single-user device), `int8` and `bit[]` types, and `vec_quantize_binary()` **[V]** ([sqlite-vec vec0 docs](https://github.com/asg017/sqlite-vec/blob/main/site/features/vec0.md)).
- On-device embeddings: react-native-executorch `useTextEmbedder(models.textEmbeddings.ALL_MINILM_L6_V2.DEFAULT)`. The model is 384-d and English, with a 254-token maximum. Size is 86 MB (fp32 XNNPACK); the Core ML int8 build is 22.8 MB. Inference is 54 ms on a Galaxy S24 and 16–19 ms on recent iPhones. Memory is ~150 MB on Android and 190 MB on iOS. **[V, docs via search extract]** ([RNE text embeddings](https://docs.swmansion.com/react-native-executorch/docs/0.5.x/hooks/natural-language-processing/useTextEmbeddings), [PR #1465](https://github.com/software-mansion/react-native-executorch/pull/1465)). **[UNVERIFIED]** On RefDevice-A, expect ~100–200 ms per embed. That is fine in the background but **not** on the send path.

**Parity argument (local vs hosted embeddings).** MiniLM-L6 is weaker than large hosted embedders. But (1) per-user corpora are tiny, so BM25 does most of the work on names and entities ("Mara", "Ozempic", "Thanksgiving"); (2) RRF hybrid is robust when one ranker is weak; (3) the LLM reads only the top 8 anyway. **Gate:** the memory eval (≥90%, PLAN) must pass with local embeddings. If it fails, an `EmbeddingProvider` port allows a *stateless* hosted embedding through the relay as a config switch (text in transit only, never stored). That is the same adapter pattern as `ModelProvider`. Store `embedding_model` on every vector row, **[V]** as the plan already requires; a model switch triggers a background re-embed at O(N) cost.

**Algorithm (`rankMemory`):**

```
inputs: query text q (the last user turn + open-thread titles), now, k = 8
1. Hard filters (SQL WHERE, not scoring): status ∉ {struck, tombstoned}, not off-record,
   topic-boundary(Never) excluded, sensitivity allowed for route.
2. Candidate generation (in C via SQLite):
   L_bm25 = FTS5 top 50 by bm25(notes_fts, 3.0 /*subject*/, 1.0 /*text*/)
   L_vec  = vec0 top 50 by distance to embed(q)          (skip if no embedder → SG-MEM-004)
   L_pin  = all Pressed (cap 30)      L_recent = last 20 touched
   C = union (m ≤ 150), deduped with a Map<id, Cand>  — O(m)
3. Score each c ∈ C:
   rrf(c)  = Σ_{L ∈ {bm25,vec}} 1/(60 + rank_L(c))       (k=60, Cormack et al. 2009)
   rec(c)  = exp(−(now − last_seen(c)) / τ_kind)          τ: episode 14 d, fact 90 d
   s(c)    = w1·rrf/rrf_max + w2·rec + w3·pin + w4·ink + w5·threadMatch − w6·injectedLastTurn
4. Top-k: bounded selection (below). Optional MMR re-rank (λ=0.7) over the top 3k using stored vectors.
5. Deterministic tie-break: score desc, then id asc (byte-identical prompts → stable cache behaviour).
```

- RRF with k=60 comes from Cormack, Clarke and Büttcher (SIGIR 2009). It is rank-only, so it needs no score calibration between bm25 (negative and unbounded) and cosine. **[V]** ([summary of the paper](https://bigdataboutique.com/blog/reciprocal-rank-fusion-how-it-works-and-when-to-use-it)). Weights w1..w6 are **[UNVERIFIED]**; tune them on the memory eval set and keep them in config, not code.
- **Bounded top-k.** JS has no heap. Use a **min-heap of size k over a parallel `Float64Array` scores + `Int32Array` ids**: O(m log k) time, O(k) space. When k ≤ 16 and m ≤ 150, **insertion into a sorted array of length k** is O(m·k) worst case, ≈ 1.2k comparisons; it is branch-predictable and allocation-free, and in practice faster than a heap. Implement both behind one `topK(scores, k)` function. Choose by `k ≤ 16`, and prove equivalence with a differential PBT against `sort().slice(0,k)`.
- **Vector cost.** At N = 20k × d = 384 float32, brute-force KNN is ≈ 7.7 M multiply-adds in C. [UNVERIFIED] that's ≈ 5–15 ms on A76-class cores. Storage is 30.7 MB float32, **7.7 MB int8**, or 0.96 MB binary. Recommendation: float32 until N > 20k, then int8 storage with a float re-rank of the top 50. 20k items is roughly 10 years of heavy use (about 5 notes plus 1 episode per day).
- **Totals:** time ≈ FTS (≤10 ms) + KNN (≤15 ms) + fusion O(m log k) (<1 ms) + MMR O(k·3k·d) = 8·24·384 ≈ 74k ops (<2 ms). Transient memory is O(m) ≈ 150 candidates × ~100 B = 15 KB, plus query vector reads.

### B2. Context packing into a token budget (greedy knapsack by value per token)

**Budget comes from the adapter, never hard-coded** (founder req. 4):
`B_mem = min(cfg.memoryBudget, caps.contextWindow − caps.maxOutputReserved − est(prefix) − est(history) − margin)`, where `caps` is the `ModelCapabilities` descriptor.

**Token estimation is per provider.** For current Claude models there's no offline tokenizer; the exact count comes only from the free `/v1/messages/count_tokens` endpoint **[V]** ([Anthropic skills token-counting](https://github.com/anthropics/skills/blob/main/skills/claude-api/shared/token-counting.md)). tiktoken undercounts Claude tokens by ~15–20% **[V, same source]**, and newer Claude tokenizers produce more tokens for the same text **[V, secondary]**. Design:
- Each adapter exposes `estimateTokens(text): number` as `ceil(utf16Len / cpt)`. `cpt` (characters per token) is learned with an EWMA from the `usage.input_tokens` reported back after each turn: `cpt ← 0.9·cpt + 0.1·(chars/actual)`. The default starting value is conservative, **[UNVERIFIED] 3.0**.
- `margin = 0.15 · est(total)` until the EWMA has seen 20 turns, then 0.08. This is O(1) per estimate; there's no tokenizer in the bundle, which saves MBs.
- On-device models (llama.rn / ExecuTorch) can expose an exact `tokenize()`. The capability flag `exactTokenizer: true` switches the margin to 0.

**Algorithm (`packContext`):**
```
M = mandatory items (persona-overlay refs, Pressed notes up to their own sub-budget, boundaries,
    banned words, cycle/Week Dial summary, safety state, avoid list ≤ 300 tok)
if Σ cost(M) > B: drop Pressed notes by (oldest pressedAt) until it fits; if still over → err MandatoryOverflow
O = optional (ranked memories, episodes, threads), value v_i = rank score, cost c_i = est tokens
sort O by v_i / c_i desc (ties: v desc, id asc)                       O(n log n)
greedy add while fits; then one "fill" pass over the skipped items in the same order  O(n)
best-single fix: if max_i v_i (fits alone) > Σ greedy value → use {i}        (classic ½-approx guarantee for 0/1 knapsack)
render in a canonical order (kind, then id) — NOT value order — so turn text is deterministic
```
- Complexity: O(n log n) time, O(n) space, with n ≤ 200 and <3 ms.
- An **exact DP** would be O(n·B) = 200 × 1,500 ≈ 300k cells (Uint16 tables ≈ 600 KB), so it is also affordable. It isn't worth it, because values are heuristic. Greedy is also *explainable* for Memory Receipts ("included because: high relevance per token").
- Properties: P1 never exceeds B. P2 every mandatory item is present, or the result is `MandatoryOverflow`. P3 value is monotone in B (metamorphic). P4 the result is a deterministic function of its inputs. P5 it is within ½ of exhaustive search for n ≤ 12 (differential).
- Where memory goes: into the user turn as tagged data (PLAN / ADR "memory-as-data"). Each adapter's `formatMemoryBlock()` chooses the syntax (XML tags for Claude, other formats for other models): per-provider prompt formatting, with the packer staying generic.

### B3. Anti-repetition: shingles + MinHash/LSH + Bloom over the utterance ledger

**Two jobs, kept separate:**
1. **Prevention (pre-generation, every turn): build the avoid list.** Candidate units are ledger rows of kind {question, joke, story, opener, sign-off, catchphrase}. Score = topical similarity to the current turn (FTS5 bm25 on `ledger_fts`, plus cosine if an embedding exists) + recency + kind weight. Select with the bounded top-k from B1, then pack to ≤300 tokens with the packer from B2. Cost is O(U log k) with U ≤ 2k, which takes ≤5 ms. This keeps streaming intact: no regeneration of streamed text **[PLAN 1A.1]**.
2. **Detection** runs (a) asynchronously after each streamed turn, for the CI metric and next-turn feedback, and (b) **blocking** on unstreamed text: proactive notes, session openers, and the line after a goodbye. On a hit, regenerate once with an explicit avoid list. If it still hits, use a template line.

**Lexical near-duplicate detection:**
- **Normalization:** NFKC → casefold → strip punctuation → collapse whitespace. **Shingles:** character 5-grams. A 70-character sentence gives ≈ 66 shingles. Character shingles hold up better than word 3-grams on short texts: a 12-word sentence yields only ~10 word 3-grams, which is too few for a stable Jaccard.
- **MinHash, k = 64.** Use one 32-bit base hash (FNV-1a or Murmur3 over the shingle) and 64 universal re-hashes `(a_i·h + b_i) mod p`. Signature = 64 × uint32 = **256 B per unit**. Cost per unit ≈ 66 × 64 ≈ 4.2k multiply-mods (<1 ms). Estimator error is SE = √(J(1−J)/k) ≤ 1/(2√64) = **0.0625** **[V]** (Broder 1997; [error derivation](https://apps.lamida.org/probably/minhash/)).
- **LSH banding, b = 16 bands × r = 4 rows.** The candidate threshold is ≈ (1/b)^(1/r) = 0.5. P(candidate | J=0.8) = 1 − (1 − 0.8⁴)¹⁶ ≈ **0.9998**, and P(candidate | J=0.3) = 1 − (1 − 0.3⁴)¹⁶ ≈ **0.12**. These numbers are arithmetic, not sourced.
- **Store the bands in SQLite, not JS memory:** `lsh(band INTEGER, bucket INTEGER, unit_id INTEGER, PRIMARY KEY(band,bucket,unit_id)) WITHOUT ROWID`. A lookup is 16 index probes, O(16 log U), and adds 0 MB to the JS heap. For U = 5k, that's 80k rows ≈ 1.5 MB on disk.
- **Verify** candidates with an exact Jaccard on the stored shingle-hash sets: O(c·s) with c candidates and s ≈ 66. Flag at J ≥ 0.6 (**[UNVERIFIED]** threshold; tune it against human labels in the eval suite).
- **Semantic repeats** (same joke, different words) are caught by embedding cosine ≥ 0.9. That's the concept's CI gate. The vectors are already stored for B1, so it costs nothing extra.
- **Bloom filter for verbatim catchphrases.** Store all assistant word 8-grams. For n = 200k 8-grams a year at a 1% false-positive rate, m ≈ 9.59 bits/item ≈ **240 KB**, with k = 7 hashes (standard formula p = (1 − e^{−kn/m})^k). It powers the cheap metric "share of reply 8-grams seen before" over the *whole* history, beyond the 2k-unit window. A Bloom filter can't delete, and **forget or wipe must remove derived data**. So rebuild it from the ledger in O(N) after any forget, topic wipe or full wipe. That's a privacy requirement (SG-MEM-0xx), not an optimization.
- **SimHash: rejected for this use.** 64-bit SimHash with Hamming distance ≤3 is proven on web pages (Manku, Jain, Das Sarma, WWW 2007) **[V]** ([Google Research](https://research.google/pubs/detecting-near-duplicates-for-web-crawling/)). For ~10–15 token sentences, the fingerprint is dominated by a few features and gets noisy **[UNVERIFIED reasoning]**. MinHash + exact verify is both more accurate and still cheap at this scale.

### B4. Crisis lexical pre-screen: Aho-Corasick automaton

**Requirement (PLAN 1A.10):** a synchronous pre-screen under 10 ms that gates routing and works during an LLM outage. **Local-first strengthens this:** it runs **on the device before any network call**, so the crisis card shows offline. A copy runs on the relay as defence in depth. One shared pure package, `companion-brain/safety/lexicon`, compiles for both Hermes and workerd.

**Why Aho-Corasick:** it matches P patterns in O(n + z) for text length n and z matches, independent of P. A giant regex alternation risks backtracking blow-ups (ReDoS) and slows down as the lexicon grows **[standard result, Aho & Corasick 1975]**.

**Library vs in-house.** Maintained options **[V]**: `@monyone/aho-corasick` (MIT, TS, zero dependencies, with a double-array `/fast` build) and `@jimtkelly/aho-corasick` (Nov 2026 releases with Unicode case-folding offset fixes) ([npm](https://www.npmjs.com/package/@monyone/aho-corasick), [GitHub](https://github.com/jamestkelly/aho-corasick)). **Recommendation: in-house, ~200 LOC, over typed arrays.** This is a safety-critical path. We control normalization and offsets, and avoid a supply-chain dependency. Correctness comes from a differential PBT against a naive `indexOf` oracle (`fc.string` × random lexicon subsets). If O prefers a dependency, `@monyone/aho-corasick` is an acceptable fallback.

**Normalization pipeline, O(n), two views:**
1. NFKC → full casefold → remove `\p{Cf}` (zero-width or format characters) → collapse runs of the same character to 2 ("sooooo" → "soo") → collapse whitespace. Keep an offset map back to the original text for evidence highlighting.
2. **Leet-folded view:** 0→o, 1→i, 3→e, 4→a, 5→s, 7→t, @→a, $→s. This runs as a *second* pass because folding breaks real numbers ("took 2 shots"). Union the matches from both views.
3. Patterns carry `{category: self_harm|ed_behaviour|medical_emergency|dose_danger|abuse, severity: 1..3, wordBoundary: bool}`. Word-boundary checks run at match time, O(1) per match.
4. **Over-triggering by design.** Negation ("I'm not suicidal") is *not* handled lexically. The lexical layer is high-recall and only *escalates* (route → stronger model + parallel classifier). Severity 3 shows the card immediately. The classifier supplies precision. This fits recall ≥ 0.98.

**Data structure** (n_states ≈ Σ|p| ≈ 3k patterns × 20 chars = 60k):
- Trie edges in CSR form: `edgeStart: Int32Array(states+1)`, `edgeChar: Uint16Array(E)` sorted per state, `edgeTarget: Int32Array(E)`. Plus `fail: Int32Array(states)` and `outHead: Int32Array(states)` with a linked `outNext`/`outPattern` for dictionary-suffix outputs.
- Transitions: binary search over ≤ σ children, O(log σ), where σ is small after normalization. Fail-link walking is amortized O(1) per character.
- **Memory ≈ 60k × (4+4+4) + E × (2+4) ≈ 1.1 MB.** A `Map` per node would cost several MB on Hermes [UNVERIFIED].
- Build: BFS, O(Σ|p| · log σ). [UNVERIFIED] 10–30 ms on RefDevice-A. Build lazily at app start, off the first-frame critical path. The lexicon is versioned JSON data that can be updated over the air.
- **Budget: ≤ 2 ms p95 for 8k characters.** A 1k-character message is a few hundred µs [UNVERIFIED].

**Properties:** P1, differential completeness: every (pattern, position) the naive oracle finds, AC finds. P2, no match is reported outside a word boundary when `wordBoundary` is set. P3, output order is stable. P4, normalization is idempotent: norm(norm(x)) = norm(x).

### B5. Pattern detection across shot cycles: sliding windows and robust statistics

**Rule (concept):** state a pattern only after ≥3 cycles, show its evidence ("4 of your last 5 cycles"), and let Claude *describe* patterns but never infer them. Under local-first this runs **on the device** over the ledger. That keeps parity: it's the same SQL-style statistics, with no server.

**Data model:** cycle i = [dose_i, dose_{i+1}). Cycle day = **local calendar-day difference** in the user's time zone, not `floor(Δt/24h)`, which breaks on DST. Daily-pill users use the Week Ring anchor day. Per cycle and symptom, store a vector `sev[0..6]` of the maximum severity per day, with **null meaning not logged. Missing is not zero.**

**Statistics:**
1. **Peak day.** A cycle is *eligible* if it has ≥4 of 7 days logged. Peak = argmax(sev); ties count as a split vote. Over a sliding window of the last W = 8 eligible cycles (a **ring buffer** of cycle summaries, O(1) to push), find the mode day m with count c of n.
   - Claim it only if n ≥ 3 **and** c ≥ c_min(n), where c_min is precomputed from a null model: peak day uniform over 7 days, max-of-7-day-counts, α = 0.05.
   - Worked values from the binomial: n=3 → c=3 (P ≈ 7·(1/7)³ ≈ 0.02 ✓). n=5 → c=3 gives P ≈ 0.15 ✗, so c_min(5) = 4.
   - The full table for n ≤ 12 is a 13-entry constant, so lookup is O(1). Generate it with a script and test it with a Monte Carlo PBT. **[Arithmetic mine; verify with the script.]**
2. **Level shift** (for example, "food noise lower in days 4–6 than days 0–2"). Compare per-cycle medians, using the median of differences as a Hodges-Lehmann-style estimator, with MAD as the scale. Claim only if |Δ| ≥ 1 point on the 0–5 scale and the sign is consistent in ≥ c_min(n) cycles (a sign test). Robust statistics are chosen because logs are sparse and outliers (one awful day) are common. Thresholds are **[UNVERIFIED]**; tune them on synthetic fixtures with an eval.
3. **Confidence for display.** Wilson score interval on c/n. It's the numerically stable choice for small n.
4. **Feedback.** "That's wrong" suppresses the (symptom, statistic) pair for 4 cycles. "Keep watching" raises the evidence bar by 1.

**Complexity:** the recompute is incremental. A new check-in touches one cycle, O(7), plus a window refold O(W). A full recompute is O(S·W·7) ≈ 12·8·7 ≈ 700 ops. Space is O(S·W). The output is a typed `PatternEvidence {symptom, stat, day, c, n, wilsonLo}`, which is exactly what goes to the model.

**Properties:** P1, permutation invariance within a cycle. P2, never claims with n < 3. P3, adding a null (unlogged) day never creates a claim. P4, DST property tests around time-zone transitions (PLAN already asks for these).

### B6. Notification scheduling: priority selection under the iOS cap, local-only

**Platform facts:**
- iOS: Apple's (deprecated) `UILocalNotification` documentation says the system keeps the **soonest-firing 64** scheduled notifications and discards the rest, and that a repeating notification counts as one **[V]** ([Apple UILocalNotification](https://developer.apple.com/documentation/uikit/uilocalnotification)). `UNUserNotificationCenter` doesn't document the limit. `flutter_local_notifications` claims that on iOS 10+ it keeps the **64 most recently scheduled** instead **[V, conflicting]** ([pub.dev](https://pub.dev/packages/flutter_local_notifications)). **Design so the policy doesn't matter: never exceed 48 pending.**
- Android: there's a cap of about **500 concurrent alarms per app (UID)**. It's reported on Samsung, and on Android 12+ generally. Each expo-notifications scheduled notification is one alarm. Cancelled notifications have been seen to leak alarms in some libraries **[V, community sources]** ([flutter_local_notifications](https://pub.dev/packages/flutter_local_notifications), [Pillminder #335](https://github.com/pKondaszewski/Pillminder/issues/335), [expo #9382](https://github.com/expo/expo/issues/9382)). The same budget of 48 keeps us far below it. Check `adb shell dumpsys alarm` in the Maestro notification flow.

**Local-first parity:** Shot Day, supply (7 days before run-out), prior authorization (14 days before lapse), Visit Brief prep, Open-Thread follow-ups and pattern notes are **all derivable on the device**, so no push server is needed. **Better than parity:** "validate at send time" (PLAN) becomes "re-plan on every data change". Logging the dose, closing the thread or refilling the supply cancels the now-wrong notification immediately and locally. The Haiku "touch" on proactive notes is pre-generated when the app is foregrounded, through the relay. If none is ready, use the template. Content-free text stays the default.

**Algorithm (`planNotifications`) over horizon H = 14 days:**
```
1. Generate candidates (n ≤ 300): {id = hash(kind, entityId, localDate, contentVersion), fireAt, cls, score, expiresAt}
   cls: P0 safety/supply/PA · P1 Shot Day (+eve) · P2 user-requested follow-up · P3 proactive note
2. Filter O(n): quiet hours (shift to quiet-end if cls ≤ P1 else drop), opt-ins, backoff state
   (≥2 ignored → P3 cap halves; ≥4 ignored → only P0/P1), entitlement (free: P0/P1 + Shot Day notes).
3. Per-day caps for P3: bucket by local date (Map<date, Cand[]>), keep the top-cap by score per day   O(n log n)
4. Global slot budget B = 48: bounded selection by key (cls asc, fireAt asc) → top-B   O(n log B)
   Use a repeating weekly trigger for Shot Day where the content is static (1 slot instead of 2/week).
5. Reconcile: desired D vs pending P (getAllScheduledNotificationsAsync): cancel P\D, schedule D\P  O(|D|+|P|) with Set
   (the content hash in the id ⇒ changed text = new id ⇒ reschedule; unchanged ⇒ zero native calls)
```
- Triggers: app foreground, any ledger, settings or entitlement change (debounced 2 s), and an opportunistic background task. **[UNVERIFIED]** expo-background-task cadence on iOS is OS-controlled and not guaranteed, so correctness must not depend on it: a 14-day horizon covers two weeks without opening the app.
- Complexity: O(n log n) with n ≤ 300 → <20 ms of JS. The native cost is dominated by schedule and cancel calls, which the diff minimizes. Typically 0–3 calls per re-plan.
- **Properties (model-based PBT):** P1, |pending| ≤ 48 after any command sequence. P2, no P3 note falls inside quiet hours. P3, daily P3 count ≤ the user's setting (0–2). P4, re-planning is idempotent: plan(plan(state)) causes zero native calls. P5, a P0 note within 7 days is never displaced by any P2 or P3 note.

### B7. Outbox / offline queue: append-only log with idempotency keys

Under local-first, most writes **never leave the device**: the ledger, notes and check-ins are local. The outbox carries only network-bound commands: chat turns to the relay, report-message, encrypted backup chunks, and content-free telemetry.

**Schema** (in the SQLCipher DB):
```sql
CREATE TABLE outbox(
  seq INTEGER PRIMARY KEY,            -- monotonic append order
  id TEXT NOT NULL UNIQUE,            -- UUIDv7 = idempotency key (RFC 9562; time-ordered)
  lane TEXT NOT NULL,                 -- 'chat' (strict FIFO, 1 in flight) | 'bulk' (≤2 concurrent) | 'fire'
  kind TEXT NOT NULL, payload BLOB NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending','inflight','dead')),
  attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, lease_until INTEGER,
  last_error TEXT                     -- error taxonomy code only, never content
) STRICT;
CREATE INDEX outbox_ready ON outbox(lane, state, next_at);
```
- **Operations:** enqueue is an INSERT, O(log N). Claim the next item per lane with `SELECT … WHERE lane=? AND state='pending' AND next_at<=? ORDER BY seq LIMIT 1` + UPDATE to inflight with a lease, in one transaction, O(log N). Ack is a **DELETE**, O(log N). Rows are append-only plus state transitions, and are deleted on ack (not kept) for privacy minimization.
- **Crash recovery:** on start, set `inflight` rows whose `lease_until < now` back to pending, O(k).
- **Retry:** full-jitter exponential backoff, `sleep = random(0, min(cap, base·2^attempt))`, with base 1 s and cap 5 min **[V]** (Brooker, AWS Architecture Blog 2015; [brooker.co.za](https://brooker.co.za/blog/2015/03/21/backoff.html)). Non-retryable taxonomy errors (validation, 4xx other than 408/409/429) go to `dead` and are surfaced in the UI. Use a retry budget (token bucket) per lane so retries can't amplify an outage (Brooker, Builders' Library).
- **Coalescing:** if the chat lane holds several pending user messages that were never sent, merge them into one turn (PLAN "merged offline sends"), O(m).
- **Idempotency at the relay:** the per-install Durable Object keeps an **LRU of the last 64 idempotency keys → {status, cost}**, O(1). A resend after a crash returns `in_progress` or `completed`. **Resume without storing content:** the DO keeps the in-flight reply text **in memory only** (never in DO storage) for ≤5 min, so `GET /turn/:id` can replay it. If the DO was evicted, the client treats the turn as lost and re-asks with a new key. [UNVERIFIED] DO in-memory lifetime guarantees; it's a best-effort design.
- **Properties (model-based):** P1, no loss: every enqueued command is eventually acked or dead under a fair network. P2, at most one effect per id (the relay LRU dedupes). P3, the chat lane is FIFO and has ≤1 inflight. P4, restart at any point preserves P1–P3.

### B8. Rate limiting: GCRA (token-bucket equivalent) on the edge, humane by construction

**Facts:**
- Cloudflare Workers Free: 100k requests/day account-wide, **10 ms CPU per invocation** (network wait not counted), 128 MB memory, 50 subrequests. SQLite-backed Durable Objects are available on Free: 100k requests/day, 5 M rows read/day **[V]** ([Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
- The **Rate Limiting binding** counts per key **per Cloudflare location**. It is "permissive, eventually consistent", only allows periods of 10 or 60 s, and isn't meant for accounting **[V]** ([docs](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)). Whether it's available on the Free plan wasn't confirmed: **[UNVERIFIED]**.
- Anthropic: 429 `rate_limit_error` carries `retry-after`, except spend-cap 429s. 529 is `overloaded_error`. The SDKs retry twice by default, honouring `retry-after` **[V, secondary]** ([platform errors](https://platform.claude.com/docs/en/api/errors)).

**Algorithm: GCRA** (ATM-era Generic Cell Rate Algorithm; [Wikipedia](https://en.wikipedia.org/wiki/Generic_cell_rate_algorithm), [brandur.org/rate-limiting](https://brandur.org/rate-limiting) **[V]**). The state is a single number, TAT, so it costs O(1) time and 8 bytes per key with no refill loop. It is mathematically equivalent to a token bucket.

```ts
// emission interval T = period / limit; burst tolerance tau = T * (burst - 1)
export function gcra(tat: number, now: number, T: number, tau: number, cost = 1):
  { allow: true; newTat: number } | { allow: false; retryAfterMs: number } {
  const base = Math.max(tat, now);
  const newTat = base + T * cost;
  const allowAt = newTat - tau - T;         // earliest time this request conforms
  return now >= allowAt ? { allow: true, newTat } : { allow: false, retryAfterMs: allowAt - now };
}
```

**Two limiters per install, with different semantics:**
1. **Abuse limiter (requests):** for example T = 2 s, burst 10. This catches scripts. A human writing to a tortoise never notices it.
2. **Allowance (cost units, weighted by model price):** free tier T = week/60, τ = 59·T. Members get a **soft** fair-use limit, T = month/1500, τ = 1499·T. GCRA with a full-week burst gives a **continuous refill with no weekly reset cliff**: "a bad nausea day can use more" (concept) holds automatically.
3. **Humane rules:**
   - (a) Admit using the **estimated** cost and settle the **actual** cost after the stream ends. Settlement can push TAT past the tolerance, which delays the *next* turn but never truncates this one. Hollis finishes his thought.
   - (b) When a member's allowance is exhausted: **degrade, don't deny**. Route to a cheaper model or a shorter `max_tokens`, and show the ink-well meter.
   - (c) Crisis turns bypass both limiters.
   - (d) The UI receives `quota` events ahead of time, never a surprise wall.

**Abuse resistance without accounts:**
- The install identity is an **App Attest** key (iOS) or a **Play Integrity** verdict (Android), checked **once at token issuance**. The relay then issues a short-lived signed install token. Every request after that is cheap: App Attest assertions are generated on the device, and the Play token is reused.
- Play Integrity's default quota is **10,000 requests/day across all installs** (increase on request), which is another reason not to call it per request **[V]** ([Android docs](https://developer.android.com/google/play/integrity/overview)). App Attest rate limits: **[UNVERIFIED]**.
- Reinstall farming is the main gap. New installs start with a **warm-up allowance** (τ grows with install age). A coarse per-IP limiter (the Rate Limiting binding or a DO) catches mass farms.

**Global cost circuit breaker (protects the LLM bill):**
- Each per-install DO accumulates `spend_delta` and flushes it to a **single global DO** every 30 s or every 10 turns, whichever is first. Batching cuts global-DO load from O(turns) to O(active installs / 30 s).
- The global DO keeps a **ring buffer of 60 one-minute spend buckets** with a running sum. Updates are O(1); the rolling hour is O(1).
- States, with hysteresis: closed → **degrade** at 80% of the daily budget (cheaper routes, proactive pre-generation paused) → **open** at 100% (free tier waits for refill; members get the cheapest route; crisis never blocked, and the crisis card is local anyway). Return to closed at 70%.
- [UNVERIFIED] the per-object throughput limits of a DO (often quoted around 1k req/s). Batching keeps us orders of magnitude below that.

**Upstream retries and fallback (model-agnostic):**
- Adapters map provider errors into one taxonomy: `RateLimited{retryAfterMs}`, `Overloaded`, `Transient`, `Refused`, `ContextOverflow`, `Fatal`. **Set the vendor SDK's own retries to 0 in the adapter** (sources advise not stacking retry loops) and let one provider-agnostic `RetryPolicy` own retries: full jitter, honour `retryAfter`, at most 2 attempts *before the first byte*.
- After the first byte, never retry silently. On a mid-stream failure, call the fallback provider with a "continue from here" request that includes the partial text, so Hollis still finishes. [UNVERIFIED] Whether a given provider supports assistant-prefill continuation is a `ModelCapabilities.continuation` flag.

**Load balancing:** none needed on our side. Workers run on every Cloudflare PoP through anycast. Per-install DOs shard state naturally by key. The only hotspot, the global spend DO, is protected by batching. LLM provider capacity is the provider's job; our fallback chain covers 529s. Free-tier CPU: SSE pass-through is mostly I/O wait, but parsing each chunk to strip the mood tag and read usage costs CPU. **[UNVERIFIED] Measure CPU ms per 600-token reply against the 10 ms Free cap.** If it's tight, pass raw bytes through and normalize on the device in the adapter, scanning only for the final usage event on the relay.

### B9. Field Notes bitemporal queries: interval indexing

**Model.** Each Field Note version has **valid time** `[valid_from, valid_to)` ("Mara lived in Denver until Sep 2026") and **transaction time** `[tx_from, tx_to)` (when Hollis believed it). NULL means open. This is the standard bitemporal model **[V]** ([Moro & Tsotras, Bi-temporal indexing](https://www.cs.ucr.edu/~tsotras/meta-manager/bi-temporal-indexing.pdf), [arXiv 2607.26520](https://arxiv.org/pdf/2607.26520)). Amend closes the old version (sets `tx_to`) and inserts a new one. A change in the world closes `valid_to`.

**Queries and indexes (SQLite, per-user N ≤ 20k versions):**
| Query | Use | Index | Complexity |
|---|---|---|---|
| Current belief: valid now, tx current | Retrieval, notebook | `CREATE INDEX fn_current ON field_notes(subject_id, predicate) WHERE tx_to IS NULL AND valid_to IS NULL` (partial index [V] [sqlite partial indexes](https://www.sqlite.org/partialindex.html)) | O(log N + r) |
| As-known-at T: `tx_from ≤ T < coalesce(tx_to, ∞)` | **Memory Receipts**: "what did Hollis know when he said that?" | `(subject_id, predicate, tx_from)` then filter tx_to | O(log N + v), with v = versions per key (<10) |
| Valid during [a,b) | Visit Brief, Sunday Letter | `(subject_id, valid_from)` plus a range filter | O(log N + r) |
| Timeline of a subject | Notebook detail | `(subject_id, valid_from)` | O(log N + r) |

- **R*Tree is not needed at this N.** SQLite R*Tree stores coordinates as **32-bit floats**, rounding outward, or as `rtree_i32` 32-bit integers **[V]** ([sqlite rtree](https://www.sqlite.org/rtree.html)). Epoch milliseconds won't fit either type exactly. If N ever passes ~50k, use `rtree_i32` with **epoch minutes**, which fits int32 until ~6053 AD, and a large sentinel for open ends. That's the "rectangle per version" approach from the literature. Write it as an ADR trigger, not v1 work.
- **Invariant (PBT, model-based over Amend/Strike/Press/Forget/Undo):** for functional predicates (one value at a time), current-tx versions per (subject, predicate) have **non-overlapping valid intervals**. Enforce it in the repository layer, because SQLite has no exclusion constraints.
- **Privacy overrides immutability.** Strike becomes a hard delete after 24 h (concept), and Forget/topic wipe **deletes all versions**, not just the current one, and writes a tombstone hash so re-extraction is blocked. Derived data must be purged too: FTS rows, vec rows, LSH bands, Bloom rebuild, and the `turn_context` references. A **deletion-coverage test** enumerates every table and index that references `field_note_id` (the local analogue of the PLAN's pgTAP deletion meta-test).

### B10. Streaming render: chunk batching

**Problem:** 30–100 SSE deltas per second. A React state update per delta re-renders the whole message and floods the JS thread. On a mid-range Android phone, that drops frames and delays touch.

**Precedent:** the AI SDK's `useChat` throttles updates (`experimental_throttle`, renamed `throttle` in AI SDK 7). Typical values are 50–120 ms, and the final message is always published before the ready status **[V]** ([ai-sdk.dev useChat](https://ai-sdk.dev/docs/reference/ai-sdk-ui/use-chat)). There's a known failure mode: a leading-edge throttle never engages once render time exceeds the window ([shogo-ai #1083](https://github.com/shogo-labs/shogo-ai/issues/1083)). So use a **trailing flush scheduled after render**, not leading-edge.

**Design:**
1. **Transport parser.** An incremental SSE line splitter, O(bytes) and allocation-light. The zod-validated event union sits at the boundary; a parse failure is `ProtocolError` and is never thrown into React.
2. **Mood-tag stripper.** A 4-state machine (`text | maybeTag | inTag | maybeClose`) that buffers at most `"</m>".length` characters across chunk boundaries. O(1) per character. The relay or adapter strips the tag (PLAN); the client parser is a second guard. PBT: for any split of a string into chunks, the output equals the output on the whole string.
3. **Coalescing.** Deltas append to a `string[]` buffer outside React. A flush is scheduled with `requestAnimationFrame` and capped at 50 ms (whichever comes first), so there are at most ~20 React updates per second. Flush cost is O(Δ chars).
4. **Frozen paragraphs.** The message is rendered as `Paragraph[]`. Completed paragraphs (split on `\n\n`) are immutable and memoized `Text` nodes; only the tail paragraph re-renders. Per-flush render cost is O(tail), not O(message), so total work is O(N), not O(N²/flush).
5. **Accessibility.** Announce the completed message once on `done` (PLAN). Don't announce each token.
6. **List.** FlashList or LegendList keeps older letters virtualized. The streaming row has a stable key and height estimates.

**Budget:** ≤4 ms JS per flush. ≥50% of the JS frame budget stays free while streaming. Memory is O(reply) ≈ ≤100 KB. Reassure `measureRenders` with a `scenario` that feeds 500 deltas checks render *count* (≤ deltas/… bounded by flushes) as a relative CI gate. The on-device bench measures absolute flush time.

---

## Part C — Adapter seams the DS&A depends on (model-agnostic, "easy adapter")

The founder's relayed request was "so we should be an easy adapter". None of the algorithms above may know which model is behind them. They read only these `ModelCapabilities` fields. **This is a proposal for the contracts PR (O owns `packages/contracts`).**

```ts
interface ModelCapabilities {
  id: string; family: string;                      // config entry, never referenced in brain code
  contextWindow: number; maxOutputReserved: number;
  exactTokenizer: boolean; charsPerTokenPrior: number;   // feeds B2 estimator
  streaming: boolean; toolUse: boolean; structuredOutput: boolean; vision: boolean;
  promptCaching: 'none' | 'prefix' | 'explicit';   // packer keeps stable prefix only if != 'none'
  continuation: boolean;                           // B8 mid-stream fallback
  memoryBlockFormat: 'xml-tags' | 'json' | 'markdown';   // B2 render step
  costPerMTokIn: number; costPerMTokOut: number;   // B8 cost units
}
```
- B2 uses `contextWindow`, `maxOutputReserved`, `exactTokenizer`, `charsPerTokenPrior`, `memoryBlockFormat` and `promptCaching`.
- B8 uses `cost*`, `continuation`, and the normalized error taxonomy.
- B3 and B4 are model-independent and run before any model sees text.
- Swaps are eval-gated (PLAN thresholds). A new adapter must pass the same B2 property tests with its own estimator, plus the persona and memory evals.

---

## Part D — Concrete recommendations (ordered)

1. **Adopt "Slowspec":** a Spec Kit-style folder layout and constitution, Kiro-style EARS requirements and numbered correctness properties, MADR-minimal ADRs, and a free in-repo `spec-lint` + `spec-trace` in CI. Don't depend on the Kiro IDE. `specify-cli` is optional.
2. **Write SPEC-001 to SPEC-010 for the hot paths above before code.** Each gets EARS requirements, properties, a DS&A table and RefDevice-A budgets. Safety (B4) and rate-limit (B8) specs need human review.
3. **M0 spikes (blocking):**
   - (a) op-sqlite with `sqlcipher` + `fts5` + `sqliteVec` together on both platforms;
   - (b) ExecuTorch MiniLM on RefDevice-A: embed latency and RSS;
   - (c) Worker CPU ms per streamed reply on the Free plan;
   - (d) pick RefDevice-A and record it in an ADR.
4. **Write the safety-critical pieces in-house as small typed-array modules with differential PBTs:** Aho-Corasick, bounded top-k, GCRA, MinHash/LSH and Bloom. Each is ≤200 LOC and has no dependency.
5. **Keep all memory-resident structures small:** under ~3 MB of JS heap total (AC ≈1.1 MB, Bloom ≈0.25 MB, everything else transient). Push indexes (LSH, FTS, vec, bitemporal) into SQLite.
6. **Pull fast-check (model-based) and Reassure forward from "post-launch" (PLAN 1C) into v1** for the outbox, notebook, scheduler and streaming row. Both are free, and these are exactly the stateful hot paths where bugs hide.
7. **Rate limiting:** two GCRA limiters per install in a SQLite-backed DO, settle-after-stream, degrade-not-deny, crisis bypass, a batched global spend breaker with hysteresis, attestation only at token issuance, and no load balancer.
8. **Notifications:** a 48-slot budget with a set-diff reconcile on every data change. This makes the local scheduler *more* accurate than the plan's server-side send-time validation.

## Open items / UNVERIFIED register
- Whether SQLCipher + sqlite-vec can be combined in op-sqlite (M0 spike).
- Hermes V1 JIT status and the absolute JS speed on RefDevice-A (bench screen).
- Whether the Rate Limiting binding is available on Workers Free; DO per-object throughput; DO in-memory buffer lifetime (resume design).
- App Attest assertion and attestation limits.
- Which notifications iOS keeps when there are more than 64 (soonest vs last); we stay ≤48 either way.
- `vitest bench` stability in the pinned Vitest; whether `zod-fast-check` supports zod v4.
- All numeric thresholds: fusion weights, Jaccard 0.6, cosine 0.9 (from the concept), pattern c_min table, GCRA periods, breaker levels. Tune all of them via evals and config, never in code.
- The provider continuation/prefill capability for each model (adapter conformance test).
