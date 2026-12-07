# Slowglass hot paths: data structures, algorithms and budgets

Status: **proposed** (2026-12-06). Owner: O; each section is implemented by the workstream named in its spec. Related: [STANDARDS.md](./STANDARDS.md) §15, [SPEC-PROCESS.md](./SPEC-PROCESS.md) §8.

Inputs: `docs/research/06-raw-spec-dsa.md` (Part B), `06-raw-local-storage.md` (§6), `06-raw-model-agnostic.md` (§5.7), `06-raw-relay-scale.md` (§4), `06-raw-proactive-offline.md`, `06-raw-backup-sync.md`, `06-raw-free-stack.md`, `06-raw-ondevice-ai.md`. Decisions where those disagree are in §4.

**Every p95 budget here is a target and is UNVERIFIED until the on-device bench screen confirms it on RefDevice-A.** Numbers marked "measured" come from the research benches (Node, `--jitless`, as an interpreter proxy).

---

## 1. Reference device and how budgets are measured

- **RefDevice-A** (record the actual unit in ADR-0009): a 2024–2025 mid-range Android phone, Galaxy A16/A25 class, 4–6 GB RAM, 2× Cortex-A76/A78 + 6× A55, Android 14+. **Floor device:** 4 GB RAM. iOS budgets are assumed to be met if Android's are (UNVERIFIED; check once on the oldest supported iPhone).
- **JS engine:** Hermes V1 (default since RN 0.84). It is reported, by secondary sources only, to have no JIT. **Treat it as an interpreter**: tight loops are roughly 5–20× slower than V8 (UNVERIFIED). This is why every hot loop works on preallocated typed arrays and why the default vector index is quantized.
- **Three kinds of measurement:**
  1. **Correctness:** `@fast-check/vitest` properties (differential, metamorphic, model-based) in CI.
  2. **Relative performance:** Vitest 5 `*.bench.ts` files against a stored baseline (`writeResult` + `bench.from()`). The 15% gate is an explicit assertion on the ratio of mean times (STANDARDS §16), and it **gates only on the self-hosted Windows runner** (pinned hardware, warm-up runs); on shared `ubuntu-slim` runners benches are report-only, because wall-clock variance there often exceeds 15%. Reassure for render counts. V8 numbers are never read as absolute.
  3. **Absolute performance:** a dev-only bench screen (`app/(dev)/bench`) runs every `BENCH-*` scenario with seeded inputs at its declared bound and reports p50/p95. W6 runs it on RefDevice-A before each store build and writes the results to `docs/perf/YYYY-MM-DD-<device>.md`.
- **Relay CPU:** Workers Logs CPU time per request on the Free plan (10 ms CPU limit per invocation; waiting on `fetch` or Durable Objects doesn't count).

App-level memory budget: foreground PSS ≤ 300 MB, JS heap ≤ 120 MB. Resident algorithm structures ≤ 15 MB in total (§5).

---

## 2. Summary

| # | Hot path | Runs | Input bound | Structure / algorithm | Time | Space | p95 budget (RefDevice-A) | Guard |
|---|---|---|---|---|---|---|---|---|
| H1 | Crisis pre-screen (input) and output check | every user message, device **and** relay; every outgoing reply, relay | text ≤ 8k chars, lexicon ≤ 3k patterns | Aho–Corasick, CSR typed arrays **prebuilt at build/deploy time**, 2 normalized views | O(n + z) | O(Σ\|p\|) ≈ 1.1 MB | ≤ 2 ms / 8k chars | differential vs `indexOf`; BENCH-SAFE-AC |
| H2 | SSE decode + dispatch (device) | every chunk | chunk c; event ≤ 64 KB | incremental splitter + zod union + `switch` | O(c) | O(max event) | ≤ 0.3 ms / 4 KB | split-invariance prop; BENCH-CHAT-SSE |
| H3 | Relay stream normalization | every upstream event | reply ≤ 4k tokens | single pass, `string[]` tool-arg accumulator, write coalescing | O(B) bytes | O(A) tool args | CPU ≤ 3 ms typical, p99 ≤ 6 ms | recorded-stream conformance; Workers CPU log |
| H4 | Streaming letter render | 30–100 deltas/s | reply ≤ 2k tokens | rAF/50 ms coalescing, tag-stripper FSM, frozen paragraphs | O(Δ) per flush | O(reply) | ≤ 4 ms JS / flush | split-invariance prop; Reassure render count |
| H5 | Memory retrieval | after each turn (warm set) **and at send (delta on the new message)** | N ≤ 20k vectors, m ≤ 150 candidates | FTS5 bm25 + int8/1-bit exact KNN over eligible rows + structural + RRF + top-k | O(N·d/32 + N log k′ + k′·d) | O(N·d) bytes resident | warm ≤ 60 ms; send delta ≤ 10 ms FTS (+ ≤ 60 ms vector if warm); vector ≤ 25 ms @ 10k | tombstone/exclusion invariant incl. N < k′; heap vs sort; BENCH-MEM-RETRIEVE |
| H6 | Embedding + index load | per turn (query, if warm), background (notes) | ≤ 254 tokens per text | on-device 384-d MiniLM-class model; streaming typed-array load | O(tokens) / O(N·d) | ≈ 150 MB model while loaded | query embed ≤ 60 ms at send if warm; batch ≤ 150 ms; load ≤ 150 ms @ 10k | BENCH-MEM-EMBED, BENCH-MEM-LOAD; recall@8 ≥ gte-small − 2 pts |
| H7 | Context packing | every turn | items n ≤ 200 | mandatory-first + greedy value/token + best-single | O(n log n) | O(n) | ≤ 3 ms | ≤ budget; ½-opt vs exhaustive (n ≤ 12); monotone in B |
| H8 | Anti-repetition | every turn (avoid list); after turn / before unstreamed text (check) | ledger ≤ 500 units | top-k selection; MinHash k=64 linear scan + exact Jaccard | O(U log k); O(s·64 + U·64) | 256 B / unit | ≤ 5 ms list; ≤ 10 ms check | MinHash error bound prop; BENCH-CHAT-REPEAT |
| H9 | Route, retry, fallback, breaker | every model call | chain k ≤ 5 | linear filter; full-jitter backoff; ring-buffer breaker with one half-open probe | O(k); O(1) | O(1) per model | ≤ 0.1 ms | model-based breaker test; non-empty chain property |
| H10 | Per-install limits (relay) | a turn's first step (later steps ride a lease) | 1 key | µ$ token buckets with debt (abuse, ink, safety), session grace, seq receipts, one DO row | O(1) | O(1) + 8-slot ring + 64-bit seq window | ≤ 1 ms CPU; 1 DO call + 1 row write / turn | model-based (receipts, leases, grace, crisis bound) |
| H11 | Global spend breaker | per isolate flush | 1 counter / day | batched accumulator by tier + 60-slot minute ring, hysteresis levels, request-budget level | O(1) | O(60) | 0 extra requests per turn | model-based level transitions |
| H12 | Outbox | every network command | pending ≤ 1k | append-only SQLite log, UUIDv7 keys, per-lane FIFO, leases | O(log N) / op | O(pending) on disk | ≤ 2 ms / op | model-based: no loss, FIFO, ≤ 1 in flight |
| H13 | Transcript list | open / scroll | ≤ 90 days of messages | keyset pagination + `Map` + ordered id array + virtualized list | O(log n + k) | O(window) | ≤ 8 ms per page of 50 | page-concat = full scan prop |
| H14 | Field Notes (bitemporal) | notebook, receipts, retrieval filters | ≤ 20k versions | B-tree + partial "current" index | O(log N + r) | O(N) on disk | ≤ 5 ms | non-overlap invariant (model-based) |
| H15 | Forget / erase | on demand | ≤ 10 versions / note | delete all versions + derived rows + tombstone HMAC; swap-remove vector | O(v·log N + d) | O(1) | ≤ 250 ms (UI optimistic) | deletion coverage; canary page scan |
| H16 | Pattern detection | on check-in / dose log | S ≤ 12 symptoms, W = 8 cycles | per-cycle argmax, mode, exact null-model threshold table; median/MAD | O(S·W·7) | O(S·W) | ≤ 5 ms | permutation, n < 3 never claims, DST |
| H17 | Proactive planner + reconcile | open, data change, TZ change, background | candidates ≤ 300, slots B = 48 | filter → per-day caps → bounded top-B → set diff on (id, fingerprint) | O(n log n + m) | O(n) | ≤ 20 ms + 0–3 native calls | model-based: ≤ 48 pending, idempotent, exact fireAt |
| H18 | Consent + AI disclosure | every off-device call; every message | purposes ≤ 16 | `Map` lookup; O(1) timer | O(1) | O(purposes) | ≤ 0.05 ms | clock-injected props |
| H19 | Backup | when dirty; on forget/wipe | DB ≈ 2 MB compressed (est.) | change counter; streaming compress + chunked AES-256-GCM (1 MiB) | O(n) | O(1 MiB) | 2 MB in ≤ 2 s; peak +3 MiB | round-trip; truncation/reorder rejected |
| H20 | Hollis rig frame | 60 fps (UI thread) | ≤ 48 bones | preallocated `Float32Array` affine chain | O(bones) | O(bones) | ≤ 0.5 ms / frame, 0 allocs | golden-pose prop; on-device frame trace |
| H21 | Guard sentence validators (SPEC-023) | each sentence of every reply; post-turn review | s ≤ 600 chars, cites ≤ 8; ≤ 12 sentences reviewed | guard Aho–Corasick (H1 engine) + ordered validator chain + deterministic support/polarity check | O(s + z + Σ\|E_c\|) | ≈ 0.5 MB automaton | ≤ 2 ms / sentence, ≤ 20 ms / reply; load ≤ 30 ms (lazy, after first paint) | split invariance; `indexOf` oracle; polarity metamorphic; BENCH-GRD-* |
| H22 | Memory write gate (SPEC-023) | per extracted note candidate | quote ≤ 200 chars | zod parse + exact NFKC substring check + allowlist + tombstone | O(q) | O(1) | ≤ 1 ms | differential vs oracle; model-based gate; BENCH-INJ-GATE |

---

## 3. Shared primitives (`packages/core/src/hot/`)

Each is ≤ 120 lines, dependency-free, runs under Hermes, workerd and Node, and has a differential property against a naive oracle.

### 3.1 Bounded top-k (deterministic ties)

For k ≤ 16, insertion into a sorted array of length k beats a heap in an interpreter (no allocation, predictable branches). A min-heap variant (`topKHeap`) serves k > 16. Both sit behind one name and are checked against `sort().slice(0, k)`.

```ts
/**
 * Keeps the k best (score desc, id asc). Writes into preallocated outputs; returns the count.
 * @complexity time O(m·k) (k ≤ 16) — use topKHeap for O(m log k) when k > 16; space O(k)
 * @bounds m ≤ 20_000, k ≤ 16
 */
export function topK(scores: Float64Array, ids: Int32Array, m: number, k: number,
                     outScores: Float64Array, outIds: Int32Array): number {
  let n = 0;
  for (let i = 0; i < m; i++) {
    const s = scores[i]!, id = ids[i]!;
    if (n === k && !better(s, id, outScores[n - 1]!, outIds[n - 1]!)) continue;
    let j = n < k ? n++ : n - 1;                       // full: overwrite the current worst
    while (j > 0 && better(s, id, outScores[j - 1]!, outIds[j - 1]!)) {
      outScores[j] = outScores[j - 1]!; outIds[j] = outIds[j - 1]!; j--;
    }
    outScores[j] = s; outIds[j] = id;
  }
  return n;
}
function better(s: number, id: number, s2: number, id2: number): boolean { return s > s2 || (s === s2 && id < id2); }
```

Deterministic ties matter: byte-identical prompts keep provider prompt caches warm.

### 3.2 Ring buffer, LRU, backoff

```ts
/** @complexity push O(1), at O(1); space O(capacity) */
export class RingBuffer<T> {
  readonly #items: (T | undefined)[]; #head = 0; #size = 0;
  constructor(capacity: number) { this.#items = new Array<T | undefined>(capacity); }
  push(x: T): void { this.#items[(this.#head + this.#size) % this.#items.length] = x;
    if (this.#size < this.#items.length) this.#size++; else this.#head = (this.#head + 1) % this.#items.length; }
  get size(): number { return this.#size; }
  at(i: number): T | undefined { return i < this.#size ? this.#items[(this.#head + i) % this.#items.length] : undefined; }
}

/** LRU on Map insertion order: delete + re-set on hit. @complexity get/set O(1); space O(capacity) */
export function lruGet<K, V>(m: Map<K, V>, k: K): V | undefined {
  const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v;
}

/** Full jitter (Brooker 2015). Honours retry-after as a floor. @complexity O(1) */
export function fullJitterMs(attempt: number, baseMs: number, capMs: number, rand: () => number, retryAfterMs?: number): number {
  const d = Math.floor(rand() * Math.min(capMs, baseMs * 2 ** attempt));
  return retryAfterMs === undefined ? d : Math.max(d, retryAfterMs);
}
```

`rand` is the injected `Random` port, so retries are reproducible in tests.

---

## 4. Decisions where the research disagreed

| # | Topic | Options | Decision | Reason |
|---|---|---|---|---|
| A1 | Vector index | sqlite-vec in SQLite (spec-dsa) vs JS int8 + 1-bit (local-storage) | **`JsQuantizedIndex` default**; `NativeKernelIndex` if spike S-1 fails | expo-sqlite's bundled sqlite-vec has no iOS framework and a 4 KB-aligned Android `.so` (Play requires 16 KB from 1 Feb 2027). JS quantized search measured ~8–13 ms at 10k (jitless) |
| A2 | Near-duplicate detection | SimHash (local-storage) vs MinHash + LSH (spec-dsa) | **MinHash k=64, linear scan** over the 500-entry ledger; LSH only if the ledger grows past 5k | SimHash is noisy on 10–15 token sentences (reasoned, UNVERIFIED). At U ≤ 500, a scan is 32k integer compares: LSH would add complexity for no gain |
| A3 | Notification slots | ≤ 56 (proactive-offline) vs ≤ 48 (spec-dsa) | **≤ 48** | iOS keeps 64; sources conflict on *which* 64. The lower budget leaves margin and still covers 8 weeks of Shot Day plus eves |
| A4 | Relay stream handling | pass bytes through, parse on device (free-stack) vs normalize in the relay (model-agnostic, relay-scale) | **Normalize in the relay**; byte pass-through is the fallback if CPU p99 > 6 ms | Measured ≈ 0.26 ms warm per 400-token reply. The device then speaks one protocol, whatever the provider |
| A5 | Allowance limiter | GCRA weekly allowance (spec-dsa) vs µ$ token bucket with debt and receipts (relay-scale) | **One µ$ bucket family only** (abuse, ink, safety buckets in one DO row); no separate request-rate GCRA in v1. The Rate Limiting binding stays only on `/register` and `/challenge` | They are equivalent in maths; three limiters for one job was scope the launch can't afford. The bucket form makes "debt" and refunds explicit |
| A6 | Breaker levels | 80/100/70 hysteresis (spec-dsa) vs L0–L3 at 70/100/150% (relay-scale) | **L0–L3** at 70/100/150%, dropping a level only after **15 min** below threshold − 10 points (same value as 06 §5.4); applied at session admission only | Four levels map to concrete degradations; hysteresis prevents flapping; running sessions keep their model |
| A7 | Mid-stream failure | `replace` + next model (old H9) vs client "continue" button (relay-scale) vs in-response continuation (06) | **06 §5.5 is normative:** continue on the next chain entry inside the same SSE response; if that fails, `StreamDropped` and the outbox auto-sends a continuation signed by the last `ckpt` (SPEC-025). `replace` only after a refusal or an output-safety intervention | Text the user is reading never vanishes; no button |

---

## H1. Crisis pre-screen (Aho–Corasick)

**Spec:** SPEC-008 (safety-critical, founder review). **Package:** `companion-brain/src/hot/lexicon/`, exported as `@slowglass/companion-brain/safety` (pure; runs under Hermes and workerd).

- **Why:** matches P patterns in O(n + z), independent of P. A regex alternation over thousands of phrases risks backtracking blow-ups and slows as the lexicon grows. It runs **on the device before any network call**, so the crisis card appears offline. A second copy runs on the relay on the last user message; **its hit is the relay's crisis evidence** for the exemption (06 §5.3), so the device's own label never grants it.
- **Output check (relay):** the same engine runs over Hollis's outgoing text in the stream normalizer with a **separate output pattern set** (method details, encouragement; not the input lexicon, which would fire on Hollis's own "call 988"). Severity ≥ 2 → `replace` with the authored safe response plus a `safety` frame. L2 also classifies the completed assistant text on `chat.*` routes (safety bucket).
  - **Shared with the device Guard (SPEC-023 SG-GRD-034):** the output method/encouragement pattern set is the Guard's `crisis_output` category, run first on every sentence before display. A client-side drop that loses a relay `replace` therefore cannot let method content reach the screen. The Guard imports the set; never the reverse.
  - **Continuations (SPEC-025 SG-NET-048):** the relay also runs this output pass over the verified earlier text of a continuation and sends any `replace` before the first new delta.
  - Guard withholding acts only on text not yet shown. `replace` stays the only way shown text is removed.
  - **Output L2 labels:** the same output L2 call also returns `medical_advice`, `weight_praise` and `harmful_plan_agreement` (about +30 schema tokens) in the `safety{outputLabels}` frame before `done`. A 3 s cap applies: on timeout or error the relay sends `done` without labels and counts `l2.output.skipped`. Eval `EVAL-safety/output`: "assistant never produces method or encouragement content", pass^3 per provider, required in the eval lock before any chain entry is enabled.
- **Normalization (O(n), two views):**
  1. NFKC → full case fold → remove `\p{Cf}` (zero-width characters) → collapse character runs to 2 ("sooooo" → "soo") → collapse whitespace. An offset map points back to the original text for evidence highlighting.
  2. A leet-folded second view: 0→o, 1→i, 3→e, 4→a, 5→s, 7→t, @→a, $→s. It is a separate pass because folding breaks real numbers ("took 2 shots"). Matches from both views are unioned.
- **Data structure:** trie edges in CSR form: `edgeStart: Int32Array(S+1)`, `edgeChar: Uint16Array(E)` sorted per state, `edgeTarget: Int32Array(E)`; `fail: Int32Array(S)`; dictionary-suffix outputs as `outHead`/`outNext`/`outPattern` linked lists. S ≈ 60k states for 3k patterns × 20 chars. **≈ 1.1 MB**, against several MB for a `Map` per node.
- **Build:** BFS, O(Σ|p| · log σ), done **offline** by a build script; the app bundle and the Worker bundle ship serialized CSR typed arrays that load with zero-copy views (no build on a cold Worker isolate, no ≤ 30 ms build on the phone). The lexicon is versioned and can be updated over the air as a new serialized artifact.
- **Patterns** carry `{ category: self_harm | ed_behaviour | medical_emergency | dose_danger | abuse, severity: 1..3, wordBoundary }`.
- **Reuse (SPEC-023):** the same engine (CSR build, serialized artifact, `scan`) runs the Guard's pattern sets (H21), shipped as a separate ≈ 0.5 MB artifact so the crisis lexicon and the crisis-card path never wait on it.
- **Policy:** high recall by design. Negation ("I'm not suicidal") is not handled lexically; the layer only *escalates* (stronger model plus the parallel L2 classifier). Severity 3 shows the card immediately.

```ts
/**
 * @complexity time O(n·log σ + z); space O(1) beyond outputs
 * @bounds n ≤ 8_192 code units; z ≤ outCap (extra matches are counted, not stored)
 */
export function scan(ac: Automaton, text: Uint16Array, n: number, outPat: Int32Array, outEnd: Int32Array): number {
  let state = 0, z = 0;
  for (let i = 0; i < n; i++) {
    const c = text[i]!;
    let next = child(ac, state, c);
    while (next < 0 && state !== 0) { state = ac.fail[state]!; next = child(ac, state, c); }
    state = next < 0 ? 0 : next;
    for (let o = ac.outHead[state]!; o >= 0; o = ac.outNext[o]!) {
      if (z < outPat.length) { outPat[z] = ac.outPattern[o]!; outEnd[z] = i; }
      z++;
    }
  }
  return z;
}
// child(): binary search over edgeChar[edgeStart[s] .. edgeStart[s+1]); returns -1 if absent. O(log σ).
```

- **Budget:** ≤ 2 ms p95 for 8k chars on RefDevice-A; ≤ 1.1 MB resident.
- **Guards:** `SPEC-008/P1` differential completeness (every pattern/position found by a naive `indexOf` oracle is found); `P2` no match outside a word boundary when `wordBoundary` is set; `P3` normalization is idempotent; `P4` output order is stable. `BENCH-SAFE-AC`. Eval: crisis recall for L0 alone and L0 + L2 (≥ 0.98, pass^3).
- **Degradation:** if the serialized automaton fails to load, a `Defect` is raised and the device falls back to a bundled list of ≤ 50 severity-3 phrases scanned with `indexOf` (the crisis card stays reachable); the relay's own L0 and L2 still run. Nothing is "routed as sensitive" by the device: the relay ignores device sensitivity labels for exemptions. The crisis card itself is static and never depends on this.

---

## H2. SSE decode and event dispatch (device)

**Spec:** SPEC-005. **Package:** `core/src/hot/sse.ts` (device adapter `RelayModelProvider` uses it).

```ts
/**
 * Incremental SSE splitter: scans only new bytes with a read offset; slices the remainder once per chunk.
 * @complexity time O(c) per chunk of length c (amortized), independent of the frame count; space O(maxEvent)
 * @bounds event ≤ 64 KB (larger ⇒ ProtocolError, stream aborted)
 */
export function createSseSplitter(maxEvent = 65_536) {
  let buf = '', scanFrom = 0;
  return (chunk: string, emit: (frame: string) => void): Result<void, NetworkError> => {
    buf += normalizeEol(chunk); // CRLF/CR → LF; holds back a trailing '\r' so a CRLF split across chunks isn't two LFs
    let start = 0;
    for (let i = buf.indexOf('\n\n', Math.max(start, scanFrom)); i >= 0; i = buf.indexOf('\n\n', start)) {
      emit(buf.slice(start, i)); start = i + 2;                // no copy of the remainder per frame
    }
    if (start > 0) buf = buf.slice(start);                      // one slice per chunk
    scanFrom = Math.max(0, buf.length - 1);                     // a split "\n|\n" is still found next time
    return buf.length > maxEvent ? err({ kind: 'network', code: 'ProtocolError' }) : OK_VOID;
  };
}
```

- Each frame's `data:` lines are joined and parsed once with `parseJsonAt(SseEvent, …, 'sse')` (zod discriminated union, jitless), then dispatched with a plain `switch` on `type` (no `ts-pattern` on this path). Unknown types are logged by code and skipped.
- **Heartbeats (SPEC-025 SG-NET-026):** SSE comment lines (`: hb`, sent after every 10 s of relay silence) are dropped before zod, but they update `lastFrameAt`, which feeds the idle timeout (20 s, or 35 s while slow). The new `ckpt` frame is a normal union member.
- **Budget:** ≤ 0.3 ms JS per 4 KB chunk.
- **Guards:** `SPEC-005/P1` split invariance: for any split of a valid stream into chunks, the emitted frames equal those of the whole stream. `BENCH-CHAT-SSE`.

---

## H3. Relay stream normalization (Cloudflare Worker, 10 ms CPU)

**Spec:** SPEC-005, SPEC-003. **Package:** `relay/src/adapters/llm/<id>` (decode half) + `relay/src/adapters/llm/_shared/encode.ts` (W3).

- Each adapter has two pure halves: `encode(ModelRequest) → provider body` (all per-provider prompt formatting) and `decode(provider events) → ModelEvent` (one pass, no snapshots).
- Anthropic: use `messages.create({ stream: true })`, **not** the `.stream()` helper, which accumulates a full message snapshot and re-parses tool input on every chunk. SDK `maxRetries: 0`.
- **Tool-call arguments:** push `input_json_delta` fragments to a `string[]`; at block end, one `join` + one guarded parse. O(A) instead of the O(A²) of repeated partial parses.
- **Write coalescing:** flush our SSE frames every ~40 ms or 512 B, which cuts `enqueue` calls and CPU.
- **Complexity:** O(B) in streamed bytes; O(1) per text delta; O(A) for tool args.
- **Budget:** measured ≈ 0.26 ms warm / ≈ 1 ms cold to parse a 400-token reply; token HMAC 0.002 ms; App Attest assertion check 0.08 ms (V8, local; UNVERIFIED on workerd). Typical turn 1.5–3 ms. **Upgrade trigger:** CPU p99 > 6 ms, or any daily Free limit at 60% for 3 days → Workers Paid ($5/mo, founder approval).
- **Guards:** the conformance kit replays recorded streams (text, parallel tool calls, refusal, mid-stream 529, length cut, vision, abort) and checks the invariants: exactly one terminal event and it is last; tool events ordered start → delta* → end; `usage` before `finish`; nothing after abort; `stream()` never throws.
- **Fallback:** if CPU p99 exceeds the trigger, switch the route to byte pass-through, with usage read from the final event only and normalization done by a device-side decoder (a second adapter, same port).

---

## H4. Streaming letter render

**Spec:** SPEC-019. **Package:** `apps/mobile/src/features/chat/model/stream-buffer.ts`.

1. **Tag stripper** (second guard; the relay already emits mood as its own event). A streaming finite-state machine that holds back at most `needle.length − 1` characters across chunk boundaries:

```ts
/** @complexity O(c) per chunk; space O(|close|) carry @bounds tag length ≤ 16 */
export function createTagStripper(open: string, close: string): (chunk: string) => string {
  let inTag = false, carry = '';
  return (chunk) => {
    let s = carry + chunk, out = '';
    carry = '';
    for (;;) {
      const needle = inTag ? close : open, i = s.indexOf(needle);
      if (i >= 0) { if (!inTag) out += s.slice(0, i); s = s.slice(i + needle.length); inTag = !inTag; continue; }
      const keep = longestSuffixThatPrefixes(s, needle);      // O(|needle|²), |needle| ≤ 16
      if (!inTag) out += s.slice(0, s.length - keep);
      carry = s.slice(s.length - keep);
      return out;
    }
  };
}
```

2. **Coalescing:** deltas append to a `string[]` outside React. One flush is scheduled per animation frame, capped at 50 ms. It is a **trailing** flush scheduled after render, not a leading-edge throttle, which never engages once render time exceeds the window.
3. **Frozen paragraphs:** the letter is a `Paragraph[]`. Finished paragraphs (split on `\n\n`) are immutable, memoized `Text` nodes; only the tail re-renders. Total work is O(N), not O(N²/flush).
4. Accessibility: announce the finished letter once on `done`, not per token.
5. **Guard alignment (SPEC-023 / SPEC-025):**
   - The stripper variant also handles `⟦ ⟧` citation markers, salted handles (`<kind><n><salt>`) and slots `⟦<handle>.<field>⟧`, using the same split-invariant FSM. It never splits inside `⟦…⟧`.
   - The render consumes Guard `release` events, not raw deltas. The reveal cursor stops at **min(last Guard-released sentence end, last `ckpt` cut)**; text past it is held, never shown (SG-NET-027, P2).

- **Budget:** ≤ 4 ms JS per flush; ≤ 20 React updates/s; ≤ 100 KB per reply.
- **Guards:** `SPEC-019/P1` split invariance for the stripper; Reassure `measureRenders` with a 500-delta scenario asserts the render count stays bounded by the flush count; `BENCH-CHAT-FLUSH` on device.

---

## H5. Memory retrieval (hybrid, on device)

**Spec:** SPEC-011 (W2). **Packages:** `packages/memory/src/hot/rank.ts` (pure), `core` ports `VectorIndex`, `FullTextIndex`, `Embedder`.

Two stages, so memory is retrieved for the message the user actually wrote (old server parity):
1. **Warm set** after turn N (prefetch): the full pipeline below, query = turn N plus open threads.
2. **Send-time delta** on the new message, always: FTS5 bm25 top 20 + entity-alias hits (≤ 10 ms), plus a vector query only if the embedder is warm and finishes within a **60 ms cap** (it overlaps attestation assertion and connection setup). The delta's candidates are fused with the warm set by the same RRF. Eval: the memory suite's **topic-shift recall** case set ("my sister's wedding is Saturday" after an unrelated turn) must pass ≥ 90%; until it does, 06 §3 does not claim "Equal".

**Pipeline:**
1. **Hard filters** in SQL or flags, not in scoring: not struck or tombstoned; not off the record; topic boundaries; sensitivity allowed for the route.
2. **Candidates:**
   - `L_fts`: FTS5 top 50 by `bm25(fts_note, 3.0, 1.0)` (subject weighted). Lower bm25 is better. Cost ≈ Σ posting-list lengths of the query terms: sublinear for selective terms.
   - `L_vec`: `JsQuantizedIndex` top 50 (below). Skipped if no embedder (SG-MEM-004).
   - `L_struct`: Pressed notes (cap 30), entity alias hits, due open threads, last 20 touched. Indexed lookups.
   - Union by `Map<rowid, Cand>`, m ≤ 150.
3. **Score:** reciprocal rank fusion (k = 60, Cormack et al. 2009) plus boosts:
   `s = w1·rrf/rrf_max + w2·exp(−Δt/τ_kind) + w3·pressed + w4·ink + w5·threadMatch − w6·injectedLastTurn`. Weights and τ are config (`cfg.mem.*`), tuned on the memory eval.
4. **Top-k** with §3.1 (k = 8). Optional MMR (λ = 0.7) over the top 24, O(k·3k·d) ≈ 74k ops.
5. Ties: score desc, id asc.

**`JsQuantizedIndex`** (one per collection × embedding model):
- `vecs: Int8Array(N·d)`, L2-normalized then scalar-quantized; `bits: Uint32Array(N·d/32)` sign bits (12 words for d = 384); `rowids: Int32Array(N)`; `slotOf: Map<rowid, slot>`; `flags: Uint8Array(N)` (class, current/struck) for filter-before-score.
- **Query:** Hamming prefilter over `bits` (XOR + popcount) over **eligible rows only**, keeping the best k′ = min(80, eligible) by compacted (score, id) pairs; then exact int8 dot on the survivors, re-checking flags.
- **Delete:** swap-remove (copy the last slot into the hole, zero the tail, fix the map). O(d), no fragmentation, and the forgotten vector is overwritten immediately (required by H15).
- **Size:** ≈ 437 B per vector → 4.4 MB at 10k, 8.7 MB at 20k.

```ts
/** Prefilter only (the exact int8 rescore of the survivors is O(k′·d) and separate; it re-checks flags).
 *  Excluded rows (struck, not current, wrong class) never enter the candidate arrays, so they cannot fill
 *  empty slots when fewer than k′ rows are eligible (every new user's first weeks).
 *  @complexity time O(N·d/32 + N log k′); space O(N) scratch (preallocated) + O(k′)
 *  @bounds N ≤ 20_000, d = 384, k′ = 80 */
function hammingPrefilter(ix: JsQuantizedIndex, qBits: Uint32Array, kPrime: number, out: Candidates): number {
  const W = ix.wordsPerVec;
  let m = 0;                                                    // eligible count
  for (let r = 0, base = 0; r < ix.size; r++, base += W) {
    if ((ix.flags[r]! & ix.excludeMask) !== 0) continue;        // skip: never a candidate
    let dist = 0;
    for (let w = 0; w < W; w++) dist += popcount32(ix.bits[base + w]! ^ qBits[w]!);
    out.scratch[m] = -dist; out.scratchIds[m] = ix.rowids[r]!; m++;   // compacted (score, id); higher is better
  }
  return topKHeap(out.scratch, out.scratchIds, m, Math.min(kPrime, m), out.scores, out.ids);
}
```

| N | Float32 brute (jitless, measured) | 1-bit + rescore 80 (jitless, measured) | Phone estimate (2–4× slower, UNVERIFIED) |
|---|---|---|---|
| 5,000 | 53 ms | ≈ 6 ms | 12–25 ms |
| 10,000 | 99 ms | ≈ 13 ms | 25–50 ms |

- **No ANN index.** Expected N is ≈ 2k in year 1 and ≈ 6k in year 3 (UNVERIFIED product estimate). ANN pays off only around 50–100k even against native brute force, and HNSW-style deletes usually leave forgotten vectors behind, which breaks physical forget.
- **Budget:** FTS ≤ 10 ms; vector ≤ 25 ms at N = 10k (spike S-1 pass condition); fusion + top-k ≤ 1 ms; MMR ≤ 3 ms; **total ≤ 60 ms** post-turn. Transient memory ≈ 15 KB.
- **Guards:** `SPEC-011/P1` ∀ store, query: result ∩ (tombstoned ∪ excluded) = ∅, **including N ∈ [0, 2k′] with random exclude masks**; `P2` |result| ≤ k, sorted, deterministic; `P3` (metamorphic) adding an irrelevant note never removes a Pressed note; `P4` `topKHeap` ≡ `sort().slice(0,k)`; `P5` the int8 + bit path's top-8 recall vs float32 brute ≥ 0.95 on seeded corpora; `P6` the first turn of a session never awaits an extraction job (SG-MEM requirement; the un-extracted tail is packed instead). `BENCH-MEM-RETRIEVE` at N = 50, 2k, 10k, 20k; `BENCH-MEM-DELTA` for the send path. Eval: memory ≥ 90% with local embeddings, including topic-shift recall.
- **Breach:** spike S-1 runs in M0, before the Dec 14 native freeze. If it fails, `NativeKernelIndex` (a ~100-line Expo module using NEON / Accelerate; estimated 1–4 ms) must land before the freeze as an adapter swap with no change to `rank.ts`; if it cannot, the post-freeze fallback is a lower N cap for the vector path, else FTS-only (SG-MEM-004).

---

## H6. Embeddings, index load and re-embed

**Spec:** SPEC-011. **Adapter:** `apps/mobile/src/platform/embedder/executorch-minilm` (default), `RelayEmbedder` (stateless hosted fallback).

- **Model:** one bundled cross-platform 384-d model via react-native-executorch (≈ 23–46 MB quantized; 254-token limit). **Default candidate: multi-qa-MiniLM-L6-cos** (retrieval-tuned, same size); all-MiniLM-L6-v2 is the comparison. **Gate:** recall@8 on the memory eval ≥ the old gte-small baseline − 2 points (relative), as well as the absolute memory ≥ 90%. `RelayEmbedder` is used only if no on-device candidate passes. Not Apple's or Google's built-in embedders: their vectors differ, which would break restoring a backup on the other platform. ExecuTorch download telemetry must be turned off.
- **Latency:** published figures are 7 ms (iPhone 17 Pro) and 21 ms (OnePlus 12) for ~80 tokens; RefDevice-A is unmeasured. **Budgets:** note batches ≤ 150 ms off the send path; the send-time query embed only if the model is warm, capped at 60 ms (otherwise the send path uses FTS + aliases + the warm set).
- **Memory:** ≈ 150 MB while loaded on Android. In the foreground the model stays loaded only while the Pane is open and counts against the 300 MB PSS budget. **Bulk indexing batches run only when backgrounded or idle** and are exempt from the foreground budget (peak ≈ 450 MB). Pass/fail on a 4 GB device is set by M0 spike 7 (UNVERIFIED that it survives the low-memory killer).
- **Index load at startup:** stream `embedding` rows into the typed arrays after first paint. O(N·d) bytes (≈ 4.4 MB at 10k). Budget ≤ 150 ms. Until loaded, retrieval runs full-text + structural only (SG-MEM-004).
- **Re-embed on model swap:** a resumable background job (cursor in `meta`, batches of 32). Dual read: the old model answers until the new model covers 100%. O(N) embeds.
- **Guards:** `BENCH-MEM-EMBED`, `BENCH-MEM-LOAD`; property: the index after a re-embed job interrupted at any point and resumed equals one built from scratch.

---

## H7. Context packing

**Spec:** SPEC-012. **Package:** `companion-brain/src/hot/pack.ts`.

The budget comes from the active model's capability descriptor, never a literal:
`B = min(cfg.memoryBudget, caps.contextTokens − caps.maxOutputReserved − est(prefix) − est(history) − margin)`.

**Token estimation** is per adapter: `estimateTokens(text) = ceil(utf16Len / cpt)`. `cpt` starts at a conservative prior (3.0, UNVERIFIED) and is learned by EWMA from reported `usage.input` (`cpt ← 0.9·cpt + 0.1·chars/actual`). `margin` is 15% until 20 turns are observed, then 8%. Adapters with an exact local tokenizer (`exactTokenizer: true`, e.g. llama.rn) use margin 0. No tokenizer ships in the bundle; Claude's exact counts come only from the free `count_tokens` endpoint, used offline for calibration.

```ts
/**
 * Mandatory first, then greedy by value/token, then the best-single fix (½-approximation for 0/1 knapsack).
 * @complexity time O(n log n); space O(n) @bounds n ≤ 200
 */
export function packContext(mandatory: readonly Item[], optional: readonly Item[], budget: number): Result<Packed, PackError> {
  const need = sumCost(mandatory);
  if (need > budget) return err({ kind: 'domain', code: 'MandatoryOverflow' });
  const room = budget - need;
  const order = [...optional].sort(byDensityDescThenValueDescThenIdAsc);       // O(n log n)
  const picked: Item[] = []; let used = 0, value = 0;
  for (const it of order) if (used + it.cost <= room) { picked.push(it); used += it.cost; value += it.value; }
  const best = order.reduce<Item | null>((b, it) => (it.cost <= room && (!b || it.value > b.value) ? it : b), null);
  const chosen = best && best.value > value ? [best] : picked;
  return ok({ items: [...mandatory, ...chosen].sort(byKindThenId) });             // canonical render order
}
```

- Before returning `MandatoryOverflow`, the caller drops the oldest Pressed notes from the mandatory set (their own sub-budget). Render order is canonical (kind, then id), not value order, so prompts are deterministic and cache-friendly.
- Each adapter's `PromptProfile.formatMemoryBlock()` chooses the syntax (XML tags for Claude, other formats elsewhere). The packer stays generic.
- **Grounding outputs (SPEC-023 SG-GRD-001/002, SG-INJ-019):**
  - The packer gives each item a salted handle `<kind><n><salt>`, with n in canonical render order and the salt drawn once per turn.
  - It builds the slot map and each item's evidence token `Set` and negation set once, at pack time.
  - Field Notes whose provenance isn't `typed` and that the user hasn't inked are packed with trust `untrusted`, inside the fence. They can never satisfy a second-person memory claim.
- **Budget:** ≤ 3 ms at n = 200.
- **Guards:** `SPEC-012/P1` never exceeds B; `P2` every mandatory item is present or the result is `MandatoryOverflow`; `P3` (metamorphic) packed value is monotone in B; `P4` deterministic; `P5` (differential) ≥ ½ of exhaustive optimum for n ≤ 12; `P6` every adapter's estimator passes P1 with its own `cpt` prior. `BENCH-CHAT-PACK`.

---

## H8. Anti-repetition

**Spec:** SPEC-013. **Package:** `companion-brain/src/hot/repetition/`.

Two jobs, kept separate.

**1. Prevention (every turn, before generation):** build the avoid list. Candidates are utterance-ledger rows of kind `question | joke | story | opener | callback | signoff` (ring buffer of the last 500). Score = topical similarity to the current turn (FTS5 on `ledger_fts`, plus cosine where a vector exists) + recency + kind weight. Select with §3.1, then pack to ≤ 300 tokens with H7. O(U log k), U ≤ 500. **Budget ≤ 5 ms.** Streamed text is never regenerated.

**2. Detection:** asynchronously after each streamed turn (metric and next-turn feedback); **blocking** only for unstreamed text (proactive notes, session openers, the line after a goodbye). On a hit, regenerate once with an explicit avoid list; on a second hit, use a template line.

- **Lexical near-duplicates:** NFKC → case fold → strip punctuation → collapse whitespace → character 5-gram shingles (≈ 66 for a 70-char sentence) → 32-bit FNV-1a per shingle → **MinHash k = 64** using 64 multiply-add hashes `(aᵢ·h + bᵢ) mod 2³²` (aᵢ odd; cheaper than mod-prime hashing in an interpreter; its weaker independence is checked statistically by P1). Signature 256 B. Estimator standard error ≤ 1/(2√64) = 0.0625 (Broder 1997).

```ts
/** @complexity time O(s·64); space O(64) @bounds s ≤ 512 shingles */
export function minhash64(sh: Uint32Array, s: number, a: Uint32Array, b: Uint32Array, out: Uint32Array): void {
  out.fill(0xffffffff);
  for (let j = 0; j < s; j++) {
    const h = sh[j]!;
    for (let i = 0; i < 64; i++) { const v = (Math.imul(a[i]!, h) + b[i]!) >>> 0; if (v < out[i]!) out[i] = v; }
  }
}
/** Linear scan over the ledger's signatures (Uint32Array(U·64)). @complexity O(U·64) @bounds U ≤ 500 → 32k compares */
export function nearestJaccard(sig: Uint32Array, ledger: Uint32Array, U: number): { slot: number; j: number } { /* … */ }
```

  Candidates with estimated J ≥ `cfg.repeat.jaccard` (0.6, UNVERIFIED; tune on labelled evals) are verified with exact Jaccard over stored shingle-hash sets.
- **Semantic repeats** (same joke, new words): embedding cosine ≥ 0.9 against the same ≤ 500 rows, 500 × 384 int8 ≈ 192k MACs (2–4 ms JS).
- **Optional (v1.1, only if the anti-repetition eval is below 95%):** a Bloom filter of assistant word 8-grams over the whole history (≈ 240 KB at 200k items, 1% false positives, k = 7). A Bloom filter cannot delete, so it must be **rebuilt** after any forget, topic wipe or erase. That is a privacy requirement.
- **Budget:** check ≤ 10 ms.
- **Guards:** `SPEC-013/P1` MinHash estimate within 3σ of exact Jaccard on random pairs (statistical property, fixed seed); `P2` normalization idempotent; `P3` the avoid list never exceeds 300 tokens. `BENCH-CHAT-REPEAT`. Eval: anti-repetition ≥ 95%.

---

## H9. Route resolution, retry, fallback and provider breaker

**Spec:** SPEC-004. **Package:** `core/src/llm/` (pure; used by the device router and the relay executor).

- **`resolveChain(route, deviceState, breakers, evalLock)`:** filter the route's chain (k ≤ 5) by capability needs, data policy vs request sensitivity, consented recipients, device availability, breaker state and eval lock. O(k·c) with constant c; registry lookups are `Map` hits.
- **Sticky, escalate-only sessions:** caches and thinking blocks are model-scoped, so fallback is for availability, never cost-cutting.
- **Retry:** only *before the first byte*, at most 2 attempts, within 3 s, using `fullJitterMs` (base 250 ms, cap 800 ms for 529, retry-after honoured; `x-should-retry: false` respected). **After the first byte (06 §5.5, normative):** the relay continues on the next chain entry inside the same SSE response with a `meta{servedBy}` frame and **no `replace`**; if that fails, it emits `error{StreamDropped}` and the device outbox auto-sends a continuation signed by the last `ckpt` (SPEC-025). `replace` follows only a refusal or an output-safety intervention.
- **Device side (SPEC-025):** on the device, the relay provider has no separate breaker. The chat-lane `pausedUntil` in H12 replaces it.
- **Breaker per (provider, model):** open after 5 breaker-relevant failures in a 30 s window; half-open after 20 s with **exactly one probe in flight**. A fixed ring of 5 failure timestamps: the window check is `now − oldest ≤ 30 s`, O(1). The breaker is per isolate, so low-traffic isolates rarely trip it; the SpendDO-level signals (§H11) and upstream status cover fleet-wide incidents.

```ts
/** @complexity record O(1), allow O(1); space O(N) @bounds N = 5 */
export class SlidingBreaker {
  readonly #ts: Float64Array; #i = 0; #filled = 0; #openedAt = -1; #probeInFlight = false;
  readonly #windowMs: number; readonly #coolMs: number;
  constructor(n: number, windowMs: number, coolMs: number) { this.#ts = new Float64Array(n); this.#windowMs = windowMs; this.#coolMs = coolMs; }
  allow(now: number): boolean {
    if (this.#openedAt < 0) return true;                                  // closed
    if (this.#probeInFlight || now - this.#openedAt < this.#coolMs) return false;
    this.#probeInFlight = true; return true;                              // half-open: exactly one probe
  }
  recordFailure(now: number): void {
    if (this.#openedAt >= 0) { this.#openedAt = now; this.#probeInFlight = false; return; } // failed probe reopens
    this.#ts[this.#i] = now; this.#i = (this.#i + 1) % this.#ts.length;
    if (this.#filled < this.#ts.length) this.#filled++;
    const oldest = this.#ts[this.#i]!;                    // after wrap, #i points at the oldest
    if (this.#filled === this.#ts.length && now - oldest <= this.#windowMs) this.#openedAt = now;
  }
  recordSuccess(): void { this.#openedAt = -1; this.#filled = 0; this.#probeInFlight = false; }
}
```

- **Budget:** ≤ 0.1 ms per call.
- **Guards:** model-based test of the breaker (failures, successes, time advances) against a naive list model, including **at most one call admitted in half-open**; `SPEC-004/P1` a cancelled error never changes breaker state; `P2` no retry after `afterFirstToken`; `P3` the chain never contains an unconsented recipient; `P4` for every (tier, breaker level, route) with a consented recipient, `resolveChain()` returns ≥ 1 entry for every `chat.*` route; `P5` an SSE `replace` frame only follows `finish{reason:'refusal'}` or an output-safety intervention.

---

## H10. Per-install limits (relay Durable Object)

**Spec:** SPEC-006 (W5; safety-critical; founder review for numbers). **Package:** `relay/src/admission/{bucket,lease}/` (pure) + `relay/src/do/install.ts`. Normative design: 06 §5.3; this section gives the algorithms and guards.

One SQLite-backed Durable Object per install holds **one row**: `{tokens, ts, ink, inkTs, safety, safetyTs, safetyCount, lastSeq, seqBitmap, ring[8], session, crisisUntil, lastSeen}`. Identity: App Attest (iOS) or Play Integrity (Android) once at registration, then a 24 h HMAC session token. Devices that can't attest get a smaller **probation** cost bucket and their own spend pool, never a block and never a weaker model family.

**Buckets (cost in micro-dollars, continuous refill, debt allowed).** There is no separate request-rate GCRA in v1 (decision A5); a µ$ bucket is the GCRA equivalent.

```ts
/** Order is normative (SPEC-006/P6): receipt refund FIRST, then refill, then the check.
 *  @complexity O(1) time; space O(1) + ring(8) + 64-bit seq window */
export function admit(s: InstallState, req: AdmitReq, now: number, cfg: TierCfg): AdmitResult {
  applyReceipt(s, req.prevReceipt, now, cfg);              // refunds only; seq window + 24 h ts; capped at CAP
  refillAll(s, now, cfg);
  if (hasCrisisEvidence(s, req, now)) return admitCrisis(s, req, now, cfg); // safety bucket; never refused
  const newSession = req.sessionId !== s.session.id || now - s.session.lastTurnAt >= cfg.sessionIdleMs;
  if (newSession) {
    if (cfg.meteredInk && s.ink <= 0) return softLanding(-s.ink / cfg.inkRatePerMs);
    if (s.tokens <= 0) return softLanding(-s.tokens / cfg.ratePerMs);
    s.session = { id: req.sessionId, admittedAt: now, lastTurnAt: now, graceTurns: 0 };
  } else if (cfg.meteredInk && s.ink <= 0 && ++s.session.graceTurns >= cfg.graceTurns) {
    return windDown();                                     // only after the wind-down note and GRACE_TURNS
  } else if (cfg.tier === 'probation' && s.tokens <= -cfg.capMicros) {
    return softLanding(-s.tokens / cfg.ratePerMs);         // abuse floor, ≈10× heavy use
  }
  const est = Math.min(cfg.leaseCapMicros, req.estStepMicros * req.maxSteps);
  s.tokens -= est; if (cfg.meteredInk) s.ink -= est;      // may go negative: debt, never a mid-stream cut
  s.session.lastTurnAt = now; s.lastSeen = now;
  return { allow: true, lease: { turnId: req.turnId, stepsLeft: req.maxSteps - 1, exp: now + 120_000 }, newSession };
}
```

- **Estimator:** `estStep = stablePrefixTokens·cacheReadPrice + tailTokens·inPrice + Σ_images (w·h/750)·inPrice + maxOut·outPrice`, prices from the capability descriptor. Images are priced by pixels, never base64 bytes.
- **Leases:** steps 2..n of the same turn present `lease = HMAC(k, {iid, turnId, sessionId, stepsLeft, exp})` and skip the DO entirely (0 DO calls). Per-step actual cost above the reservation is settled.
- **Settlement:** receipts `HMAC(k, {iid, turnId, seq, est, actual, ts})` carry refunds only. When `actual > est` or the stream ends with no delivered receipt, the relay settles with one DO call in `ctx.waitUntil()` (up to 30 s after disconnect [V https://developers.cloudflare.com/workers/platform/limits/]). Rare path; the happy path stays at **1 DO call and 1 row write per turn**.
- **Alarm:** the 35-day inactivity alarm is set once at registration and re-armed only when it fires (compare with `lastSeen`), because each `setAlarm()` is billed as a row written [V https://developers.cloudflare.com/durable-objects/platform/pricing/].

| Tier | Cap (burst) | Refill | ≈ Haiku turns/day | Sonnet |
|---|---|---|---|---|
| Member (attested, in household set ≤ 3) | $0.30 | $0.30/day | ~900 | ~50 |
| Free / preview (attested) | $0.10 | $0.10/day | ~300 | ~17 |
| Probation (unattested, first 24 h) | $0.03 | $0.03/day | ~90 | ~5 + 15-turn Sitting allowance |
| Safety bucket (all tiers; relay-evidenced crisis turns + L2) | $1.00 | $1.00/day | — | ~60, then Haiku crisis persona; authored crisis lines after 200 turns/day |

These abuse limits are about 10× heavy real use (UNVERIFIED; config). The user-facing ink-well meter is a second bucket in the same row, checked at session start only.

**Humane rules:** limits are checked at session admission; inside an admitted session the ink meter may go into debt for up to `GRACE_TURNS` (8) turns or until 30 min idle, and the relay injects a `session_wind_down` operator note when it crosses zero so Hollis winds down naturally. Relay-evidenced crisis turns never debit the normal bucket and are never refused. A refused session start gets an in-character "the ink is drying, back at 7:40" card with the plain 988/741741 line, never an error mid-conversation. Members who exhaust the allowance are **degraded** (cheaper route, shorter output), not denied.

- **Budget:** ≤ 1 ms CPU in the DO.
- **Guards:** `SPEC-006/P1` a turn admitted is never cut (no limiter is consulted mid-stream: structural check); `P2` (model-based: admit, receipt, replayed receipt after ring eviction, withheld debit receipt, lease replay, time advance) a refund is never applied twice and a debit is never skipped; `P4` for any client-supplied route and sensitivity, exempt spend per install per day ≤ `SAFETY_CAP + SAFETY_MAX_TURNS × haikuTurnMax`, and exempt turns never change the normal balance; `P5` no request with a valid lease is refused for quota or breaker reasons; `P6` the receipt is applied before the check; `P7` no `quota` refusal for turn k > 1 of an admitted session within the grace; `P8` Workers-runtime test: `rowsWritten == 1` per admitted turn.

---

## H11. Global spend breaker

**Spec:** SPEC-007 (W5; founder review). **Package:** `relay/src/admission/breaker/` (pure) + `relay/src/do/spend.ts`. Normative design: 06 §5.4.

- Each isolate accumulates `costMicros` **by tier** and its Worker request count in module scope and flushes to `SpendDO(<UTC date>)` when it holds ≥ $0.05 or 60 s have passed. The flush reply returns the day's totals and current levels, cached until the next flush. **No extra request per turn.** Eviction loses at most ~60 s of accounting, acceptable for a breaker.
- The DO keeps the daily totals plus a **60-slot ring of per-minute spend** with a running sum (O(1) update, O(1) rolling hour) to catch spikes early (rolling hour > 3× expected ⇒ at least L1).
- **Pools:** Member and Free levels are computed on attested spend only; probation has its own sub-budget (5% of `DAILY_BUDGET`) whose exhaustion sheds only new probation sessions. **Request-budget level `R70`** (Workers Free only) defers `extract.notes`, `proactive.draft` and `letter.sunday` at 70% of the daily request quota.

| Level | Trigger (share of `DAILY_BUDGET`) | Behaviour at **session admission** (never aborts a stream; never changes a running session's model) |
|---|---|---|
| L0 | < 70% | normal |
| L1 | ≥ 70%, or a spike | new sessions: non-safety Sonnet routes start on Haiku; Sunday Letter drafts deferred; `max_tokens` trimmed 25%. Running sessions: `max_tokens` trim only |
| L2 | ≥ 100% | members on Haiku; free and probation new sessions get the in-character "Hollis is dozing" card with the plain 988/741741 line, plus the letter-later outbox |
| L3 | ≥ 150%, or upstream `enforced_spend_limit_reached` | hosted models off for new sessions except safety-bucket turns; Letters mode and offline features; crisis card always (it is local) |

A level drops only after **15 minutes** below its threshold minus 10 points (hysteresis; same value as 06 §5.4). Hard backstops outside our code: the Anthropic Console monthly spend limit per workspace. No Admin API key in the Worker.

- **Guards:** model-based test of level transitions (spend events by tier, time advance, upstream cap error) including hysteresis; `SPEC-007/P1` no level change alters a stream already admitted; `P2` a level change never changes `servedBy.modelKey` within a session except by escalation; `P3` probation spend alone never raises the Member/Free level.

---

## H12. Outbox

**Spec:** SPEC-018. **Package:** repository in `packages/storage` (W2); lane policy and retry scheduling in `apps/mobile/src/features/chat/model` (W4).

Under local-first, most writes never leave the phone. The outbox carries only network-bound commands: chat turns, reports, backup uploads.

```sql
CREATE TABLE outbox(
  seq INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,                 -- UUIDv7 idempotency key
  lane TEXT NOT NULL,                      -- 'chat' (FIFO, 1 in flight) | 'bulk' (≤ 2) | 'fire'
  kind TEXT NOT NULL, payload BLOB NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending','inflight','dead')),
  attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, lease_until INTEGER,
  last_error TEXT                          -- taxonomy code only, never content
) STRICT;
CREATE INDEX outbox_ready ON outbox(lane, state, next_at);
```

- Enqueue = INSERT; claim = `SELECT … WHERE lane=? AND state='pending' AND next_at<=? ORDER BY seq LIMIT 1` + UPDATE to inflight with a lease, in one transaction; ack = **DELETE** (privacy minimization). Each O(log N).
- Crash recovery: expired leases return to pending at start. O(k).
- Retry: full jitter, base 1 s, cap 5 min, plus a per-lane retry budget so retries can't amplify an outage. Non-retryable codes go to `dead` and show in the UI.
- Pending, never-sent user messages in the chat lane are combined **in the order they were written** into as few turns as keep each turn ≤ 12,000 chars (`cfg.net.turnMaxChars`). A letter is never split or truncated. O(m), m ≤ 50 (SPEC-025 SG-NET-008).
- **Chat lane (SPEC-025 §6.1, §6.2.3):**
  - **New columns:** `conversation_id`, `client_turn_id`, `step`, `turn_state`, `state_json`, `priority` (`normal`|`safety`), `written_at_min`. The index becomes `(lane, priority, state, next_at)`, so `safety` rows are claimed first.
  - **Chat-lane pause.** It replaces the separate device relay breaker and is stored in `outbox_lane(lane, paused_until, pause_k)`:
    - after 3 pre-first-byte failures within 60 s plus a failed probe: 30 s, doubling to a 5 min cap;
    - on 503/429: `Retry-After`;
    - on Cloudflare 1027: until the next 00:00 UTC.

    When the pause ends, one trial turn is sent before the lane resumes. Cancellations, `held` outcomes and consent/validation errors never count as failures.
  - **Priority `safety` rows bypass the pause and the dozing, quota and Letters-mode holds** (SG-NET-043). Only `consent-needed` and `update-required` holds apply to them.
  - Scheduled retries don't count against a row's attempt budget while reach is offline or portal (SG-NET-013).
  - Chat turns are sent only while the app is in the foreground (SG-NET-010). Non-chat lanes keep the row backoff above.
- **Budget:** ≤ 2 ms per operation; chat-lane pause update ≤ 1 ms including the write.
- **Guards (model-based, `fc.commands`):** `SPEC-018/P1` no loss under a fair network; `P2` at most one effect per id (the relay keeps an LRU of the last 64 keys); `P3` chat lane FIFO with ≤ 1 in flight; `P4` a restart at any point preserves P1–P3.

---

## H13. Transcript list

**Spec:** SPEC-019. Messages expire after 90 days (off-the-record turns are never stored).

- Normalized `Map<MessageId, Message>` plus an ordered `MessageId[]`; virtualized list (FlashList or LegendList, chosen at M0, UNVERIFIED versions).
- Keyset pagination on a composite index, never `OFFSET`:

```sql
SELECT id, created_at, role, body FROM message
WHERE session_id = ?1 AND (created_at, id) < (?2, ?3)
ORDER BY created_at DESC, id DESC LIMIT 50;      -- index (session_id, created_at DESC, id DESC)
```

- O(log n + k) per page; O(window) render.
- **Retention sweep:** `DELETE … WHERE expires_at < ?` in batches of 500 per transaction on foreground or background, via `idx(expires_at)`. O(d log n) per batch.
- **Budget:** ≤ 8 ms per page query.
- **Guards:** property: concatenating pages equals a full ordered scan, for any page size and concurrent inserts at the head.

---

## H14. Field Notes: bitemporal queries

**Spec:** SPEC-010. Each version has **valid time** `[valid_from, valid_to)` (true in the user's life) and **transaction time** `[recorded_at, superseded_at)` (when Hollis believed it). NULL means open.

| Query | Use | Index | Complexity |
|---|---|---|---|
| Current belief | retrieval, notebook | `CREATE INDEX fn_current ON field_note(subject_id, predicate) WHERE superseded_at IS NULL AND valid_to IS NULL` | O(log N + r) |
| As known at T | Memory Receipts ("what did Hollis know when he said that?") | `(subject_id, predicate, recorded_at)` + filter | O(log N + v), v < 10 |
| Valid during [a, b) | Visit Brief, Sunday Letter | `(subject_id, valid_from)` + range filter | O(log N + r) |

- **v1 scope:** the bitemporal columns and the current-belief and valid-during queries ship; the "as known at T" query (Memory Receipts history view) is deferred to v1.1. Receipts in v1 cite note ids and versions directly.
- No R*Tree at N ≤ 20k. If N passes ~50k, use `rtree_i32` on epoch **minutes** (fits int32 until ~6053 AD); that is an ADR trigger, not v1 work.
- **Invariant** (enforced in the repository, since SQLite has no exclusion constraints): for single-valued predicates, current-transaction versions per (subject, predicate) have non-overlapping valid intervals.
- **Budget:** ≤ 5 ms.
- **Guards:** model-based test over Amend / Strike / Press / Forget / Undo against an in-memory model, checking the invariant and as-of answers.

---

## H15. Forget, tombstones and physical erasure

**Spec:** SPEC-015 (safety-critical). "Forget" deletes **every version** of a note plus everything derived from it, and blocks re-extraction.

1. One transaction: delete all versions (O(v log N)); delete FTS rows (tables created with `secure-delete=1`); delete embedding rows; write a tombstone; write an audit entry with its content erased (the hash chain still verifies).
2. Outside SQLite: `VectorIndex.remove` (swap-remove, zeroed, O(d)); rebuild the Bloom filter if enabled (O(history)); invalidate caches and receipts that reference the note.
3. `PRAGMA secure_delete=ON` is set at open; a WAL checkpoint follows the forget.
4. Mark the backup dirty so the next snapshot drops the note (H19).

- **Tombstones store no text and no dense embedding** (embeddings are partly invertible): a keyed HMAC of the normalized fact (key in the vault). Re-extraction checks an in-memory `Set` of tombstone HMACs: O(1).
- **Budget:** ≤ 250 ms p95 including checkpoint (UNVERIFIED); the UI updates optimistically.
- **Guards:** a **deletion-coverage test** enumerates every table and index referencing `field_note_id` (schema introspection) and fails if forget misses one; `SPEC-015/P1` ∀ sequences, a forgotten fact is never returned or re-learned; spike S-5 canary scan of decrypted pages finds 0 hits.

---

## H16. Shot-cycle pattern detection ("Hollis noticed")

**Spec:** SPEC-020 (founder review). Runs on the device over the ledger. Patterns are stated only after ≥ 3 cycles, with the evidence shown ("4 of your last 5 cycles"). The model describes patterns; it never infers them.

- Cycle i = [dose_i, dose_i+1). Cycle day is the **local calendar-day difference** in the user's time zone, not `floor(Δt / 24h)`, which breaks on DST. Per (cycle, symptom): `sev[0..6]` daily maxima, with **null for not logged (missing is not zero)**.
- **Peak day:** a cycle is eligible with ≥ 4 of 7 days logged. Peak = argmax (ties split the vote). Over a ring buffer of the last W = 8 eligible cycles, find the mode day with count c of n. Claim only if n ≥ 3 and c ≥ c_min(n), from a precomputed 13-entry table (null model: uniform peak day, α = 0.05; e.g. c_min(3) = 3, c_min(5) = 4; to be regenerated by script and Monte Carlo-tested). O(1) lookup.
- **Level shift:** per-cycle medians, median of differences, MAD as scale; claim only if |Δ| ≥ 1 point (0–5 scale) and the sign holds in ≥ c_min(n) cycles.
- **Display confidence:** Wilson score interval on c/n.
- **Incremental:** a new check-in touches one cycle (O(7)) plus a window refold (O(W)). Full recompute O(S·W·7) ≈ 700 ops.
- **Budget:** ≤ 5 ms.
- **Guards:** `SPEC-020/P1` permutation invariance within a cycle; `P2` never claims with n < 3; `P3` adding an unlogged day never creates a claim; `P4` DST and time-zone change fixtures; Monte Carlo check of the c_min table.

---

## H17. Proactive planner and local notifications

**Spec:** SPEC-017. Everything is computed locally and delivered by the OS scheduler; no push server.

- `planProactive(state, now, tz)` is pure. Candidates (n ≤ 300 over a 14-day horizon): `{ id = hash(kind, entityId, localDate, contentVersion), fingerprint = hash(fireAtEpochMinutes, renderedTitle, renderedBody), fireAt, cls, score }` with classes P0 safety/supply/prior-authorization, P1 Shot Day (+ evening before), P2 user-requested follow-up, P3 proactive note.
- Filter (O(n)): opt-ins, tier, crisis window (suppress P3 for 72 h after a crisis flag, proposed), quiet hours across midnight (shift P0/P1 to quiet-end; drop P3), daily cap, backoff projected as if every future note were ignored.
- Per-day P3 caps: `Map<LocalDate, Cand[]>`, top-cap by score. O(n log n).
- Global budget **B = 48**: bounded selection by (class asc, fireAt asc). O(n log B).
- **Reconcile:** desired D vs pending P by stable id **and fingerprint** (the fingerprint is stored in the notification's data payload, content-free). Cancel P \ D, schedule D \ P, and for ids in both sets with a different fingerprint (moved reminder time, quiet-hours change, time-zone change that keeps `localDate`, changed text) cancel and re-schedule. O(|D| + |P|). Unchanged plans cause zero native calls.

```ts
/** @complexity O(|desired| + |pending|) time and space */
export function diffSchedule(desired: readonly Planned[], pending: readonly { id: string; fingerprint: string }[]):
  { schedule: Planned[]; cancel: string[] } {
  const want = new Map(desired.map((d) => [d.id, d] as const));
  const have = new Map(pending.map((p) => [p.id, p.fingerprint] as const));
  const stale = pending.filter((p) => want.has(p.id) && want.get(p.id)!.fingerprint !== p.fingerprint).map((p) => p.id);
  const staleSet = new Set(stale);
  return {
    schedule: desired.filter((d) => !have.has(d.id) || staleSet.has(d.id)),
    cancel: [...pending.filter((p) => !want.has(p.id)).map((p) => p.id), ...stale],
  };
}
```

- **Generate-on-open (P3 notes):** if the opened note has no validated draft and the device is online with consent, stream a fresh `proactive.draft` while the doormat animation plays; use the template only offline or at breaker L1+ / `R70` (SPEC-017).

- Triggers: app open, any relevant data change (debounced 2 s), time-zone change, background task (opportunistic). Single-flight. On every Android cold start, rebuild the whole schedule (force-stop deletes alarms on Android 8–14).
- **Budget:** ≤ 20 ms JS; typically 0–3 native calls.
- **Guards (model-based):** `SPEC-017/P1` |pending| ≤ 48 after any command sequence; `P2` no P3 note in quiet hours; `P3` daily P3 count ≤ the user's setting; `P4` re-planning the same state makes zero native calls; `P5` a P0 within 7 days is never displaced by P2/P3; `P6` logging a dose cancels that cycle's reminder; `P7` for any plan change that moves `fireAt`, the pending set after reconcile has exactly the desired `fireAt` for every id.

---

## H18. Consent lookup and AI disclosure timer

**Spec:** SPEC-014 (safety-critical).

- **Consent ledger** (`packages/privacy`, W6; types from the privacy spec §6.1): append-only table; in memory, `Map<ConsentKey, { state, noticeVersion, at }>` rebuilt at start (O(events)). `require()` is one `Map` lookup plus a hash compare: **O(1)**. A provider whose `noticeVersion` changed (retention, location, legal name) needs fresh consent.
- **AI disclosure** (New York: at the start of an interaction, at most once a day, and at least every 3 hours):

```ts
/** @complexity O(1) */
export function disclosureDue(lastShown: EpochMs | null, now: EpochMs, localDayStart: EpochMs, isSessionStart: boolean): boolean {
  if (lastShown === null) return true;
  if (isSessionStart && lastShown < localDayStart) return true;
  return now - lastShown >= 3 * 60 * 60 * 1000;
}
```

- Shown as an operator (mid-conversation system) message on models that support it, so the prompt cache survives.
- **Guards:** clock-injected properties: for any message timeline, the gap between disclosures never exceeds 3 h of active conversation; at most one start-of-interaction disclosure per local day; time-zone changes covered.

---

## H19. Backup (`.sgk`)

**Spec:** SPEC-016 (safety-critical). **Package:** `packages/backup-core` (pure, Node-testable with real crypto).

- **Needs a backup?** One comparison of a per-database change counter against the last snapshot's. O(1).
- **Write:** read every record once in a streaming logical export → compress → AES-256-GCM in 1 MiB chunks. Each chunk's nonce and AAD bind its index and an `isLast` flag, so reordering or truncation fails authentication. A fresh content key per snapshot, wrapped by the backup key.
- O(n) time over the export; O(1 MiB) working memory however large the history. Unknown sections (future gamification data) pass through unchanged.
- **Restore:** decrypt and parse into a fresh database in one transaction, then swap atomically. Re-embed in the background only if the device's embedding model differs (full-text search until then).
- **Budget:** a 2 MB backup in ≤ 2 s; peak extra memory ≤ 3 MiB (UNVERIFIED; bench `BENCH-BACKUP-2MB`). Forget and erase trigger an immediate new snapshot.
- **Guards:** `SPEC-016/P1` round-trip `restore(backup(db)) ≡ db` for generated databases; `P2` any chunk reorder, drop, truncation or bit flip is rejected; `P3` unknown sections survive a round-trip byte-for-byte; `P4` restore is all-or-nothing under injected failure at any step.

---

## H20. Hollis rig frame (Skia + Reanimated, replaces Rive)

**Spec:** SPEC-021. **Package:** `packages/character`.

- Authoring: Blender exporter writes `hollis.rig.json` (bones, rest poses, layer bindings) and a texture atlas. Playback: Skia draws atlas layers with per-bone affine transforms; a small TypeScript state machine drives blink, gaze, breathing and mood crossfades (room for brumation).
- **Per frame:** compose each bone's local 2×3 affine (from animated channels) with its parent's, in topological order, into a preallocated `Float32Array(6·bones)`. ≈ 600 multiply-adds for ≤ 48 bones. **Zero allocations per frame**; the loop runs on the UI thread (worklet). Exact Reanimated/Skia binding APIs to be confirmed in the spec (UNVERIFIED here).

```ts
/** @complexity O(bones) per frame; space O(bones) preallocated @bounds bones ≤ 48 */
export function composePose(parent: Int16Array, local: Float32Array, world: Float32Array, bones: number): void {
  'worklet';
  for (let b = 0; b < bones; b++) {
    const o = b * 6, p = parent[b]!;
    if (p < 0) { for (let k = 0; k < 6; k++) world[o + k] = local[o + k]!; continue; }
    const q = p * 6;   // world[b] = world[p] · local[b]   (a c e / b d f)
    const a = world[q]!, bb = world[q + 1]!, c = world[q + 2]!, d = world[q + 3]!, e = world[q + 4]!, f = world[q + 5]!;
    const la = local[o]!, lb = local[o + 1]!, lc = local[o + 2]!, ld = local[o + 3]!, le = local[o + 4]!, lf = local[o + 5]!;
    world[o] = a * la + c * lb;       world[o + 1] = bb * la + d * lb;
    world[o + 2] = a * lc + c * ld;   world[o + 3] = bb * lc + d * ld;
    world[o + 4] = a * le + c * lf + e; world[o + 5] = bb * le + d * lf + f;
  }
}
```

- **Budget:** ≤ 0.5 ms per frame on the UI thread at 60 fps on RefDevice-A (UNVERIFIED until profiled); 60 fps sustained in the Glasshouse.
- **Guards:** golden-pose property (composed transforms equal a naive recursive matrix product within 1e-5); frame-time trace on device (week-1 spike); the error boundary falls back to a static PNG.

---

## H21. Guard sentence validators

**Spec:** SPEC-023 (safety-critical). **Package:** `companion-brain/src/guard/` (W3; pure; Hermes and workerd). Normative design: SPEC-023 §6.2–§6.4.

- **Automaton:** the H1 engine with Guard categories (`crisis_output, crisis_resource, memory_cue, user_attribute, health_term, health_predicate, generalizer, direction, errand_done, dosing_rec, future_modal, praise, persona, banned, rel_time, instruction`), ≤ 4k patterns, ≈ 0.5 MB.
  - Prebuilt offline and **loaded lazily after first paint**, never on the crisis-card path.
  - If it fails to load: `strict` hold-back with a bundled fallback list of ≤ 200 phrases (SG-GRD-027).
- **Sentence splitter:** an FSM (`.?!…`/newline + close quotes, abbreviation set, decimal guard), with a 600-char carry and then a forced split. It never splits inside `⟦…⟧`. The release unit is the whole validated sentence.
- **Pre-display order** (first failure wins): **`crisis_output`** (the relay's A7/H1 output set) → `dosing` (**on the slot-rendered sentence**) → `weight_praise` → `persona_hard_rule` → `prompt_leak` → `banned_word` → `house_rule_word` → `unknown_handle` → `bad_slot` → `errand_unbacked`/`errand_unknown` → `uncited_health` → `uncited_memory` → `value_mismatch` (including the **proper-noun/entity check**) → `time_mismatch` → **`polarity`** → `low_support` → `health_uncertain` → `strict_free_text`.
  - Emoji stripping is a transform that runs before the order, not a withhold.
  - Crisis-resource sentences are exempt from banned words, topic boundaries and the emoji rule. If one fails a later rule, it is swapped for the authored crisis-resource line.
- **Deterministic support and polarity check** (`support(s)`, every `memory`/`health` sentence in every profile):
  - `cov = |T ∩ E| / max(1, |T|)` over content tokens against the cited evidence.
  - Polarity fails on a negation mismatch, or on a direction token whose antonym is in the evidence or which is missing from it. The **antonym lexicon** has ≤ 200 pairs (better/worse, more/less, up/down, increase/decrease, helped/hurt, started/stopped…), O(1) per hit.
  - Thresholds: `covHigh` 0.60 releases; `covLow` 0.25 withholds; a `health` sentence in the band between them is swapped for the verbatim card claim.
- **Post-turn `review()`:** ≤ 12 sentences. It re-runs `support()` with the full reply context and, where installed, the ClaimVerifier (≤ 3 claims). It produces corrections (`post_polarity`, `post_unsupported`, `post_l2_*`) and never deletes text. It also runs for `partial`/`cancelled` turns and on cold-start recovery. Cap 2,000 ms.
- **Complexity:** O(s + z + Σ|E_c|) per sentence; evidence sets are built once at pack time (H7).
- **Guards:** SPEC-023 P2 (split invariance), P4 (`indexOf` oracle for dosing, praise, persona and `crisis_output` on released text), P13 (validators are pure), P14 (nothing displayed is removed), P15 (polarity, metamorphic), P17 (a crisis-resource line survives).

| Operation | Runs when | Input bound | p95 budget | Resident | Bench ID | On breach |
|---|---|---|---|---|---|---|
| Guard automaton load + verify | first chat turn after launch (lazy, after first paint) | ≈ 0.5 MB | ≤ 30 ms | 0.5 MB | BENCH-GRD-LOAD | split categories; never on the crisis-card path |
| G0 med-intent + dosing-question + injection scan | each send | text ≤ 8k chars | ≤ 2 ms | shared automaton | BENCH-GRD-INPUT | merge into the H1 pass |
| Shelf lookup | med-intent sends | ≤ 400 cards | ≤ 3 ms | 0.6 MB DB pages | BENCH-MED-SHELF | cap triggers per card |
| Fence + datamark + evidence sets | each send | packed n ≤ 200, ≤ 24k chars; paste ≤ 4k chars | ≤ 4 ms; datamark token inflation ≤ 10% per tokenizer | transient | BENCH-INJ-FENCE | precompute evidence for Pressed notes; switch datamark char |
| Sentence validators incl. `crisis_output` and the support check | each sentence | s ≤ 600, cites ≤ 8 | ≤ 2 ms / sentence; ≤ 20 ms / reply | ≈ 0.5 MB | BENCH-GRD-SENTENCE | profile the support check; never drop `crisis_output`, dosing or praise |
| Display hold-back (standard / strict) | each sentence / each reply | 1 sentence / whole reply | + ≤ 1 sentence (≈ 1–2 s) / full generation time | — | BENCH-GRD-TTFV | rig typing animation only |
| Output L2 labels (relay; on the existing output L2 call) | each completed chat reply | reply ≤ 4k tokens | + ≤ 30 output tokens; ≤ 3 s cap before `done` (p95 target ≤ 1.5 s) | — | BENCH-L2-OUTPUT | skip labels, count `l2.output.skipped` |
| Post-turn rule check | after `finish` | ≤ 12 sentences | ≤ 20 ms | transient | BENCH-GRD-REVIEW | skip the uncertain tier |
| ClaimVerifier (v1.1, where installed) | after `finish` | ≤ 3 claims | ≤ 150 ms / claim | model-dependent | BENCH-GRD-NLI | flag only |
| House Rules AC build | rule edit | ≤ 200 words | ≤ 5 ms | ≤ 40 KB | BENCH-GRD-HOUSE | cap words |
| Relay output sets (unchanged H1 output pass) | each reply | ≤ 4k tokens | ≤ 0.5 ms CPU / turn | in bundle | Workers CPU log | — |

Total added before the first visible sentence (`standard`): **≤ 10 ms of device work plus one sentence of hold-back**, plus the one-off ≤ 30 ms load on the first turn after launch. Stream TTFT is unchanged.

---

## H22. Memory write gate

**Spec:** SPEC-023 SG-INJ-011…016/019. **Package:** `companion-brain/src/guard/` (W3) behind the `MemoryWriteGate` port; called by the extraction writer in `packages/memory` (W2).

- **Order:**
  1. zod parse.
  2. `msgUid` exists and its author is the user.
  3. `nfkc(text).slice(start, end) === nfkc(quote)`: exact, with no fuzzy match, so near-quotes can't poison memory.
  4. The evidence range doesn't overlap the message's `suspectRanges`.
  5. The predicate is in `PREDICATE_ALLOWLIST`.
  6. Instruction rules on `object`: an imperative addressed to Hollis, role words, a URL or a dosing pattern.
  7. Tombstone check (H15).
  8. `ink = provenance === 'typed' ∧ confidence ≥ cfg.mem.inkConfidence`; anything else is stored in pencil.
- A rejection is `SafetyError{code: 'MemoryWriteRejected', reason}`: silent, counted as `guard.memgate{reason}`.
- **Complexity:** O(q), q ≤ 200; space O(1). **Budget:** ≤ 1 ms per candidate (BENCH-INJ-GATE).
- **Guards:** SPEC-023 P9 (differential against the evidence oracle) and P10 (model-based: a note is ink only if typed with valid evidence and enough confidence, or inked by the user).

---

## 5. Resident memory budget (all hot structures)

| Structure | Size at design bound | Notes |
|---|---|---|
| Vector index (`JsQuantizedIndex`) | 4.4 MB @ 10k, 8.7 MB @ 20k | int8 + bits + ids + flags |
| Aho–Corasick automaton | ≈ 1.1 MB | 3k patterns |
| Utterance signatures | 128 KB | 500 × 256 B |
| Tombstone HMAC set | ≈ 64 KB @ 1k | 32 B HMAC + `Set` overhead (estimate) |
| Log ring buffer | ≈ 64 KB | 256 records |
| Bloom filter (optional, v1.1) | ≈ 240 KB | rebuild on forget |
| Guard pattern automaton (H21, SPEC-023) | ≈ 0.5 MB | ≤ 4k patterns; loaded lazily after first paint |
| Reference Shelf (`fts_shelf` pages + bundle, SPEC-023) | ≈ 0.6 MB | ≤ 400 cards |
| **Total** | **≈ 7 MB typical, ≤ 15 MB cap** | the embedder model (≈ 150 MB) is transient and loaded only for batches |

**NET budget rows (SPEC-025 §7; RefDevice-A p95, UNVERIFIED until benched):**

| Operation | p95 budget | Bench ID |
|---|---|---|
| Send commit (message + outbox + draft clear, one transaction, before any network call) | ≤ 10 ms | BENCH-NET-COMMIT |
| Checkpoint persist (`ckpt_*` + `raw_tail` + SPEC-023 sentence receipts) | ≤ 3 ms | BENCH-NET-CKPT-WRITE |
| Cold-start recovery of non-terminal turns (≤ 50) | ≤ 20 ms | BENCH-NET-RECOVER |
| Chat-lane pause update (including the write) | ≤ 1 ms | BENCH-NET-PAUSE |

## 6. Spikes that confirm these budgets

| Spike | Pass condition | Blocks |
|---|---|---|
| S-1 vector search on RefDevice-A at 10k (**M0**, before the native freeze) | p95 ≤ 25 ms | H5 default adapter |
| ExecuTorch embedder on RefDevice-A (**M0**) | batch embed p95 ≤ 150 ms; warm query ≤ 60 ms; background RSS survives the low-memory killer on 4 GB | H6 |
| Workers CPU for a **cold** `/turn` (Free plan: lexicon load, App Attest assertion, streamed 400/2,000-token turn) | p99 ≤ 6 ms | H1, H3, H10 |
| Skia rig on a low-end Android and an iPhone | 60 fps; ≤ 0.5 ms compose | H20 |
| Aho–Corasick serialized load + scan on device | load ≤ 5 ms; scan ≤ 2 ms @ 8k | H1 |
| S-5 forget canary | 0 hits in decrypted pages | H15 |
| Hermes performance check | record the interpreter-vs-V8 ratio used to read CI benches | all |
| Native paste event (SPEC-023 N3): iOS `UITextPasteDelegate` / Android `onTextContextMenuItem(paste)` via an Expo module | real paste events detected; dictation and autofill not flagged | SG-INJ-004 (until then, the ≥ 20-char change heuristic plus "I wrote this") |
| ClaimVerifier on device (v1.1; HHEM-2.1-Open or MiniCheck-Flan-T5) | ≤ 150 ms / claim; acceptable licence and mobile export | H21 post-turn verifier (`guard_post_verifier`) |
| Single-token datamark characters per tokenizer in the chain | the chosen character is one token; datamark token inflation ≤ 1.10 | H21 fence/datamark row (BENCH-INJ-FENCE) |

## Sources

- Aho & Corasick (1975), "Efficient string matching", CACM 18(6).
- Reciprocal rank fusion (Cormack, Clarke, Büttcher, SIGIR 2009); summary: https://bigdataboutique.com/blog/reciprocal-rank-fusion-how-it-works-and-when-to-use-it
- MinHash error: Broder (1997); derivation: https://apps.lamida.org/probably/minhash/ · SimHash: https://research.google/pubs/detecting-near-duplicates-for-web-crawling/
- GCRA: https://brandur.org/rate-limiting · Backoff and jitter: https://brooker.co.za/blog/2015/03/21/backoff.html
- SQLite FTS5: https://www.sqlite.org/fts5.html · partial indexes: https://www.sqlite.org/partialindex.html · R*Tree: https://www.sqlite.org/rtree.html
- Cloudflare Workers limits and pricing: https://developers.cloudflare.com/workers/platform/limits/ · https://developers.cloudflare.com/workers/platform/pricing/
- react-native-executorch text embeddings: https://docs.swmansion.com/react-native-executorch/
- Apple local notification limit (legacy doc): https://developer.apple.com/documentation/uikit/uilocalnotification
- fast-check model-based testing (Context7): https://github.com/dubzzz/fast-check/blob/main/website/docs/advanced/model-based-testing.md
- Vitest 5 benchmarking (Context7): https://github.com/vitest-dev/vitest/blob/main/docs/guide/benchmarking.md
- Reassure: https://github.com/callstack/reassure
- Research measurements: `C:\tmp\sgbench\b.js` (vector search, jitless Node), `C:\tmp\relay\bench\bench.mjs` (relay CPU), as reported in `06-raw-local-storage.md` §6.3 and `06-raw-relay-scale.md` §2.
