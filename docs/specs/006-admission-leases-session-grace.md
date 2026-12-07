---
id: SPEC-006
title: Install identity, attestation, per-install limits, leases and session grace
status: draft
owner: W5
reviewers: [O, human]   # human: rate-limit numbers (founder decision 06 §12 item 4)
safety_critical: false
systems: [relay, InstallDO, app]
areas: [LIMIT]
adrs: [ADR-0011]
flags: []
contracts: [RelayTurnRequest (lease, prevReceipt, sessionId, sessionStartedAt), SseFrame meta.lease, SseFrame quota.receipt]
supersedes: null
date: 2026-12-07
---

# SPEC-006: Install identity, attestation, per-install limits, leases and session grace

<!-- LITE SPEC (SPEC-PROCESS §14, M0): requirements, properties, error table and budget rows only.
     06 §5.2–§5.3 is normative. M0 has the stub: admission always admits on the probation path,
     returns a lease and writes one row. Numbers (CAP, RATE, GRACE_TURNS, INK_*, SAFETY_*) are config
     and need the founder's sign-off. -->

## 1. Problem

Slowglass has no accounts, but the relay still spends real money per turn on a Free Workers plan. It must stop farms and floods without ever hurting a real person mid-conversation (C2) or refusing someone in crisis (C3), and without a second database round trip per model step.

## 2. Goals and non-goals

- Goal: attested anonymous install identity, with a probation tier that is never a block.
- Goal: one cost-denominated bucket per install, checked only at session admission; leases for tool steps; a bounded session grace.
- Goal: one Durable Object request and one row write per admitted turn on the happy path.
- Non-goal: the global spend breaker and tier pools (SPEC-007). Non-goal: the crisis detectors themselves (SPEC-008).

## 3. Requirements (EARS)

- SG-LIMIT-001 (event) When a turn's first step arrives, the relay shall make exactly one `InstallDO.admit` call, which writes exactly one row.
- SG-LIMIT-002 (event) When a turn is admitted, the relay shall return an HMAC lease bound to the install, turn, session and remaining steps, expiring after 120 s.
- SG-LIMIT-003 (event) When a later step of the same turn carries a valid lease, the relay shall serve it without consulting the bucket, the breaker or a Durable Object.
- SG-LIMIT-004 (ubiquitous) The relay shall check the abuse bucket and the ink meter only when a session starts.
- SG-LIMIT-005 (state) While an admitted session is within its grace (`GRACE_TURNS`, default 8), the relay shall not refuse a turn for quota reasons.
- SG-LIMIT-006 (event) When the ink meter crosses zero inside a session, the relay shall add the `session_wind_down` operator note to the next turn.
- SG-LIMIT-007 (unwanted) If a new session starts with an empty bucket or ink meter, then the relay shall answer with the soft-landing card, a retry time and the plain 988 / 741741 line instead of an error.
- SG-LIMIT-008 (event) When `admit` runs, the InstallDO shall apply the request's `prevReceipt` before any balance check.
- SG-LIMIT-009 (unwanted) If a receipt is forged, older than 24 h or already applied, then the InstallDO shall ignore it.
- SG-LIMIT-010 (ubiquitous) The relay shall carry only refunds (`actual ≤ est`) in receipts and settle any overrun itself in `ctx.waitUntil()`.
- SG-LIMIT-011 (unwanted) If an install cannot attest, then the relay shall register it on the probation tier with the same model family instead of refusing it.
- SG-LIMIT-012 (event) When a new install registers, the relay shall grant it 15 Sonnet turns for `chat.sitting` within its first 24 h.
- SG-LIMIT-013 (unwanted) If the same `(turnId, step)` is admitted twice, then the InstallDO shall reject the duplicate inside the same `admit` call.
- SG-LIMIT-014 (unwanted) If a turn carries relay-side crisis evidence, then the relay shall debit the separate safety bucket and never refuse the turn.
- SG-LIMIT-015 (unwanted) If a device labels a turn as crisis without relay evidence, then the relay shall meter it as `chat.everyday`.

## 4. Correctness properties (06 §5.3; P3 is reserved)

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-006/P1 | invariant | No limiter is consulted after a stream starts (structural) | SG-LIMIT-004 | W5 |
| SPEC-006/P2 | model-based | Over admit, receipt, replayed receipt, withheld debit, lease replay and time advance: a refund is never applied twice and a debit is never skipped | SG-LIMIT-009, SG-LIMIT-010 | W5 (`fc.commands`) |
| SPEC-006/P4 | invariant | ∀ client route and sensitivity: exempt spend per install per day ≤ `SAFETY_CAP + SAFETY_MAX_TURNS × haikuTurnMax`, and an exempt turn never changes the normal balance | SG-LIMIT-014, SG-LIMIT-015 | W5 |
| SPEC-006/P5 | invariant | No request with a valid lease is refused for quota or breaker reasons | SG-LIMIT-003 | W5 |
| SPEC-006/P6 | invariant | `prevReceipt` is applied before the `tokens ≤ 0` check | SG-LIMIT-008 | W5 |
| SPEC-006/P7 | model-based | No `quota` refusal for turn k > 1 of an admitted session within the grace | SG-LIMIT-005 | W5 |
| SPEC-006/P8 | invariant | `rowsWritten == 1` per admitted turn (Workers runtime) | SG-LIMIT-001 | `relay/src/routes/turn.test.ts` |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| Bucket or ink empty at session start | domain / AllowanceDeferred (not an error frame) | after `retryAfterMs` | ink soft-landing card + 988 line | `limit.soft_landing` (to add) |
| Attestation fails | network / AttestationFailed → probation | none needed | none | `error{network,AttestationFailed}` |
| Session token expired | network / TokenExpired | refresh, then retry once | none | `error{network,TokenExpired}` |
| Duplicate step | validation / SchemaMismatch (M0); SPEC-025 replays as StreamDropped | none | none | `error{validation,…}` |
| Forged or expired lease | validation / SchemaMismatch | re-admit through normal admission (grace applies) | none | `error{validation,…}` |
| InstallDO unavailable | network / HttpStatus 5xx | one jittered retry before first byte | letter-later + 988 line | `provider.retry` |

## 6. Complexity budget (relay)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Admission (HMAC verify + `admit`) | first step of a turn | 1 row per install | O(1) | O(1) per install (ring K = 8, seq window 64) | ≤ 1 ms CPU + 1 DO round trip | BENCH-LIMIT-ADMIT | ADR trigger |
| Lease verify | steps 2..n | 1 token | O(1) | O(1) | ≤ 0.1 ms CPU, 0 DO calls | BENCH-RELAY-HMAC | — |
| Settlement (overrun or no receipt) | rare | 1 row | O(1) | O(1) | in `waitUntil`, ≤ 30 s | — | — |
| Attestation verify (App Attest) | once per install | 1 chain | O(chain) | O(chain) | may exceed 10 ms cold (spike 4) | spike 4 | verify inside a DO, or Workers Paid |

## 7. Open questions and UNVERIFIED items

- Founder: `INK_RATE` / `INK_CAP`, `GRACE_TURNS` (8), safety bucket ($1/day, 200 turns), `HOUSEHOLD_MAX` (3), probation pool share (5%) and the Sitting allowance (15 turns).
- M0 identifies a probation install as `probation:${sessionId}`; W5 replaces it with the install identity.
- Whether the Workers Rate Limiting binding is enforced on Free (W5 week-1 spike). Spike 4 (App Attest verify CPU on a cold isolate) needs an iPhone and an Apple account: DEFERRED.
