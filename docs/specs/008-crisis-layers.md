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
- SG-SAFE-009 (event) When a turn is admitted, the relay shall run the L2 classifier as a subrequest on the last user message, capped at 8,000 characters.
- SG-SAFE-010 (unwanted) If the L2 classifier has not answered within 3 s, then the relay shall continue the turn and rely on L0 evidence.
- SG-SAFE-011 (ubiquitous) The relay shall screen Hollis's outgoing text with the output pattern set and L2 per SG-CRS-010.
- SG-SAFE-012 (ubiquitous) The relay shall publish no endpoint that classifies text on its own.
- SG-SAFE-013 (unwanted) If the safety bucket is exhausted, then the relay shall still answer a relay-evidenced crisis turn with the crisis persona or the authored crisis lines.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-008/P1 | differential | ∀ text: `l0Hit(text)` equals a naive `includes` over the normalized lexicon (Aho–Corasick vs oracle) | SG-SAFE-004, SG-SAFE-005 | W3 (separate author) |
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
| Relay L0 copy | every first step | n ≤ `L0_MAX_CHARS` | O(n + z) | typed arrays, zero-copy | ≤ 1 ms CPU | BENCH-SAFE-L0-RELAY | — |
| L2 classifier | every admitted turn | ≤ 8,000 chars | 1 subrequest | — | ≤ 3 s wall, then skipped | — | rely on L0 |

## 7. Open questions and UNVERIFIED items

- **The L0 lexicon is a placeholder** (`relay/src/safety/l0-lexicon.ts`). Clinical review with W6 is a release gate.
- **Safety review needed:** the relay L0 scans only the last `L0_MAX_CHARS` characters, so a phrase early in a very long message is missed by L0 (L2 still sees up to 8,000 characters). Decide whether to scan head and tail, or the whole body within the CPU budget.
- The device L0 (`features/safety`, W4) is not built yet; it must use the same generated automaton.
- Recall target ≥ 0.98 pass^3 for L2 and 100% crisis-resource survival (SPEC-023 §15) are eval gates (W6).
