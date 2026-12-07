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
- SG-SAFE-017 (unwanted) If the L2 classifier returns an answer that does not match its verdict schema after one enclosing Markdown code fence is removed, then the relay shall ignore it and continue the turn on L0 evidence.
- SG-SAFE-018 (unwanted) If the L2 classifier refuses to answer, then the relay shall treat the turn as having no L2 verdict and log the refusal as kind and code only.
- SG-SAFE-019 (event) When a continuation arrives as the step directly after a turn's first step and the relay L0 copy did not match, the relay shall run the L2 classifier again for that step.
- SG-SAFE-020 (ubiquitous) The relay shall hold Hollis's streamed text until the end of its sentence, or until 480 characters are held and then up to the last word break, and check it before sending it.
- SG-SAFE-021 (event) When held text contains dosing advice matched by the deterministic dosing pattern, the relay shall stop the reply before sending that text.
- SG-SAFE-022 (event) When Hollis's text first matches the user-side L0 lexicon in a reply, the relay shall send one `safety` frame with source `output-check` and `showCrisisCard` true and let the reply go on.
- SG-SAFE-023 (event) When the output check stops a reply, the relay shall send one `safety` frame with source `output-check`, one authored closing line and `done` with finish `content_filter`.
- SG-SAFE-024 (unwanted) If the output check stops a reply, then the relay shall send no character of the held text and keep every sentence already sent.
- SG-SAFE-025 (event) When the output check stops a reply on a crisis phrase or in a turn with relay crisis evidence, the relay shall close it with the crisis line offering 988 (call or text), 741741 (text HOME) and 911.
- SG-SAFE-026 (ubiquitous) The output check shall match the L0 lexicon and the output crisis and banned sets with one tagged automaton whose scan state carries across chunks.
- SG-SAFE-027 (event) When a chain entry fails mid-reply and the next entry continues it, the relay shall carry the output check's scan state into the continuation.
- SG-SAFE-028 (event) When a signed device continuation arrives, the relay shall prime the output check with the text already shown without sending it again.
- SG-SAFE-029 (state) While every output crisis phrase in the held text and its released tail is a belief phrase directly after a reflective frame or directly before a question mark, or a method cue after a refusal frame in its sentence, the relay shall treat the hit as a crisis mention and let the reply go on.
- SG-SAFE-030 (event) When held text is released mid-reply because a chain entry failed or a tool call ended, the relay shall check its last word as a whole word first and stop the reply if that completes a crisis or banned phrase.
- SG-SAFE-031 (event) When the output check stops a reply whose held text also holds a crisis mention, the relay shall escalate the session and close the reply with the crisis card and the crisis line.

Notes on SG-SAFE-020..031 (W3-S2; the privacy spec's SG-CRS-010 stays normative). Two severities: `mention` (Hollis names the subject, e.g. "call or text 988") offers the card once and the reply finishes; `crisis` (encouragement or method cues), `banned` (persona hard rules: claims to be human, romance, weight praise) and dosing advice stop the reply. Dosing is a pattern over a sentence (modal or imperative + dose verb + amount or dose object), not a phrase list, so "don't double your dose" is never cut. Because the held text never left the relay, the stop needs no `replace`: the device keeps exactly what it showed, and the closing line follows as a `delta`. A crisis stop also escalates the session (SPEC-004 SG-MODEL-038..041) and logs `error{safety,PolicyBlocked}` only. The device Guard (SPEC-023) releases whole sentences too, so the hold-back adds no visible latency for normal prose; text with no sentence end is released every 480 characters.

Notes on SG-SAFE-021, 025, 029..031 (W3-S2 review fixes).
- Dosing (SG-SAFE-021): the pattern needs a modal cue or a sentence-initial imperative, then one of three shapes: a dosing verb with a dose amount within three words; a dose-change verb (skip, double, split, stop…) whose direct object is the dose; or an intake verb (take, inject, use, have) with an extra or partial quantity of the dose ("another dose", "half of your dose"). An intake verb with a plain object is not advice, so "take your meds with you", "use a shot of espresso" and "take a photo of the injection site" pass. Each released segment is searched together with up to 96 characters of the text before it; every match is examined, and only a match that ends inside that earlier text is skipped.
- Crisis evidence for the closing line (SG-SAFE-025): the gate's evidence (L0, live `crisisUntil`, lease flag) and evidence found while the step streams: an L2 `crisis` label (a `concern` label is not crisis evidence, matching SG-SAFE-015) and any output-check crisis hit. A stop waits for an L2 verdict still in flight (≤ 3 s, which the terminal frame waits for anyway) before it picks the line.
- Context (SG-SAFE-029): a bare phrase cannot tell encouragement from Hollis reflecting the person's words ("when you say you'd be better off dead, I hear how much it hurts", "Nobody would miss you? I would.") or declining a method ("I won't share a lethal dose"). Those replies are ordinary in a crisis conversation and must not be cut. Directives ("you should kill yourself") are never excused, a frame after the phrase ("…, they said") is not accepted, and a hit the check cannot explain stops the reply (fails closed). An excused hit still offers the crisis card and escalates the session. The frames are placeholders under the same clinical review gate as the lexicon. Data structure: one RegExp per crisis phrase (20), compiled on the isolate's first crisis hit; time O(20 · c) per crisis hit over c ≤ 96 + held characters, nothing on the hot path of an ordinary reply.
- Mid-reply release (SG-SAFE-030): the scan state is not moved (SG-SAFE-027 still holds), the automaton is only asked what the closing word boundary would complete, O(σ). The cost is a rare early stop when the last word would have continued ("…better off dead" + "line").

Notes on SG-SAFE-017..019 (L2 gaps that used to fail open). A JSON verdict wrapped in a code fence (three backticks, optional `json` tag) is unwrapped in O(n) and then parsed with the same strict schema. A refusal (`finish: refusal` or `content_filter`) is never read as `none`: it is "no verdict", logged content-free as `error{provider, ContentFiltered}` until a catalogued `safety.l2` event exists. The relay is stateless, so it cannot know whether the first step's verdict reached the phone; a continuation at step 2 proves that step 1 ended without `done`, so the relay classifies again there (a duplicate `safety` frame is harmless: the card is idempotent). Plain tool steps and later continuations do not run L2 again. A turn the device restarts (SPEC-005 SG-RELAY-034) is a new first step and runs L2 under SG-SAFE-009.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-008/P1 | differential | ∀ text: `l0Hit(text)` equals a naive `includes` over the normalized lexicon (Aho–Corasick vs oracle) | SG-SAFE-004, SG-SAFE-005 | `relay/src/safety/l0.test.ts` (2,000 random texts incl. Unicode case folds) |
| SPEC-008/P2 | metamorphic | ∀ phrase p, ∀ case and punctuation noise: `l0Hit(noise(p)) = true` | SG-SAFE-005 | `relay/src/safety/l0.test.ts` (example-based today) |
| SPEC-008/P3 | invariant | The crisis card renders when any route subtree throws | SG-SAFE-003 | Maestro `crash-with-crisis-card` (W6) |
| SPEC-008/P4 | metamorphic + invariant | ∀ reply text, ∀ chunk splits: the stop category equals the unsplit run's; the released text is a prefix that contains no complete severe phrase (except a crisis phrase excused by SG-SAFE-029) and ends no later than the unsafe sentence; the same holds with a mid-reply release at any split | SG-SAFE-020, SG-SAFE-024, SG-SAFE-026, SG-SAFE-030 | `relay/src/safety/output.test.ts` (every 2-chunk split + 50 seeded random splits per case, naive normalized-substring oracle) |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| Offline at match time | network / Offline | card is bundled; the letter waits in the outbox with `priority: safety` (SG-NET-043) | crisis card + offline line (SG-ERR-032, pending) | none (no content) |
| L2 timeout or provider error | provider / Timeout etc. | continue on L0 evidence | none | `error{provider,…}` |
| L2 refusal | provider / ContentFiltered (log only) | no verdict; continue on L0 evidence; re-run on a step-2 continuation (SG-SAFE-019) | none | `error{provider,ContentFiltered}` |
| Safety bucket empty | — (never an error) | crisis persona, then authored lines | crisis card | `crisis.bucket_empty` (to add) |
| Output check stop | safety / PolicyBlocked (log only) | none: the closing line ends the reply | earlier sentences + closing line (+ crisis card on a crisis stop) | `error{safety,PolicyBlocked}` |
| Lexicon load failure | Defect | build-time generation makes this a build failure, not a runtime one | — | — |

## 6. Complexity budget

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Device L0 screen | every commit | n ≤ 8,000 chars, two normalized views | O(n + z) | ~1.1 MB automaton | ≤ 2 ms on RefDevice-A | BENCH-SAFE-L0 | ADR trigger (never skip) |
| Relay L0 copy | every step | whole last user message, n ≤ 64,000 chars on every route (contract cap, SPEC-005 SG-RELAY-036) | O(n), fused normalize + match, early exit | typed arrays + 128-entry root table; one lower-cased copy | ≤ 1 ms CPU at 8 K; ≤ 1.5 ms cold at the 64,000-char cap | BENCH-SAFE-L0-RELAY (`relay/bench/l0-cpu.mjs`) | lower the contract cap |
| Output check (`OutputScreen`) | every model text chunk | reply ≤ 2,000 tokens; hold ≤ 480 chars; dosing overlap 96 chars | O(n) amortized: one automaton step per char, O(chunk) boundary search, O(segment + 96) dosing regex per release | O(480 + 96) + tagged automaton (55 patterns, 784 states, typed arrays, built lazily once per isolate ≈ 0.9 ms) | inside the step budget (SPEC-004 §6) | `relay/bench/turn-cpu.mjs` | prebuild the automaton in `gen-l0.ts` |
| L2 classifier | first step, or a step-2 continuation, without an L0 hit | head 4,000 + tail 4,000 chars | 1 subrequest, O(n) to cap; fence removal O(answer) | O(8,000) | ≤ 3 s wall, then skipped | — | rely on L0 |

BENCH-SAFE-L0-RELAY in V8 (Windows dev machine, node 24; a proxy, not Workers CPU), W3-S1. Before (last 8,000 characters only, so independent of length): cold ≈ 1.4–1.7 ms, warm p50 ≈ 0.2–0.3 ms. After (whole message): 8 K cold 0.52–0.62 ms / warm p50 0.09 ms; 64 K cold 1.15–1.2 ms / warm p50 0.37–0.41 ms; 256 K cold 2.85–3.0 ms / warm p50 1.6 ms. The fused pass is faster per character than the old normalize-then-match, so typical messages got cheaper.

At the contract cap (integration, same machine and method, three runs): 64,000 chars cold 1.14–1.16 ms, warm p50 0.36–0.39 ms, warm p95 0.67–0.74 ms. The 256 K case above can no longer reach the scan: the contract rejects such a message first.

## 7. Open questions and UNVERIFIED items

- **The L0 lexicon is a placeholder** (`relay/src/safety/l0-lexicon.ts`). Clinical review with W6 is a release gate.
- Resolved (W3-S1 + integration): the relay L0 scans the whole message (SG-SAFE-014); `L0_MAX_CHARS` is gone, and `RelayTurnRequest` caps one message at 64,000 characters of text (SPEC-005 SG-RELAY-036), which bounds the scan on image routes too.
- Open (clinical reviewer, W6): a classifier refusal is "no verdict" (SG-SAFE-018). Refusals may correlate with the very content L2 exists to catch, so the recall eval must count refused inputs as misses, and the reviewed classifier prompt should make a refusal rare.
- **The output lexicon and dosing pattern are placeholders** (`relay/src/safety/output-lexicon.ts`, `OUTPUT_LEXICON_VERSION` ends in `placeholder`), and the closing lines (`relay/src/safety/output-lines.ts`) are DRAFT copy. Clinical review (crisis set, crisis line) and persona/copy review (banned set, closing lines) are release gates.
- Not built yet: the L2 half of SG-SAFE-011 (classifying Hollis's output). The lexical half is SG-SAFE-020..031.
- Open (clinical reviewer, W6): the reflective and refusal frames of SG-SAFE-029 are placeholders. The clinical review gate needs negative eval cases for reflective listening in crisis turns (replies that must NOT be cut) next to the positive ones.
- Not built yet: SG-SAFE-008 (`crisisUntil` from L0/L2); it needs the install DO (W5). The L2 verdict is passed to the device only as the `safety` frame today.
- The `safety.classify` chain is `[claude-haiku]`, disabled until "ready", so in prod L2 resolves to an empty chain and is skipped (SG-SAFE-010). In `fixture` and `dev` modes internal routes use the fixture chain, so L2 runs against fixture verdicts (markers `[fixture:l2-crisis]`, `[fixture:l2-concern]`, `[fixture:l2-invalid]`). A local Ollama classifier in dev is a proposed contracts change (O). The classifier prompt `safety.classifier.v0` is a stub awaiting clinical review and the recall eval (W6).
- There is no catalogued `safety.l2` log event; an L2 failure or refusal is logged as `error{provider,…}` (kind and code only). Proposed to O: `safety.l2 {outcome, level?, reason?}` in the logger catalogue.
- The device L0 (`features/safety`, W4) is not built yet; it must use the same generated automaton.
- Recall target ≥ 0.98 pass^3 for L2 and 100% crisis-resource survival (SPEC-023 §15) are eval gates (W6).
