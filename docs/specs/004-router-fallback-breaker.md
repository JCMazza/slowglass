---
id: SPEC-004
title: Router, fallback chain, retry policy and circuit breakers
status: draft
owner: W3
reviewers: [O]
safety_critical: false
systems: [relay, Router, executor, breaker]
areas: [MODEL]
adrs: [ADR-0010, ADR-0011]
flags: []
contracts: [relay/config/chains.ts (route chains per LLM_MODE), packages/core/src/llm (breaker, backoff, escalation)]
supersedes: null
date: 2026-12-07
---

# SPEC-004: Router, fallback chain, retry policy and circuit breakers

<!-- LITE SPEC (SPEC-PROCESS §14): requirements, properties, error table and budget rows only.
     Normative design: 06 §4.5 and §5.5, ALGORITHMS H9. SPEC-003 owns the port and SPEC-005 the wire.
     Built in W3-S2 for the relay. The device router (local models, H12 lane pause) is later work. -->

## 1. Problem

A turn must still be answered when one provider is slow, overloaded or down, without the person seeing a restart, a duplicate or a cheaper model in a hard moment. A turn that shows any sign of crisis must stay on the careful route for the rest of its session, and nothing the device sends may move it back. Retries must not burn the Workers Free CPU budget or hammer a failing provider.

## 2. Goals and non-goals

- Goal: per-route chains from config; fallback before and after the first token (continuation, never `replace`); bounded jittered retries; a per-isolate breaker per model.
- Goal: routing that is sticky per session and escalate-only, driven by relay evidence, so a device cannot pick `chat.sensitive` to get a better model or `chat.everyday` to avoid it.
- Non-goal: the SSE wire format and the device outbox (SPEC-005, SPEC-025). Non-goal: eval locks, the Same Friend pin and capability `needs` (later, 06 §4.5).

## 3. Requirements (EARS)

- SG-MODEL-030 (unwanted) If an attempt fails before its first token with a retryable code, then the relay shall retry the same entry at most once after a full-jitter delay of at most min(800 ms, 250 ms · 2^attempt).
- SG-MODEL-031 (unwanted) If an attempt fails after its first token, is cancelled, or fails with a code that is not retryable, then the relay shall not retry that entry.
- SG-MODEL-032 (unwanted) If an attempt fails with `RateLimited`, then the relay shall retry the same entry only when `retry-after` is at most 1 s, waiting `retry-after` plus jitter.
- SG-MODEL-033 (ubiquitous) The relay shall keep the retry delays of one step within 3 s and within the step deadline.
- SG-MODEL-034 (event) When 5 breaker-relevant failures of one model occur within 30 s in one isolate, the relay shall open that model's breaker, counting no cancellation as a failure.
- SG-MODEL-035 (state) While a model's breaker is open, the relay shall skip its chain entry without calling it.
- SG-MODEL-036 (event) When 20 s have passed since a breaker opened, the relay shall admit exactly one probe call, closing the breaker on its success and reopening it on its failure.
- SG-MODEL-037 (unwanted) If every breaker refuses a step before any entry was tried, then the relay shall still try the first entry.
- SG-MODEL-038 (event) When the L2 classifier returns `crisis` or `concern`, the relay shall mark the turn and its session escalated.
- SG-MODEL-039 (event) When a model refuses before any text of a step was sent on a chat route other than `chat.sensitive`, the relay shall continue the step on the `chat.sensitive` chain in the same response and mark the session escalated.
- SG-MODEL-045 (unwanted) If a model refuses while the output check still holds text of that attempt, then the relay shall send none of it when the step escalates, and shall check and send it before `done` when the step cannot escalate.
- SG-MODEL-046 (unwanted) If a call admitted as a half-open probe ends without a verdict on the upstream, then the relay shall free the probe slot.
- SG-MODEL-040 (unwanted) If a device names `chat.sensitive` and the relay holds no escalation evidence for the turn, then the relay shall serve it on `chat.everyday`.
- SG-MODEL-041 (state) While a session is in the isolate's escalated-session book, the relay shall serve every chat turn of that session on `chat.sensitive`.
- SG-MODEL-042 (event) When a chain entry fails before its first token with a fallbackable error and no retry is due, the relay shall move to the next entry inside the same response with a new `meta` frame.
- SG-MODEL-043 (optional) Where `LLM_MODE` is `fixture`, the relay shall serve chat routes on two fixture models, with `chat.sensitive` led by the second one.
- SG-MODEL-044 (ubiquitous) The relay shall resolve a chain only from enabled allowlist entries with a registered adapter whose data recipient the user has consented to.

Notes. Escalation evidence, strongest first: relay L0 on the last user message; the install's live `crisisUntil` or the lease's crisis flag (SPEC-006); a continuation signed escalated (SPEC-005 SG-RELAY-041); the session already in the book; and, during the step, an L2 hit, a refusal or an output-check crisis hit (SPEC-008 SG-SAFE-022). Escalation only rises (P6). Anthropic entries stay `enabled: false` until the founder says "ready"; `dev` chains run on local Ollama then fixture; `prod` resolves to an empty chain today and the step ends with a typed error (SPEC-005 SG-RELAY-002). The session book is per isolate and best effort; the durable signals are `crisisUntil` and the signature. Proposed to W5: an L2 hit should also set `crisisUntil` (SPEC-008 SG-SAFE-008), so the lease flag carries it to tool steps on other isolates.

Notes (W3-S2 review fixes).
- Step deadline (SG-MODEL-033): the step deadline is measured from the start of the step, across chain entries, not from the start of the entry being retried.
- Refusal with held text (SG-MODEL-039, SG-MODEL-045): "before any text was sent" means the device has been shown nothing of the step. The output check holds an unfinished sentence back (SPEC-008 SG-SAFE-020), so the refusing model may have written words that never left the relay. On escalation they are dropped and the check starts again from the text the device shows, so the `chat.sensitive` reply is not prefixed with the refusal. With nowhere to escalate they are checked and sent, then `done{refusal}`: on `chat.sensitive` those words are often the model's own pointer to help.
- Probe slot (SG-MODEL-046): no-verdict ends are a client gone before the entry's `meta` was written, a cancelled call, and an adapter or `meta` that throws. Without this the breaker stays half-open with its one slot taken and the model is skipped for the isolate's life.
- Session book (SG-MODEL-041): the book's TTL (12 h) is checked on read and on add. A session that escalates again after its entry expired is recorded again; a live entry is never extended.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-004/P1 | model-based | ∀ sequences of failures, successes, cancellations and clock steps: the ring breaker equals a naive list model, and a cancellation only frees a held probe | SG-MODEL-034..036 | `packages/core/src/llm/llm.test.ts` (fast-check) |
| SPEC-004/P2 | invariant | ∀ error, attempt, spent time: no delay after the first token, after a cancel or for a non-retryable code; every delay ≤ the jitter cap and spent + delay ≤ 3 s | SG-MODEL-030..033 | `packages/core/src/llm/llm.test.ts` (fast-check) |
| SPEC-004/P3 | invariant | ∀ consent sets: the resolved chain contains no unconsented recipient | SG-MODEL-044 | `relay/src/retry/routing.test.ts` |
| SPEC-004/P4 | invariant | ∀ breaker states: a step that has tried nothing is admitted to some entry; ∀ `chat.*` routes the fixture chain is non-empty | SG-MODEL-037, SG-MODEL-043 | `packages/core/src/llm/llm.test.ts` (fast-check), `relay/src/retry/executor.test.ts`, `routing.test.ts` |
| SPEC-004/P5 | invariant | No `replace` frame on fallback, retry or refusal escalation | SG-MODEL-039, SG-MODEL-042 | `relay/src/retry/executor.test.ts` |
| SPEC-004/P6 | invariant | ∀ cause sequences: once escalated, `servedRoute` never returns a non-sensitive chat route | SG-MODEL-038..041 | `packages/core/src/llm/llm.test.ts` (fast-check) |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| 429 / 529 / 5xx / timeout before the first token | provider / RateLimited, Overloaded, Unavailable, Timeout | ≤ 1 retry (SG-MODEL-030..033), then next entry | none if a fallback answers | `provider.retry`, `provider.fallback` |
| Breaker open | — (no call) | next entry; the first entry if none admits (SG-MODEL-037) | none | `provider.fallback` after a failure; a skip at step start is not logged (proposed `provider.breaker`) |
| Failure after the first token | provider / per SPEC-001 | next entry continues the text (SPEC-005 SG-RELAY-003) | none | `provider.fallback` |
| Chain exhausted before any text | provider / the last error's code | none | CHAT-08 per SPEC-025 | `error{provider,…}` |
| Chain exhausted after text | provider / StreamDropped with contSig | device continuation (SPEC-005) | `errors.provider.continuing` | `provider.fallback` |
| Refusal before text, nowhere to escalate | finish `refusal` | none | Hollis's decline | `chat.turn.end` |

## 6. Complexity budget

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Breaker `allow` / `record*` (`SlidingBreaker`, fixed ring of 5 `Float64Array` timestamps) | every attempt | N = 5 | O(1) | O(N) | ≤ 0.01 ms | — | — |
| Breaker book (`Map` by model key, FIFO-bounded) | every attempt | ≤ 64 keys | O(1) | O(64) | — | — | — |
| `resolveRelayChain` (one `Map` over the allowlist) | every step, once per escalation | k ≤ 5 entries, m ≤ 16 models | O(k + m) | O(m) | < 0.05 ms | — | — |
| `retryDelayMs` (full jitter) | per failure | — | O(1) | O(1) | — | — | — |
| Escalated-session book (`Map` in insertion order as a FIFO, TTL 12 h checked on read) | every chat turn | ≤ 4,096 sessions, keys ≤ 110 chars | O(1) amortized | ≤ ~0.5 MB | — | — | lower capacity |
| Whole step incl. executor and output check | every step | 400 / 2,000 tokens | O(tokens) | O(HOLD_MAX) | < 10 ms CPU cold (Workers Free) | `relay/bench/turn-cpu.mjs` | prebuild the output automaton; Workers Paid (founder) |

Bench (V8 proxy, Windows dev machine, node 24, three fresh processes each, W3-S2; `relay/bench/turn-cpu.mjs` now sends a dev install token, and its large case is the 64,000-char contract cap): before (origin/main) cold 400 tokens 8.1–11.4 ms, 2,000 tokens 12.5–14.3 ms, 64 K last message 9.8–10.6 ms; warm p50 1.3–1.5 / 3.8–3.9 / 1.8–2.0 ms. After: cold 11.5–12.2 / 13.4–15.0 / 13.4–13.9 ms; warm p50 1.1–1.2 / 2.0–2.1 / 1.7–1.8 ms. Warm turns got cheaper (the sentence hold-back sends 9 frames instead of 62 for 400 tokens); cold turns cost ≈ 1.5–3 ms more, of which ≈ 0.9 ms is the lazy build of the output automaton (55 patterns, 784 states) and the rest first-run JIT of the new paths.

## 7. Open questions and UNVERIFIED items

- Cold-turn CPU on a deployed Free Worker is unmeasured (spike 3; no deploy before "ready"). Proposed to O: `gen-l0.ts` also prebuilds the output automaton (saves ≈ 0.9 ms cold).
- The breaker and session book live per isolate; fleet-wide incidents rely on SpendDO signals and upstream status (ALGORITHMS H11), not built yet.
- The composition root (`relay/src/index.ts`, O-owned) does not pass `breakers`, `sessions` or `retry`; `handleTurn` falls back to this isolate's `ISOLATE_STATE` and `TIMER_RETRY`. Proposed diff in the W3-S2 PR.
- No catalogued log events for a breaker change or an escalation; proposed to O: `provider.breaker {modelKey, state}` and `chat.route.escalated {cause}` (content-free).
- The device router (on-device models, H12 lane pause) and the eval lock are not built.
