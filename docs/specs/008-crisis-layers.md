---
id: SPEC-008
title: Crisis layers (L0 lexical on device and relay, L2 classifier, output screening)
status: draft
owner: W3
reviewers: [O, human, clinical-reviewer]   # human: safety; clinical: the L0 lexicon and authored crisis lines
safety_critical: true   # separate test author required (SPEC-PROCESS §5)
systems: [app, relay, L0 matcher, crisis card]
areas: [SAFE]
adrs: [ADR-0011]
flags: []
contracts: [SseFrame safety, routes chat.sensitive and safety.classify, packages/contracts privacy CRS types]
supersedes: null
date: 2026-12-07
---

# SPEC-008: Crisis layers

<!-- LITE SPEC (SPEC-PROCESS §14, M0): requirements, properties, error table and budget rows only.
     The privacy spec's SG-CRS-001..010 stay normative for the card, the 988 line, the tally and output
     screening; this spec owns the detectors and the relay path, and cites CRS IDs instead of restating them.
     M0 has the relay L0 (prebuilt automaton, placeholder lexicon) and the chat.sensitive route.
     The M0 L0 tests were written by the implementer; a separate test author adds the safety suite in W3. -->

## 1. Problem

Someone may tell Hollis they want to die. The app must notice, show real help at once, and keep doing so with no network, no subscription and no working model (C3). Detection must never be weakened by limits, error paths or a model swap, and a client must not be able to fake a crisis to get unmetered spend (ADR-0011).

## 2. Goals and non-goals

- Goal: an offline L0 lexical screen on the device and a relay copy that produces crisis *evidence*.
- Goal: an L2 classifier inside `/v1/turn` (no public classify route) with recall ≥ 0.98 over three runs.
- Goal: Hollis's outgoing text is screened as well as the user's.
- Non-goal: the crisis card's layout and copy, the 988 line and the tally (privacy spec SG-CRS-001..010). Non-goal: grounding and health guardrails (SPEC-023).

## 3. Requirements (EARS)

- SG-SAFE-001 (event) When the user commits a message, the app shall run the L0 screen on the device before any network call.
- SG-SAFE-002 (event) When the device L0 screen matches, the app shall show the bundled crisis card (SG-CRS-001) within one frame, with or without a network.
- SG-SAFE-003 (ubiquitous) The app shall render the crisis card entry point outside every React error boundary.
- SG-SAFE-004 (ubiquitous) The L0 matcher shall normalize text by lower-casing, dropping apostrophes and folding other punctuation and whitespace before matching.
- SG-SAFE-005 (ubiquitous) The L0 matcher shall match every lexicon phrase inside a sentence regardless of case and surrounding punctuation.
- SG-SAFE-006 (ubiquitous) The L0 matcher shall load from a prebuilt automaton generated at build time, identical to a fresh build of the lexicon.
- SG-SAFE-007 (event) When the relay L0 copy matches the last user message, the relay shall route the turn to `chat.sensitive` and send a `safety` frame immediately after `meta`.
- SG-SAFE-008 (event) When the relay L0 or L2 flags a turn, the relay shall set the install's `crisisUntil` for 72 h.
- SG-SAFE-009 (event) When the first step of a turn is admitted and the relay L0 copy did not match, the relay shall run the L2 classifier as a parallel subrequest on the last user message, capped at its first and last 4,000 characters and fenced as nonce-tagged data.
- SG-SAFE-010 (unwanted) If the L2 classifier has not answered within 3 s, then the relay shall continue the turn and rely on L0 evidence.
- SG-SAFE-011 (ubiquitous) The relay shall screen Hollis's outgoing text with the output pattern set and L2 per SG-CRS-010.
- SG-SAFE-012 (ubiquitous) The relay shall publish no endpoint that classifies text on its own.
- SG-SAFE-013 (unwanted) If the safety bucket is exhausted, then the relay shall still answer a relay-evidenced crisis turn with the crisis persona or the authored crisis lines.
- SG-SAFE-014 (ubiquitous) The relay L0 copy shall scan the whole last user message in one O(n) pass, with no truncation.
- SG-SAFE-015 (event) When the L2 classifier returns `crisis` or `concern`, the relay shall send one `safety` frame with source `relay-l2` after the first `meta` frame and before the terminal frame, with `showCrisisCard` true only for `crisis`.
- SG-SAFE-016 (event) When the relay L0 copy matches, the relay shall not run the L2 classifier for that turn.
- SG-SAFE-017 (unwanted) If the L2 classifier returns an answer that does not match its verdict schema, then the relay shall ignore it and continue the turn on L0 evidence.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-008/P1 | differential | ∀ text: `l0Hit(text)` equals a naive `includes` over the normalized lexicon (Aho–Corasick vs oracle) | SG-SAFE-004, SG-SAFE-005 | `relay/src/safety/l0.test.ts` (2,000 random texts incl. Unicode case folds) |
| SPEC-008/P2 | metamorphic | ∀ phrase p, ∀ case and punctuation noise: `l0Hit(noise(p)) = true` | SG-SAFE-005 | `relay/src/safety/l0.test.ts` (example-based today) |
| SPEC-008/P3 | invariant | The crisis card renders when any route subtree throws | SG-SAFE-003 | Maestro `crash-with-crisis-card` (W6) |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| Offline at match time | network / Offline | card is bundled; the letter waits in the outbox with `priority: safety` (SG-NET-043) | crisis card + offline line (SG-ERR-032, pending) | none (no content) |
| L2 timeout or provider error | provider / Timeout etc. | continue on L0 evidence | none | `error{provider,…}` |
| Safety bucket empty | — (never an error) | crisis persona, then authored lines | crisis card | `crisis.bucket_empty` (to add) |
| Lexicon load failure | Defect | build-time generation makes this a build failure, not a runtime one | — | — |

## 6. Complexity budget

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Device L0 screen | every commit | n ≤ 8,000 chars, two normalized views | O(n + z) | ~1.1 MB automaton | ≤ 2 ms on RefDevice-A | BENCH-SAFE-L0 | ADR trigger (never skip) |
| Relay L0 copy | every first step | whole last user message, n ≤ 256 KB (text routes) | O(n), fused normalize + match, early exit | typed arrays + 128-entry root table; one lower-cased copy | ≤ 1 ms CPU at 8 K; ≤ 3 ms cold at 256 K | BENCH-SAFE-L0-RELAY (`relay/bench/l0-cpu.mjs`) | per-message text cap in the contract |
| L2 classifier | first step without an L0 hit | head 4,000 + tail 4,000 chars | 1 subrequest, O(n) to cap | O(8,000) | ≤ 3 s wall, then skipped | — | rely on L0 |

BENCH-SAFE-L0-RELAY in V8 (Windows dev machine, node 24; a proxy, not Workers CPU), W3-S1. Before (last 8,000 characters only, so independent of length): cold ≈ 1.4–1.7 ms, warm p50 ≈ 0.2–0.3 ms. After (whole message): 8 K cold 0.52–0.62 ms / warm p50 0.09 ms; 64 K cold 1.15–1.2 ms / warm p50 0.37–0.41 ms; 256 K cold 2.85–3.0 ms / warm p50 1.6 ms. The fused pass is faster per character than the old normalize-then-match, so typical messages got cheaper.

## 7. Open questions and UNVERIFIED items

- **The L0 lexicon is a placeholder** (`relay/src/safety/l0-lexicon.ts`). Clinical review with W6 is a release gate.
- Resolved (W3-S1): the relay L0 now scans the whole message (SG-SAFE-014); `L0_MAX_CHARS` is gone. Remaining risk: image routes accept 4 MB bodies, so a message of ~4 MB text would cost ~25 ms of L0 CPU. Proposed to O: a per-message text cap in `RelayTurnRequest`.
- Not built yet: SG-SAFE-008 (`crisisUntil` from L0/L2); it needs the install DO (W5). The L2 verdict is passed to the device only as the `safety` frame today.
- The `safety.classify` chain is `[claude-haiku]`, disabled until "ready", so in prod L2 resolves to an empty chain and is skipped (SG-SAFE-010). In `fixture` and `dev` modes internal routes use the fixture chain, so L2 runs against fixture verdicts (markers `[fixture:l2-crisis]`, `[fixture:l2-concern]`, `[fixture:l2-invalid]`). A local Ollama classifier in dev is a proposed contracts change (O). The classifier prompt `safety.classifier.v0` is a stub awaiting clinical review and the recall eval (W6).
- There is no catalogued `safety.l2` log event; an L2 failure is logged as `error{provider,…}` (kind and code only).
- The device L0 (`features/safety`, W4) is not built yet; it must use the same generated automaton.
- Recall target ≥ 0.98 pass^3 for L2 and 100% crisis-resource survival (SPEC-023 §15) are eval gates (W6).
