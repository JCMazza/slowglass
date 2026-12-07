---
id: SPEC-003
title: ModelProvider port, capability descriptors and normalized events
status: draft
owner: O + W3
reviewers: [O]
safety_critical: false
systems: [core, relay, adapter, route table, adapter generator, conformance kit, CI pipeline]
areas: [MODEL]
adrs: [ADR-0010, ADR-0014]
flags: []
contracts: [packages/core/src/ports/model.ts, packages/contracts/src/model/capabilities.ts, packages/contracts/src/routes/routes.ts, tooling/adapter.schema.json]
supersedes: null
date: 2026-12-07
---

# SPEC-003: ModelProvider port, capability descriptors and normalized events

<!-- LITE SPEC (SPEC-PROCESS §14, M0): requirements, properties, error table and budget rows only.
     The port and four relay adapters (anthropic, openai-compat stub, ollama, fixture) exist in M0. -->

## 1. Problem

Hollis must be able to run on Claude, a local Ollama model in dev, and later other APIs, on-device models, fine-tunes and VLMs, without feature code changing (constitution C4, PLAN A4). Each provider has its own wire format, roles, tool-choice options, error codes and limits. Without one port and one normalized event stream, every feature would carry vendor branches and a swap would be a rewrite.

## 2. Goals and non-goals

- Goal: one `ModelProvider` port; one adapter folder per provider; capabilities as data.
- Goal: adding a model is cheap (folder + `adapter.json` + config + green conformance kit); switching Hollis to it is eval-gated (ADR-0010).
- Non-goal: router, retry and breaker behaviour (SPEC-004) and the SSE wire protocol (SPEC-005).
- Non-goal: prompt profiles and packing (SPEC-012).

## 3. Requirements (EARS)

- SG-MODEL-001 (ubiquitous) The core shall define one `ModelProvider` port whose `stream(request, signal)` yields the same normalized event union for every provider.
- SG-MODEL-002 (ubiquitous) The core shall accept only `user` and `assistant` as message roles in a `ModelRequest`.
- SG-MODEL-003 (ubiquitous) The core shall describe every model with a `Capabilities` descriptor (context, output, tools, vision, caching and price) from which budgets and routing are derived.
- SG-MODEL-004 (unwanted) If a request forces a tool choice that the provider cannot express, then the adapter shall map it to a deterministic supported choice instead of failing the request.
- SG-MODEL-005 (ubiquitous) The adapter shall end every stream with exactly one terminal event and emit nothing after it.
- SG-MODEL-006 (unwanted) If the upstream fails after the first token, then the adapter shall emit a `StreamDropped` provider error with `afterFirstToken` set.
- SG-MODEL-007 (ubiquitous) The adapter shall map provider failures to taxonomy codes from typed fields, never by matching message strings.
- SG-MODEL-008 (ubiquitous) The relay shall create every provider SDK client with the SDK's own retries disabled.
- SG-MODEL-009 (ubiquitous) The adapter generator shall derive the adapter manifest and the SDK import rules from the `adapter.json` files.
- SG-MODEL-010 (ubiquitous) The CI pipeline shall allow each vendor SDK import only inside the adapter folders whose `adapter.json` declares it.
- SG-MODEL-011 (ubiquitous) The route table shall give every chain entry a `locality` of `device` or `relay`.
- SG-MODEL-012 (ubiquitous) The route table shall give every `chat.*` route a non-empty chain in every mode.
- SG-MODEL-013 (unwanted) If a dev-only route or model is requested while the relay runs in production mode, then the relay shall reject the request.
- SG-MODEL-014 (ubiquitous) The conformance kit shall exercise every adapter against recorded streams without network access.
- SG-MODEL-015 (state) While any chain entry names a model and prompt-profile pair with no eval-lock record, the CI pipeline shall fail.
- SG-MODEL-016 (event) When the upstream stops with `max_tokens`, the Anthropic adapter shall finish with reason `length` and keep the text already streamed.
- SG-MODEL-017 (ubiquitous) The Anthropic adapter shall report usage from the cumulative `message_delta` counts, including cache-read and cache-write tokens, and keep the `message_start` value for any count that is null.
- SG-MODEL-018 (unwanted) If the upstream sends an error event inside a 200 stream, then the Anthropic adapter shall map it by its error type (`overloaded_error`, `rate_limit_error`, `billing_error`, `api_error`) and not by status.
- SG-MODEL-019 (unwanted) If the upstream connection drops or the body ends without `message_stop`, then the Anthropic adapter shall end with `Unavailable` before the first token and `StreamDropped` after it.
- SG-MODEL-020 (unwanted) If the call deadline passes before the upstream answers, then the Anthropic adapter shall end with `Timeout`.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-003/P1 | invariant | ∀ adapter, ∀ recorded stream: exactly one terminal event, and it is last | SG-MODEL-005 | `packages/core/src/testing/conformance.test.ts` (kit), each adapter's `passes the conformance kit` |
| SPEC-003/P2 | invariant | ∀ role ∉ {user, assistant}: `RelayTurnRequest` parse fails | SG-MODEL-002 | `packages/contracts/src/relay/turn-request.test.ts` |
| SPEC-003/P3 | invariant | ∀ mode, ∀ `chat.*` route: chain non-empty (extends to `resolveChain` in SPEC-004/P4) | SG-MODEL-012 | `packages/contracts/src/routes/routes.test.ts` |

## 5. Errors

| Failure (any adapter) | kind / code | Retry / fallback | User-visible key | Logged as |
|---|---|---|---|---|
| 429 with retry-after | provider / RateLimited | policy table (SPEC-001) | `errors.provider.letterLater` | `provider.retry` / `provider.fallback` |
| 429 spend cap (`enforced_spend_limit_reached`) | provider / QuotaExhausted | no retry; breaker → L3 (SPEC-007) | letter-later + 988 line | `error{provider,QuotaExhausted}` |
| 529 / 503 before first token | provider / Overloaded | 1 jittered retry, then next entry | none if the fallback succeeds | `provider.retry` |
| Connection refused, 404 model missing (Ollama) | provider / Unavailable | next entry | none if the fallback succeeds | `provider.fallback` |
| Error after first token | provider / StreamDropped | continuation on next entry (SPEC-005) | `errors.provider.continuing` | `provider.fallback` |
| 400 / bad request | provider / InvalidRequest | never; alert | `errors.provider.letterLater` | `error{provider,InvalidRequest}` |
| 402 billing / `billing_error` (Anthropic) | provider / QuotaExhausted | no retry; next entry | letter-later + 988 line | `error{provider,QuotaExhausted}` |
| 413 request too large | provider / InvalidRequest | never | letter-later | `error{provider,InvalidRequest}` |
| Deadline passed (no answer) | provider / Timeout | next entry | none if the fallback succeeds | `provider.fallback` |
| 401 / 403 | provider / Auth | next entry; breaker | letter-later | `error{provider,Auth}` |
| Refusal stop reason | finish `refusal` (not an error) | escalation (SPEC-004) | Hollis's in-character decline | `chat.turn.end` |
| Abort | cancelled / user or unmount | never | none | none |

## 6. Complexity budget

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Stream decode + normalize (relay) | every upstream chunk | 2,000 tokens/turn | O(bytes) | O(1) carry, O(A) tool args | ~0.3–1 ms CPU / 400 tokens (UNVERIFIED) | BENCH-MODEL-NORMALIZE | byte pass-through fallback behind a flag (06 §0.1) |
| Tool-arg assembly | per tool call | args ≤ 32 KB | O(A), one JSON parse at block stop | O(A) | < 0.5 ms | BENCH-MODEL-TOOLARGS | cap args, `OutputInvalid` |
| `resolveChain` (SPEC-004) | per admitted turn | k ≤ 5 entries, c ≤ 10 caps | O(k·c) | O(k) | < 0.05 ms | n/a | n/a |

## 7. Open questions and UNVERIFIED items

- Claude capability values in `relay/config/models.ts` are placeholders, and the Claude entries stay `enabled: false` until the founder says "ready" (ADR-0014). `scripts/sync-anthropic-caps.ts` (W3-S1) generates them from the Models API.
- `mapToolChoice` and `isInvalidModelRequest` are duplicated between `core/testing` and relay `adapters/llm/_shared`; move them into `@slowglass/core` (contracts batch).
- The Anthropic goldens are hand-written in the documented SSE format; W3 re-records them once the API is enabled.
- A ModelEvent mirror in contracts (for device adapters) is not in v0.
