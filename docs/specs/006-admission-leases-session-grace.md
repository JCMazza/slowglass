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
- SG-LIMIT-014 (unwanted) If a turn carries relay-side crisis evidence and its install token has a valid HMAC and audience, then the relay shall debit the separate safety bucket and never refuse the turn for quota, for the token's expiry or for the InstallDO's state.
- SG-LIMIT-015 (unwanted) If a device labels a turn as crisis without relay evidence, then the relay shall meter it as `chat.everyday`.
- SG-LIMIT-016 (event) When any step of `/v1/turn` arrives, the relay shall verify the install token's HMAC, audience and expiry before the lease check, admission or any model call.
- SG-LIMIT-017 (unwanted) If the install token is missing, malformed, forged or minted for another audience, then the relay shall answer `network/AttestationFailed` (HTTP 401) and open no stream, with or without crisis evidence.
- SG-LIMIT-018 (unwanted) If the install token has expired and the step carries no relay crisis evidence, then the relay shall answer `network/TokenExpired` (HTTP 401) and open no stream.
- SG-LIMIT-019 (ubiquitous) The relay shall key the InstallDO by the install id from the verified token, never by a value the client chooses.
- SG-LIMIT-020 (unwanted) If the relay's ENVIRONMENT is not `dev` and its HMAC key is missing or is the public dev key, then the relay shall refuse to serve and reject every install token.
- SG-LIMIT-021 (unwanted) If a lease for a later step was minted for a different install, then the relay shall reject it.
- SG-LIMIT-022 (unwanted) If the InstallDO is unavailable for a turn with relay crisis evidence, then the relay shall still admit the turn with a lease.
- SG-LIMIT-023 (state) While an install's `crisisUntil` is in the future, the relay shall report its admitted turns as crisis-evidenced, including their later steps (the signed lease carries the evidence, since steps 2..n make no DO call).
- SG-LIMIT-024 (unwanted) If the install token has expired but its HMAC and audience are valid, and the step carries relay crisis evidence, then the relay shall admit the step with a degraded lease.
- SG-LIMIT-025 (unwanted) If a later step arrives on a lease whose `(install, turn, step)` the same relay isolate has already served, then the relay shall refuse it as a duplicate, run no model and mint no further lease.
- SG-LIMIT-026 (unwanted) If the install token is missing, malformed, forged or minted for another audience, then the relay shall answer before it reads the request body.
- SG-LIMIT-027 (unwanted) If a lease is bound to another turn, session or install, or authorizes another step, then the relay shall reject it as a binding or step failure whether or not it has expired.

Crisis and the token (O decision, 2026-12-07; SG-LIMIT-014, 016, 017, 018 and 024 read together). The relay always verifies the token first (SG-LIMIT-016). What a crisis turn is excused from is the token's *age*, never its *authenticity*:

| Token | No relay crisis evidence | Relay crisis evidence |
|---|---|---|
| Valid | admitted | admitted (safety bucket) |
| Genuine (HMAC and audience valid) but expired | `TokenExpired`, 401, no DO call | admitted, `degraded: true` (SG-LIMIT-024) |
| Missing, malformed, forged, wrong audience, dev key outside dev | `AttestationFailed`, 401, no DO call | `AttestationFailed`, 401, no DO call |

"Relay crisis evidence" for this rule is what the relay can know without a Durable Object call: L0 on the current message (any step), or the crisis flag signed into the step's lease (steps 2..n; it is set at admission from L0 or the install's live `crisisUntil`, SG-LIMIT-023). On step 1 the stored `crisisUntil` alone does not excuse an expired token, because reading it would cost a DO call on a token failure (SPEC-006/P10); that device refreshes silently and loses nothing. An expired-token crisis step 1 is admitted on the install's own DO (the id is HMAC-proven), so replays are still deduped and W5-S1b's safety bucket can meter it. The refused cases are safe because the crisis card is bundled on the device and never depends on the relay (SG-SAFE-002, SG-NET-040).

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
| SPEC-006/P10 | invariant | ∀ token failure (missing, malformed, forged, wrong audience, dev key outside dev, or expired without relay crisis evidence): the gate returns an error before any DO call; crisis evidence never turns a missing, malformed or forged token into an admit | SG-LIMIT-016, SG-LIMIT-017, SG-LIMIT-018, SG-LIMIT-020, SG-LIMIT-024 | `relay/src/admission/admit.test.ts` |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| Bucket or ink empty at session start | domain / AllowanceDeferred (not an error frame) | after `retryAfterMs` | ink soft-landing card + 988 line | `limit.soft_landing` (to add) |
| Attestation fails | network / AttestationFailed → probation | none needed | none | `error{network,AttestationFailed}` |
| Install token missing, malformed, forged or wrong audience | network / AttestationFailed (HTTP 401), also for crisis turns | re-register (W5-S1b), then retry once | none (ATT-01, silent); the bundled crisis card needs no relay | `error{network,AttestationFailed}` |
| Session token expired, no relay crisis evidence | network / TokenExpired (HTTP 401) | refresh, then retry once | none | `error{network,TokenExpired}` |
| Session token expired, relay crisis evidence | none: admitted with a degraded lease (SG-LIMIT-024) | the device still refreshes in the background | none | none |
| Duplicate step 1 | the gate returns validation / SchemaMismatch `clientTurnId`; `/v1/turn` answers provider / DuplicateTurn, HTTP 409 (SPEC-005 SG-RELAY-031); SPEC-025 later replays as StreamDropped | the device restarts once under a fresh turn id | none | none |
| Forged, misbound or wrong-step lease, expired or not (SG-LIMIT-027) | validation / SchemaMismatch (HTTP 400) | none | CHAT-05 | `error{validation,…}` |
| Replayed later step: its lease was already served in this isolate (SG-LIMIT-025) | the gate returns validation / SchemaMismatch `clientTurnId`; `/v1/turn` answers provider / DuplicateTurn, HTTP 409 (SPEC-005 SG-RELAY-040) | the device restarts once at step 1 through normal admission | none | none |
| Expired or spent lease | the gate returns validation / SchemaMismatch `lease.exp`; `/v1/turn` answers provider / LeaseExpired, HTTP 409 (SPEC-005 SG-RELAY-032) | the device restarts once at step 1 through normal admission (grace applies) | none | none |
| InstallDO unavailable | network / HttpStatus 503 (crisis turns: admitted anyway, degraded lease with seq 0) | one jittered retry before first byte (W5-S1b) | letter-later + 988 line | `error{network,HttpStatus}` |

## 6. Complexity budget (relay)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Install-token verify (bearer parse, HMAC, zod, aud, exp) | every step | token ≤ 1 KB | O(token) | O(token) | ≤ 0.1 ms CPU, 0 DO calls | BENCH-RELAY-HMAC | — |
| Admission (token verify + `admit`) | first step of a turn | 1 row per install | O(K) with K = 8 ring slots | O(1) per install: one SQLite row (seq, ring as a comma-joined string of K keys, crisis_until) | ≤ 1 ms CPU + 1 DO round trip | BENCH-LIMIT-ADMIT | ADR trigger |
| Lease verify | steps 2..n | 1 token | O(1) | O(1) | ≤ 0.1 ms CPU, 0 DO calls | BENCH-RELAY-HMAC | — |
| Spent-lease check (`Set` in insertion order as a bounded FIFO, one per isolate) | steps 2..n | ≤ 4,096 keys of ≤ 150 chars | O(1) | O(4,096) keys, ≤ ~1.3 MB | ≤ 0.01 ms CPU, 0 DO calls | — | — |
| Settlement (overrun or no receipt) | rare | 1 row | O(1) | O(1) | in `waitUntil`, ≤ 30 s | — | — |
| Attestation verify (App Attest) | once per install | 1 chain | O(chain) | O(chain) | may exceed 10 ms cold (spike 4) | spike 4 | verify inside a DO, or Workers Paid |

## 7. Open questions and UNVERIFIED items

- Founder: `INK_RATE` / `INK_CAP`, `GRACE_TURNS` (8), safety bucket ($1/day, 200 turns), `HOUSEHOLD_MAX` (3), probation pool share (5%) and the Sitting allowance (15 turns).
- Resolved (W5-S1a + integration): the InstallDO is keyed by the verified install id (SG-LIMIT-019), no longer by `probation:${sessionId}`, and `/v1/turn` is wired through `admitStep` (`relay/src/routes/turn.ts`); the dev token route is `POST /v1/dev/install-token` (SPEC-005 SG-RELAY-038/039).
- Install token: `Authorization: Bearer <token>` (header named in `packages/contracts/src/relay/routes.ts`), payload `{v, aud, iid, tier, iat, exp}`, 24 h, `aud = slowglass-relay:<ENVIRONMENT>`, signed under the `install` token domain of `relay/src/core/tokens.ts`, so it can never verify as a lease, receipt or continuation signature, nor the reverse.
- Resolved (O, 2026-12-07): a relay-evidenced crisis turn with an *expired* but genuine token is admitted with a degraded lease (SG-LIMIT-024); a missing, malformed or forged token is still refused.
- Open (O/W5): there is no upper bound on how long ago a token may have expired for SG-LIMIT-024. An old install can therefore get crisis-route turns without refreshing, each one a turn that contains an L0 phrase. W5-S1b's safety bucket (SG-LIMIT-014, SPEC-006/P4) is what bounds that spend; until it lands the turns are unmetered, as every turn is in this stub. HMAC key rotation invalidates all older tokens.
- Partly closed (PR #18 review, security-2): a step ≥ 2 lease is served once per isolate (SG-LIMIT-025), so replaying one lease no longer buys a model call and a fresh lease per request. Open (O/W5-S1b): the set is per isolate and holds 4,096 entries, so a replay that lands on another isolate or colo inside the lease's 120 s is still served; and one admit still reserves up to `MAX_STEPS` model calls that nothing meters. Closing both needs durable state: charge each step at settlement, or have the InstallDO check a lease nonce when the receipt is applied. SG-LIMIT-003 forbids a DO call on the step itself, and SPEC-025 SG-NET-032's `attempt > 1` does not close it, because a hostile client sends `attempt = 1`.
- Open (W5): `relay/src/routes/turn.ts` maps the gate's duplicate and expired-lease validation errors to the typed restart signals; returning the typed codes from `admitStep` / `checkLease` directly would remove that mapping.
- A replayed crisis turn is still deduped (SG-RELAY-016: the model never runs twice for one turn); SPEC-025 SG-NET-032 turns the duplicate into a StreamDropped replay so the device continues.
- Whether the Workers Rate Limiting binding is enforced on Free (W5 week-1 spike). Spike 4 (App Attest verify CPU on a cold isolate) needs an iPhone and an Apple account: DEFERRED.
