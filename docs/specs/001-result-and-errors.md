---
id: SPEC-001
title: Result type, error taxonomy and policy tables
status: draft
owner: O
reviewers: [O]
safety_critical: false
systems: [core, relay, lint config]
areas: [CORE]
adrs: [ADR-0007]
flags: []
contracts: [packages/core/src/result.ts, packages/core/src/errors/taxonomy.ts, packages/core/src/errors/policy.ts, packages/core/src/errors/catalogue.ts]
supersedes: null
date: 2026-12-07
---

# SPEC-001: Result type, error taxonomy and policy tables

<!-- LITE SPEC (SPEC-PROCESS §14, M0): requirements, properties, error table and budget rows only.
     Design, placement, privacy and tasks sections are completed before the spec is marked verified.
     Already implemented in M0 (packages/core v0); this spec records what the code must keep doing.
     Amended in M0 stage 5: the copy keys are replaced by SPEC-025's CatalogueId catalogue (ERR area). -->

## 1. Problem

Failures in Slowglass are ordinary (offline, locked phone, overloaded model, missing consent) and must be visible in types, handled in one place, and shown to users in kind words. Exceptions hide them, and a stray throw in a stream can cut Hollis off mid-reply (C2). Every stream needs one shared vocabulary for failure before feature code starts (constitution C5, STANDARDS §4).

## 2. Goals and non-goals

- Goal: one `Result<T, E>` and one closed `AppError` union used across every module boundary.
- Goal: retry, fallback, breaker and user copy decided once, by exhaustive switches over the codes.
- Non-goal: the user-facing words themselves (SPEC-025 error catalogue).
- Non-goal: the relay's per-turn retry state machine (SPEC-004/005); this spec gives it the policy table.

## 3. Requirements (EARS)

- SG-CORE-001 (ubiquitous) The core shall provide `Result` helpers (`ok`, `err`, `map`, `mapErr`, `andThen`, `all`, `fromPromise`, `fromThrowable`) that never throw.
- SG-CORE-002 (ubiquitous) The core shall type every expected failure as an `AppError` whose `kind` is one of validation, storage, network, provider, platform, consent, safety, domain or cancelled, and whose `code` comes from that kind's closed list.
- SG-CORE-003 (ubiquitous) The core shall keep every `AppError` a plain value whose `kind` and `code` survive a JSON round trip.
- SG-CORE-004 (unwanted) If a provider error arrives after the first token, then the core shall report it as not retryable on the same model.
- SG-CORE-005 (ubiquitous) The core shall take retry, fallback and breaker behaviour for each provider code from the single `PROVIDER_POLICY` table, which covers exactly the provider codes.
- SG-CORE-006 (event) When an operation is cancelled, the core shall report the failure as not retryable, not fallbackable, not a breaker failure and with no user copy.
- SG-CORE-007 (ubiquitous) The core shall map every `AppError` to one entry of the SPEC-025 error-copy catalogue or to silence, and never to a raw message or code.
- SG-CORE-008 (event) When a transient provider error arrives after the first token, the core shall show no copy while a fallback remains and the CHAT-02 or CHAT-03 entry once the chain is spent, never copy that restarts the reply.
- SG-CORE-009 (unwanted) If an invariant is broken or a switch meets an impossible value, then the core shall throw a `Defect` instead of returning a value.
- SG-CORE-010 (ubiquitous) The core shall treat a network error as retryable only for Offline, Timeout, HTTP 429 and HTTP 5xx.
- SG-CORE-011 (ubiquitous) The relay shall map any exception that reaches its top-level handler to `{kind, code}` without exposing the exception message.
- SG-CORE-012 (ubiquitous) The lint config shall reject `try/catch`, `JSON.parse` and `enum` outside boundary files.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-001/P1 | invariant | `map` and `andThen` obey the functor and monad laws for all results | SG-CORE-001 | `packages/core/src/result.test.ts` |
| SPEC-001/P2 | invariant | ∀ provider error e: `e.afterFirstToken ⇒ ¬isRetryable(e)` | SG-CORE-004 | `packages/core/src/errors/errors.test.ts` |
| SPEC-001/P3 | invariant | ∀ AppError e, ∀ ctx: `userMessageKey(e, ctx) ∈ CatalogueId ∪ {'SILENT'}` | SG-CORE-007 | `packages/core/src/errors/errors.test.ts` |
| SPEC-001/P4 | round-trip | ∀ AppError e: `JSON.parse(JSON.stringify(e))` keeps `kind` and `code` | SG-CORE-003 | `packages/core/src/errors/errors.test.ts` |

## 5. Errors

This spec *is* the taxonomy, so the table lists the policy per family rather than per feature.

| Family | Codes (summary) | Retry | Fallback / breaker | User-visible key |
|---|---|---|---|---|
| provider, before first token | RateLimited, Overloaded, Unavailable, Timeout, OutputInvalid | once, same model, jittered | next chain entry; breaker except OutputInvalid | `errors.provider.letterLater` |
| provider, after first token | any | never | continue on next entry (C2) | `errors.provider.continuing` |
| provider, our bug | InvalidRequest, AdapterBug | never | none (AdapterBug trips the breaker) | `errors.provider.letterLater` |
| network | Offline, Timeout, HttpStatus 429/5xx | yes | outbox | `errors.network.offline` / `.flaky` |
| storage | Busy | yes | — | `errors.storage.<code>` |
| storage | CipherUnavailable, WrongKeyOrCorrupt, MigrationFailed, … | never | fatal screen (SPEC-009) | `errors.storage.<code>` |
| consent | ConsentMissing, ConsentRevoked, DisclosureChanged, AgeNotConfirmed | never | ask again | `errors.consent.needed` |
| cancelled | user, unmount, superseded, timeout, background | never | never | `errors.none` |
| bug | `Defect` (thrown) | — | crash reporting (opt-in) | route error boundary |

## 6. Complexity budget

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| `isRetryable`, `isFallbackable`, `tripsBreaker`, `userMessageKey` | every failure | 1 error | O(1) switch | O(1) | < 1 µs | n/a (constant) | n/a |
| `all(results)` | batch ops | n ≤ 1,000 | O(n) | O(n) | < 0.1 ms | n/a | n/a |

## 7. Open questions and UNVERIFIED items

- SPEC-025 proposes `CatalogueId`, `ERROR_COPY` and `resolveCatalogueId` to replace `ErrorCopyKey`; O folds this into the next contracts batch.
- Stage 3 found no generic storage code, so unknown SQLite errors map to `Constraint`. Proposal: add `storage/Unknown` (W2).
