---
id: SPEC-005
title: Relay turn protocol (SSE), stream normalization and resume
status: draft
owner: W3
reviewers: [O]
safety_critical: false
systems: [relay, SSE decoder]
areas: [RELAY]
adrs: [ADR-0010, ADR-0011]
flags: []
contracts: [packages/contracts/src/sse/frames.ts, packages/contracts/src/relay/turn-request.ts, packages/contracts/src/relay/routes.ts]
supersedes: null
date: 2026-12-07
---

# SPEC-005: Relay turn protocol (SSE), stream normalization and resume

<!-- LITE SPEC (SPEC-PROCESS §14, M0): requirements, properties, error table and budget rows only.
     `/v1/turn` exists in M0 (fixture, Ollama and Anthropic adapters; stub admission).
     Pending amendment from SPEC-025 (connectivity): signed `ckpt` frames replace the `contSig` on
     done/error, `: hb` heartbeats, and a duplicate step replays as StreamDropped instead of a 400
     (SG-NET-032). Those land through O's contracts batch and then amend SG-RELAY-004 and SG-RELAY-016. -->

## 1. Problem

The app must speak one wire format whatever model answers, so a provider swap needs no app release (06 §0.1). Replies stream token by token over mobile networks that drop. Hollis must finish his thought when an upstream model fails mid-reply (C2), and the relay must never store the text to do it. Every frame crosses a trust boundary in both directions.

## 2. Goals and non-goals

- Goal: one zod-typed SSE frame union, normalized in the relay; unknown frames are skipped.
- Goal: seamless in-response continuation on the next chain entry after a mid-stream failure.
- Goal: strict entry validation (role allowlist, per-route body caps, signed leases and continuations).
- Non-goal: admission and buckets (SPEC-006); router and breaker policy (SPEC-004); the device outbox and resume (SPEC-018/025).

## 3. Requirements (EARS)

- SG-RELAY-001 (event) When a valid first step arrives, the relay shall stream a `meta` frame carrying a signed lease before any other frame.
- SG-RELAY-002 (ubiquitous) The relay shall end every response with exactly one terminal frame, either `done` or `error`.
- SG-RELAY-003 (unwanted) If the upstream model fails after the first token, then the relay shall continue the reply on the next chain entry inside the same response, with a new `meta` frame and no `replace` frame.
- SG-RELAY-004 (unwanted) If every remaining chain entry fails after the first token, then the relay shall end with `error{provider, StreamDropped}` carrying the emitted character count and a continuation signature.
- SG-RELAY-005 (event) When the upstream fails before the first token with a fallbackable error, the relay shall move to the next chain entry without a continuation.
- SG-RELAY-006 (event) When the client disconnects, the relay shall abort the upstream request and write nothing more.
- SG-RELAY-007 (ubiquitous) The relay shall send a `replace` frame only after a refusal or an output-safety intervention.
- SG-RELAY-008 (unwanted) If an outgoing frame does not match the contract, then the relay shall treat it as a `Defect` and not send it.
- SG-RELAY-009 (ubiquitous) The relay shall coalesce text deltas to at least 32 bytes and flush pending text before any other frame.
- SG-RELAY-010 (ubiquitous) The relay shall send `error` frames with `{kind, code}` only, never a message.
- SG-RELAY-011 (event) When the SSE decoder meets a frame of unknown type, the SSE decoder shall skip it without failing the stream.
- SG-RELAY-012 (ubiquitous) The SSE decoder shall return a value for any input and never throw.
- SG-RELAY-013 (unwanted) If a request body exceeds its route's cap (256 KB for text routes, 4 MB for image routes) or fails schema validation, then the relay shall reject it with `{kind, code}` and field paths only.
- SG-RELAY-014 (unwanted) If a request carries a role other than `user` or `assistant`, then the relay shall reject it as `InvalidRequest`.
- SG-RELAY-015 (unwanted) If a continuation arrives without a valid signature, then the relay shall reject it as `InvalidRequest`.
- SG-RELAY-016 (unwanted) If the same `(clientTurnId, step 1)` arrives twice, then the relay shall not run the model a second time.
- SG-RELAY-017 (unwanted) If a step after the first arrives without a valid lease, then the relay shall reject it.
- SG-RELAY-018 (event) When a step after the first carries a valid lease, the relay shall serve it without a Durable Object call.
- SG-RELAY-019 (unwanted) If the Worker runs without `ENVIRONMENT` set, or in production with `LLM_MODE` other than `prod` or without the HMAC secret, then the relay shall refuse every request with `{kind, code}` and no stream.

### 3.1 Persona and prompt-cache layout (W3-S1; 06 §4.4, §5.6)

- SG-RELAY-020 (ubiquitous) The relay shall select the persona as a versioned, frozen artifact by the request's `personaVersion` and reject an unknown version; while the artifact is a stub it shall be flagged `stub` and carry no Life Chapter content (PLAN A12).
- SG-RELAY-021 (ubiquitous) The relay shall render the device's per-user block as tagged data at the start of the first user message and never in the system prompt.
- SG-RELAY-022 (ubiquitous) The relay shall render the tools, the system prompt and the first user message of a session byte-identically on every turn, and the system prompt identically for every user.
- SG-RELAY-023 (ubiquitous) The relay shall place volatile values (operator notes such as the local time, the tool-choice instruction, the continuation) after the last cache breakpoint.

### 3.2 Device relay provider (`apps/mobile/src/platform/models/relay`, W3-S1)

- SG-RELAY-024 (ubiquitous) The relay provider shall decode the SSE frame union into the normalized model events and pass the model-provider conformance kit.
- SG-RELAY-025 (ubiquitous) The relay provider shall send the route, persona version, session, UUIDv7 `clientTurnId` and the per-user block as `userBlock`, and refuse any other system text as `InvalidRequest` without a network call.
- SG-RELAY-026 (ubiquitous) The relay provider shall hand every decoded frame, including `safety`, `quota`, `mood` and the `contSig` of `done` and `error`, to the injected frame observer.
- SG-RELAY-027 (event) When a `quota` frame arrives, the relay provider shall send its receipt as `prevReceipt` on the next request.
- SG-RELAY-028 (event) When a turn is continued after a `meta` frame, the relay provider shall send the next step with that frame's lease and the same `clientTurnId`, and shall never replace text already shown.
- SG-RELAY-029 (unwanted) If a request fails before any `meta` frame, then the relay provider shall resend the same step with the same `clientTurnId`.
- SG-RELAY-030 (ubiquitous) The relay provider shall end every stream with exactly one typed terminal event (HTTP status, dropped body, step deadline or abort) that the error-copy catalogue maps to user copy.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-005/P1 | round-trip | ∀ valid frame f: `decodeFrame(JSON.parse(JSON.stringify(f))) = f` | SG-RELAY-012 | `packages/contracts/src/sse/frames.test.ts` |
| SPEC-005/P2 | invariant | ∀ JSON value v: `decodeFrame(v)` returns and never throws; unknown types decode to `{kind:'unknown'}` | SG-RELAY-011, SG-RELAY-012 | `packages/contracts/src/sse/frames.test.ts` |
| SPEC-005/P3 | invariant | ∀ chain and failure point: exactly one terminal frame, and no `replace` unless a refusal or safety intervention occurred | SG-RELAY-002, SG-RELAY-003, SG-RELAY-007 | `relay/src/retry/executor.test.ts` |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state (key) | Logged as |
|---|---|---|---|---|
| Body over cap, bad JSON, schema mismatch | validation / Malformed or SchemaMismatch (paths only) | none | `errors.validation.generic` (a bug) | `error{validation,…}` |
| Disallowed role, unsigned continuation, raw model ID | provider / InvalidRequest | none | letter-later | `error{provider,InvalidRequest}` |
| Missing or forged lease on step > 1 | validation / SchemaMismatch | device re-admits | none (transparent) | `error{validation,…}` |
| Upstream fails before first token | provider / per SPEC-001 table | retry once, then next entry | none if a fallback answers | `provider.retry`, `provider.fallback` |
| Upstream fails after first token, chain exhausted | provider / StreamDropped | device continuation from the outbox | `errors.provider.continuing` ("gathering his thoughts") | `provider.fallback` |
| Production misconfiguration | platform / NotSupported (fail closed) | none | letter-later + 988 line | `error{platform,…}` |
| Client gone | cancelled / user | none | none | none |

## 6. Complexity budget (relay CPU, Workers Free 10 ms limit)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Entry validation (zod, jitless) | every request | body ≤ 256 KB / 4 MB | O(bytes) | O(bytes) | ≤ 1 ms CPU (UNVERIFIED) | BENCH-RELAY-ENTRY | lower body caps |
| Lease / contSig HMAC verify | step > 1, continuation | 1 token | O(1) | O(1) | ≤ 0.1 ms | BENCH-RELAY-HMAC | n/a |
| Stream normalize + frame encode | every chunk | 2,000 tokens | O(bytes) | O(1) carry | ~0.3–1 ms / 400 tokens | BENCH-MODEL-NORMALIZE | pass-through flag |
| Delta coalescing | every delta | — | O(1) amortized | ≤ 32 B buffer | — | — | — |
| Cold `/turn` incl. L0 load, 400- and 2,000-token turns | first request per isolate | — | — | — | < 10 ms CPU (spike 3, not yet run) | spike 3 | Workers Paid (founder) |
| Prompt layout (`buildModelRequest`) | every step | userBlock ≤ 32,000 chars | O(request) | O(userBlock) | — | in `relay/bench/turn-cpu.mjs` | — |
| Device SSE decode (`SseSplitter` + `decodeFrame`) | every chunk on the phone | 2,000 tokens/turn | O(bytes) | O(longest frame) carry | — | — | — |
| Device turn ledger | every request | ≤ 16 open turns (Map, insertion-order eviction) | O(1) | O(16) | — | — | — |

`relay/bench/turn-cpu.mjs` in V8 (Windows dev machine, node 24; a proxy, not Workers CPU), W3-S1: cold 400-token turn 12.0–13.0 ms (M0 baseline 11.5–13.6 ms), cold 2,000-token turn 16.2–17.1 ms (baseline 15.0–15.3 ms), warm p50 1.2–1.3 ms / 3.3–3.4 ms; a 250 KB last user message adds ≈ 6 ms cold (18.7 ms), 2.3 ms warm. The turn now also runs the L2 subrequest (fixture provider) and the whole-message L0 scan.

## 7. Open questions and UNVERIFIED items

- Spike 1 (SSE through the Worker into `expo/fetch` on an Android **release** APK, no buffering) has not run; it needs a release build (W4/W6 on the emulator first).
- Spike 3 (cold `/turn` CPU on Free) has not run against a deployed Worker (no deploy until "ready"; `wrangler dev` numbers are not representative).
- Integration tests must read the SSE body before awaiting `waitOnExecutionContext`, or they deadlock (see `relay/src/routes/turn.test.ts`).
- The persona stub (0.2.0) is shorter than the 512-token minimum cacheable prefix on Haiku/Sonnet 5.5, so breakpoint 1 will not cache until the reviewed persona (PR #4) lands. `cache_read_input_tokens > 0` on turn 2 against dev (06 §5.6) is unverified: no paid call before "ready".
- The ModelEvent union has no `safety` event, so the device provider reports relay-only frames through an injected observer (SG-RELAY-026). A port event is proposed to O.
- Consented recipients come from the `ConsentToken` keys; no minter exists yet (packages/privacy), so device tests cover only the empty list.
