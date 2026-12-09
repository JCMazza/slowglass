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
- SG-RELAY-018 (event) When a step after the first carries a valid lease, the relay shall serve it after one `InstallDO.claim` call and without reading any limit (SPEC-006 SG-LIMIT-003, SG-LIMIT-028).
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

### 3.3 Admission wiring, restart signals and the text cap (integration of W3-S1 with W5-S1a)

`/v1/turn` is gated by SPEC-006's `admitStep` (install token, then admission or the lease check). A phone must never be stranded on a turn the relay will not serve again: the relay says so with a typed, content-free signal and the device restarts the turn once. SPEC-025's checkpoint replay (SG-NET-032) will later replace `DuplicateTurn` with a `StreamDropped` replay; until O's contracts batch lands, these rules hold.

- SG-RELAY-031 (unwanted) If the same `(clientTurnId, step 1)` arrives again after it was admitted, then the relay shall answer HTTP 409 with `provider/DuplicateTurn` as `{kind, code}` only and open no stream.
- SG-RELAY-032 (unwanted) If a step after the first carries a genuine lease that has expired or whose step allowance is spent, then the relay shall answer HTTP 409 with `provider/LeaseExpired` as `{kind, code}` only and open no stream.
- SG-RELAY-033 (event) When a first step carries `restartOf` together with a continuation, the relay shall verify the continuation signature against the `restartOf` turn id instead of `clientTurnId`.
- SG-RELAY-034 (event) When the relay answers `DuplicateTurn` or `LeaseExpired`, the relay provider shall restart the turn once at step 1 under a fresh `clientTurnId`, sending the same messages and, with a continuation, `restartOf`.
- SG-RELAY-035 (unwanted) If a turn that has already restarted once is answered with `DuplicateTurn` or `LeaseExpired`, then the relay provider shall end the stream with that typed error and send no further request.
- SG-RELAY-036 (unwanted) If the text of one message exceeds 64,000 characters, then the relay shall reject the request with `{kind, code}` and the field path only.
- SG-RELAY-037 (ubiquitous) The relay provider shall send the install token as an `Authorization: Bearer` header on every request and make no network call while it holds no token.
- SG-RELAY-038 (optional) Where `ENVIRONMENT` is `dev` and the request host is `localhost`, `127.0.0.1` or `[::1]`, the relay shall mint a probation install token on `POST /v1/dev/install-token`.
- SG-RELAY-039 (unwanted) If `POST /v1/dev/install-token` arrives when `ENVIRONMENT` is not `dev` or the request host is not a loopback address, then the relay shall answer 404.
- SG-RELAY-040 (unwanted) If a step after the first arrives on a lease that has already been served, on this relay isolate or any other, then the relay shall answer HTTP 409 with `provider/DuplicateTurn` as `{kind, code}` only and open no stream.
- SG-RELAY-041 (ubiquitous) The relay shall sign every continuation of an escalated turn over the turn id with a fixed escalation suffix, and every other continuation over the turn id alone.
- SG-RELAY-042 (event) When a continuation's signature verifies as escalated, the relay shall serve the continued or restarted turn on `chat.sensitive`, even in an isolate that has never seen its session.
- SG-RELAY-043 (unwanted) If a continuation carries a signature issued for the other escalation state or another turn, then the relay shall not read it as the state it claims.

Notes. The restart budget is one per turn, kept in the device turn ledger, so two requests is the most one `stream()` call can send (SG-RELAY-035). `restartOf` is accepted only on step 1 with a continuation (contract refinement); it proves nothing by itself, since the continuation still needs the relay's signature for that turn. A forged, misbound or wrong-step lease stays `validation/SchemaMismatch` (SG-RELAY-017): only a lease the relay itself issued for this turn and install can be "expired". `checkLease` therefore tests binding and step before expiry (SPEC-006 SG-LIMIT-027). A token failure is answered from the `Authorization` header before the body is read (SPEC-006 SG-LIMIT-026), so a request with no valid token gets 401 even when its body is malformed or oversized. The text cap counts UTF-16 code units summed over a message's text parts and tool-result text; 64,000 units are at most 192 KB of UTF-8, so a message at the cap fits a text route's 256 KB body cap in any script, and image routes (4 MB bodies) can no longer carry megabytes of text into the L0 scan. SG-RELAY-039 is the defence against a deploy that forgot `--env production`: such a Worker still has `ENVIRONMENT=dev`, but its public host is never loopback. From the Android emulator, reach `wrangler dev` with `adb reverse` so the host is `localhost`; `10.0.2.2` gets 404.

Notes on SG-RELAY-041..043 (W3-S2). The signature input is `turnId ‖ "#sensitive"` for an escalated turn, with the existing `cont` HMAC; the wire format and the device do not change. A UUID turn id never contains `#`, so the two inputs never collide. The relay signs a `StreamDropped` and the `done` signature only after the L2 verdict is in, so an L2 escalation is never lost to a drop. Verify tries the escalated form first, so a plain signature costs two HMAC verifies.

### 3.4 App wiring: the relay link (`apps/mobile/src/composition`, O, ws/o-wire-relay)

- SG-RELAY-044 (unwanted) If the relay answers a turn with the single frame `error{kind: domain, code: AllowanceDeferred}` (the soft landing, SPEC-006 SG-LIMIT-007), then the relay provider shall end the stream with the `domain/AllowanceDeferred` error, carrying `retryAt` as the device clock plus the frame's `retryAfterMs` when the frame names a wait, and shall send no further request for that call.
- SG-RELAY-045 (optional) Where the injected fetch owns the install token (the provider is built without the `installToken` dependency), the relay provider shall send its requests without setting an `Authorization` header of its own.
- SG-RELAY-046 (state) While less than 30 minutes have passed since the app's last relay request, the app shall send the same session id and session start time; otherwise it shall start a new session with a fresh UUIDv7 id and the current device time.
- SG-RELAY-047 (unwanted) If the build's app config has no relay origin, or a malformed one, then the composition root shall build no relay link, log kind and code only and not throw; when it has one, the composition root shall build the link without making a network request.

Notes on SG-RELAY-044..047. The soft landing needed one core port change: `ModelStreamError` gains `domain/AllowanceDeferred` (`AllowanceDeferredError`), because a provider code would have been retried, counted by the breaker or shown as a "problem on our side" alert. The catalogue already maps it: LIM-01, or LIM-03 when the held install pass is on the probation tier (`RelayLink.installTier()`). The relay link (`createRelayLink`) is pure wiring with no Expo import: the install token store → `createInstallTokenSource` → `withInstallToken(source, fetch)` → the relay provider, so the same graph runs on the phone over `expo/fetch` and in Node against `wrangler dev` (`apps/mobile/src/composition/relay-link.live.test.ts`, run with `pnpm --filter @slowglass/mobile test:live`; not part of `pnpm verify`). The dev origin is `http://127.0.0.1:8799` from `extra.relayOrigin` in `app.config.ts` (`pnpm --filter @slowglass/relay dev:local`), reached from the emulator with `adb reverse tcp:8799 tcp:8799`; a local release APK also needs `SLOWGLASS_LOCAL_RELAY=1` at prebuild (loopback-only clear text, removed again by any prebuild without the flag); a production build has no origin until the founder deploys the relay. The session idle time is a device constant equal to the relay's `sessionIdleMs`.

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
| Missing, forged, misbound or wrong-step lease on step > 1 | validation / SchemaMismatch (HTTP 400) | none | CHAT-05 | `error{validation,…}` |
| Replayed `(clientTurnId, step 1)`, or a later step whose lease was already served (SG-RELAY-040) | provider / DuplicateTurn (HTTP 409, no stream) | the relay provider restarts once under a fresh `clientTurnId` | none while restarting; then CHAT-08 | none (expected flow) |
| Expired or spent lease on step > 1 | provider / LeaseExpired (HTTP 409, no stream) | the relay provider restarts once at step 1, carrying the continuation with `restartOf` | none while restarting; then CHAT-03 (partial shown) or CHAT-08 | none (expected flow) |
| Install token missing, forged or expired | network / AttestationFailed or TokenExpired (HTTP 401, SPEC-006) | device re-registers or refreshes (W5-S1b) | none (ATT-01, ATT-02) | none |
| Allowance spent (soft landing, SG-RELAY-044) | domain / AllowanceDeferred (one frame on HTTP 200) | none; after `retryAt` | LIM-01, or LIM-03 on a probation install; typed text is kept | none |
| No relay origin in app config, or a malformed one (SG-RELAY-047) | validation / SchemaMismatch at start-up | none | letter-later | `error{validation,…}` |
| One message over 64,000 characters of text | validation / SchemaMismatch, path `messages` | none; the composer caps letters far below this (SG-ERR-033) | CHAT-05 (CHAT-06 from the composer) | `error{validation,…}` |
| Upstream fails before first token | provider / per SPEC-001 table | retry once, then next entry | none if a fallback answers | `provider.retry`, `provider.fallback` |
| Upstream fails after first token, chain exhausted | provider / StreamDropped | device continuation from the outbox | `errors.provider.continuing` ("gathering his thoughts") | `provider.fallback` |
| Production misconfiguration | platform / NotSupported (fail closed) | none | letter-later + 988 line | `error{platform,…}` |
| Client gone | cancelled / user | none | none | none |

## 6. Complexity budget (relay CPU, Workers Free 10 ms limit)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Entry validation (zod, jitless) | every request | body ≤ 256 KB / 4 MB | O(bytes) | O(bytes) | ≤ 1 ms CPU (UNVERIFIED) | BENCH-RELAY-ENTRY | lower body caps |
| Lease / contSig HMAC verify | step > 1, continuation | 1 token | O(1); a plain contSig costs 2 verifies (SG-RELAY-041) | O(1) | ≤ 0.1 ms (≤ 0.2 ms plain contSig) | BENCH-RELAY-HMAC | n/a |
| Stream normalize + frame encode | every chunk | 2,000 tokens | O(bytes) | O(1) carry | ~0.3–1 ms / 400 tokens | BENCH-MODEL-NORMALIZE | pass-through flag |
| Delta coalescing | every delta | — | O(1) amortized | ≤ 32 B buffer | — | — | — |
| Cold `/turn` incl. L0 load, 400- and 2,000-token turns | first request per isolate | — | — | — | < 10 ms CPU (spike 3, not yet run) | spike 3 | Workers Paid (founder) |
| Prompt layout (`buildModelRequest`) | every step | userBlock ≤ 32,000 chars | O(request) | O(userBlock) | — | in `relay/bench/turn-cpu.mjs` | — |
| Device SSE decode (`SseSplitter` + `decodeFrame`) | every chunk on the phone | 2,000 tokens/turn | O(bytes) | O(longest frame) carry | — | — | — |
| Device turn ledger | every request | ≤ 16 open turns (Map keyed by the caller's turn id, insertion-order eviction; holds the wire id, step, lease and the one-restart flag) | O(1) | O(16) | — | — | — |
| Per-message text cap (contract refinement) | every request | ≤ 400 messages × parts | O(parts) | O(1) | inside entry validation | BENCH-RELAY-ENTRY | — |
| Device restart after a 409 signal | at most once per turn | 1 small JSON body | O(body) | O(1) | 1 extra request | — | — |

`relay/bench/turn-cpu.mjs` in V8 (Windows dev machine, node 24; a proxy, not Workers CPU), W3-S1: cold 400-token turn 12.0–13.0 ms (M0 baseline 11.5–13.6 ms), cold 2,000-token turn 16.2–17.1 ms (baseline 15.0–15.3 ms), warm p50 1.2–1.3 ms / 3.3–3.4 ms; a 250 KB last user message adds ≈ 6 ms cold (18.7 ms), 2.3 ms warm. The turn now also runs the L2 subrequest (fixture provider) and the whole-message L0 scan.

W3-S2 (fallback, breakers, escalation and the output-side check): numbers in SPEC-004 §6. The bench now sends a dev install token (it answered 401 since W5-S1a) and its large case is the 64,000-char contract cap.

## 7. Open questions and UNVERIFIED items

- Spike 1 (SSE through the Worker into `expo/fetch` on an Android **release** APK, no buffering) has not run; it needs a release build (W4/W6 on the emulator first).
- Spike 3 (cold `/turn` CPU on Free) has not run against a deployed Worker (no deploy until "ready"; `wrangler dev` numbers are not representative).
- Integration tests must read the SSE body before awaiting `waitOnExecutionContext`, or they deadlock (see `relay/src/routes/turn.test.ts`).
- The persona stub (0.2.0) is shorter than the 512-token minimum cacheable prefix on Haiku/Sonnet 5.5, so breakpoint 1 will not cache until the reviewed persona (PR #4) lands. `cache_read_input_tokens > 0` on turn 2 against dev (06 §5.6) is unverified: no paid call before "ready".
- The ModelEvent union has no `safety` event, so the device provider reports relay-only frames through an injected observer (SG-RELAY-026). A port event is proposed to O.
- Consented recipients come from the `ConsentToken` keys; no minter exists yet (packages/privacy), so device tests cover only the empty list.
- Closed (W5-S1b): a step ≥ 2 lease is served once across isolates (SG-RELAY-040, SPEC-006 SG-LIMIT-028), at the cost of one InstallDO call before the first byte of a later step (SPEC-006 §3.1, §6).
- Closed (O, ws/o-wire-relay): the composition root wires the install pass and `newTurnId` (SG-RELAY-045..047), so a 401 is refreshed or re-registered and retried once inside the fetch wrapper (SPEC-006 SG-LIMIT-036); the provider reports `provider/Auth` only when that one retry is also refused.
- Closed (review of #27): the Pane opens the bundled crisis card on a relay `safety` frame with `showCrisisCard` (F19), a soft landing never parks a safety letter in a quota hold (SG-NET-043), and one identity exchange is bounded at 15 s so it cannot keep a turn sending.
- UNVERIFIED (O): the wired link has run in Node against `wrangler dev` (fixture mode and local Ollama), not yet on a phone; `expo/fetch` streaming on the emulator was proven separately by spike S1.
- Open (O): after the one restart is spent, a turn whose restarted step 1 also loses its `meta` ends with `DuplicateTurn` (CHAT-08, "Send again" starts a new turn). SG-NET-032's replay removes this case.
