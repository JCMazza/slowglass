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
     06 §5.2–§5.3 is normative. W5-S1a (06 §11.4 step 3) ships the stub: install-token verification,
     an `admit` that always admits and returns a lease, one row per install keyed by the verified install
     id. W5-S1b adds challenge/register/refresh, real buckets, receipts with seq, settlement and session
     grace. Numbers (CAP, RATE, GRACE_TURNS, INK_*, SAFETY_*) are config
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
- SG-LIMIT-016 (event) When any step of `/v1/turn` arrives, the relay shall verify the install token's HMAC, audience and expiry before the lease check, admission or any model call.
- SG-LIMIT-017 (unwanted) If the install token is missing, malformed, forged or minted for another audience, then the relay shall answer `network/AttestationFailed` and open no stream.
- SG-LIMIT-018 (unwanted) If the install token has expired, then the relay shall answer `network/TokenExpired` and open no stream.
- SG-LIMIT-019 (ubiquitous) The relay shall key the InstallDO by the install id from the verified token, never by a value the client chooses.
- SG-LIMIT-020 (unwanted) If the relay's ENVIRONMENT is not `dev` and its HMAC key is the public dev key, then the relay shall reject every install token.
- SG-LIMIT-021 (unwanted) If a lease for a later step was minted for a different install, then the relay shall reject it.
- SG-LIMIT-022 (unwanted) If the InstallDO is unavailable for a turn with relay crisis evidence, then the relay shall still admit the turn with a lease.
- SG-LIMIT-023 (state) While an install's `crisisUntil` is in the future, the relay shall report its admitted turns as crisis-evidenced, including their later steps (the signed lease carries the evidence, since steps 2..n make no DO call).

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
| SPEC-006/P9 | invariant | ∀ two installs a ≠ b and any shared `clientTurnId`: admitting on a never changes b's row, seq or ring | SG-LIMIT-019 | `relay/src/admission/admit.test.ts` |
| SPEC-006/P10 | invariant | ∀ token failure (missing, malformed, forged, wrong audience, expired, dev key outside dev): the gate returns an error before any DO call | SG-LIMIT-016, SG-LIMIT-017, SG-LIMIT-018, SG-LIMIT-020 | `relay/src/admission/admit.test.ts` |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| Bucket or ink empty at session start | domain / AllowanceDeferred (not an error frame) | after `retryAfterMs` | ink soft-landing card + 988 line | `limit.soft_landing` (to add) |
| Attestation fails | network / AttestationFailed → probation | none needed | none | `error{network,AttestationFailed}` |
| Install token missing, malformed, forged or wrong audience | network / AttestationFailed (HTTP 503 until the proposed 401 mapping lands) | re-register (W5-S1b), then retry once | none (ATT-01, silent) | `error{network,AttestationFailed}` |
| Session token expired | network / TokenExpired | refresh, then retry once | none | `error{network,TokenExpired}` |
| Duplicate step | validation / SchemaMismatch (M0); SPEC-025 replays as StreamDropped | none | none | `error{validation,…}` |
| Forged or expired lease | validation / SchemaMismatch | re-admit through normal admission (grace applies) | none | `error{validation,…}` |
| InstallDO unavailable | network / HttpStatus 503 (crisis turns: admitted anyway, degraded lease with seq 0) | one jittered retry before first byte (W5-S1b) | letter-later + 988 line | `error{network,HttpStatus}` |

## 6. Complexity budget (relay)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Install-token verify (bearer parse, HMAC, zod, aud, exp) | every step | token ≤ 1 KB | O(token) | O(token) | ≤ 0.1 ms CPU, 0 DO calls | BENCH-RELAY-HMAC | — |
| Admission (token verify + `admit`) | first step of a turn | 1 row per install | O(K) with K = 8 ring slots | O(1) per install: one SQLite row (seq, ring as a comma-joined string of K keys, crisis_until) | ≤ 1 ms CPU + 1 DO round trip | BENCH-LIMIT-ADMIT | ADR trigger |
| Lease verify | steps 2..n | 1 token | O(1) | O(1) | ≤ 0.1 ms CPU, 0 DO calls | BENCH-RELAY-HMAC | — |
| Settlement (overrun or no receipt) | rare | 1 row | O(1) | O(1) | in `waitUntil`, ≤ 30 s | — | — |
| Attestation verify (App Attest) | once per install | 1 chain | O(chain) | O(chain) | may exceed 10 ms cold (spike 4) | spike 4 | verify inside a DO, or Workers Paid |

## 7. Open questions and UNVERIFIED items

- Founder: `INK_RATE` / `INK_CAP`, `GRACE_TURNS` (8), safety bucket ($1/day, 200 turns), `HOUSEHOLD_MAX` (3), probation pool share (5%) and the Sitting allowance (15 turns).
- Resolved (W5-S1a): the InstallDO is keyed by the verified install id (SG-LIMIT-019), no longer by `probation:${sessionId}`. Wiring into `relay/src/routes/turn.ts` (W3) and `relay/src/index.ts` (O) is a proposed diff in the W5-S1a PR.
- Install token (W5-S1a): `Authorization: Bearer <token>`, payload `{v, aud, iid, tier, iat, exp}`, 24 h, `aud = slowglass-relay:<ENVIRONMENT>`. Until O adds an `install` token domain to `relay/src/core/tokens.ts`, the token is signed under a key derived from the relay key, so it can never verify as a lease or receipt.
- Open (O/founder): should a relay-evidenced crisis turn with an *expired* but genuine token be admitted without a refresh round trip? W5-S1a says no (the device refreshes silently, and the bundled crisis card never needs the relay).
- A replayed crisis turn is still deduped (SG-RELAY-016: the model never runs twice for one turn); SPEC-025 SG-NET-032 turns the duplicate into a StreamDropped replay so the device continues.
- Whether the Workers Rate Limiting binding is enforced on Free (W5 week-1 spike). Spike 4 (App Attest verify CPU on a cold isolate) needs an iPhone and an Apple account: DEFERRED.
