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
contracts: [RelayTurnRequest (lease, prevReceipt, sessionId, sessionStartedAt), SseFrame meta.lease, SseFrame quota.receipt, ChallengeResponse, RegisterRequest, RegisterResponse, RefreshResponse]
supersedes: null
date: 2026-12-07
---

# SPEC-006: Install identity, attestation, per-install limits, leases and session grace

<!-- LITE SPEC (SPEC-PROCESS §14, M0): requirements, properties, error table and budget rows only.
     06 §5.2–§5.3 is normative except where this spec says it departs (durable step claims, relay-side
     settlement). W5-S1a shipped install-token verification and the admit stub. W5-S1b (closed-test build
     #1: probation tier for everyone, no attestation yet) adds challenge/register/refresh, real per-install
     pools, durable single-use step leases, receipts with a monotonic seq, settlement after every step,
     session grace and the soft landing, and the device's install-token source. W5-S2 adds attestation,
     the ink meter, tier pools and the spend breaker. Every number lives in `relay/config/limits.ts`, is
     marked PROPOSED there, and needs the founder's sign-off. -->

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
- SG-LIMIT-003 (event) When a later step of the same turn carries a valid lease, the relay shall serve it without reading the pools, the grace or the breaker.
- SG-LIMIT-004 (ubiquitous) The relay shall read an install's limits only in `InstallDO.admit`, on the first step of a turn.
- SG-LIMIT-005 (state) While a running session (same session id, under 30 minutes since its last turn) has taken at most `graceTurns` (8) turns since its pool reached zero, the relay shall not refuse its turns for quota, except at the probation abuse floor of one full pool of debt (less for a cold install, SG-LIMIT-040) and while 8 of its turns are in flight (SG-LIMIT-039).
- SG-LIMIT-006 (event) When a turn is admitted in a running session whose pool is at or below zero, the relay shall add the `session_wind_down` operator note to the model request of every step of that turn, carrying the flag to steps 2..n in the signed lease.
- SG-LIMIT-007 (unwanted) If a new session starts on a pool at or below zero, or a running session has used up its grace, then the relay shall answer HTTP 200 with the single frame `error{kind: domain, code: AllowanceDeferred, afterFirstToken: false, retryAfterMs}`, call no model and write no row.
- SG-LIMIT-008 (ubiquitous) The InstallDO shall not change a balance from a receipt a device sends back (retired as written by W5-S1b; `prevReceipt` stays in the contract and is ignored).
- SG-LIMIT-009 (unwanted) If a request carries a `prevReceipt`, whatever its signature or age, then the relay shall ignore it (retired as written by W5-S1b).
- SG-LIMIT-010 (event) When a step's stream and its L2 call have ended, the relay shall settle that step exactly once with one `InstallDO.settle` call in `ctx.waitUntil()`, taking the generation cost from the install's pool (the safety bucket for a crisis turn) and the L2 cost from the safety bucket.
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
- SG-LIMIT-023 (state) While an install's `crisisUntil` is in the future (72 h after relay L0 evidence or an L2 `crisis` label), the relay shall admit its turns as crisis-evidenced, including their later steps (the signed lease carries the evidence).
- SG-LIMIT-024 (unwanted) If the install token has expired but its HMAC and audience are valid, and the step carries relay crisis evidence, then the relay shall admit the step with a degraded lease.
- SG-LIMIT-025 (unwanted) If a later step arrives on a lease whose `(install, turn, step)` the same relay isolate has already served, then the relay shall refuse it as a duplicate without a Durable Object call, run no model and mint no further lease.
- SG-LIMIT-026 (unwanted) If the install token is missing, malformed, forged or minted for another audience, then the relay shall answer before it reads the request body.
- SG-LIMIT-027 (unwanted) If a lease is bound to another turn, session or install, or authorizes another step, then the relay shall reject it as a binding or step failure whether or not it has expired.
- SG-LIMIT-028 (unwanted) If a later step arrives on a lease whose `(install, turn, step)` has already been served on any isolate or colo, then the relay shall refuse it before any model call, by one `InstallDO.claim` call that records the step in the turn's ring slot.
- SG-LIMIT-029 (event) When `/v1/register` receives a challenge this relay signed within the last 5 minutes, the relay shall create a random 256-bit install id, its InstallDO row and a 24 h install token, accepting no other field and storing no personal data.
- SG-LIMIT-030 (state) While more than `warmPerWindow` (5) installs have registered from one network block (an IPv4 address, or an IPv6 /64, as a keyed hash) within `windowMs` (1 h), counting a window that began before UTC midnight, or `warmPerDay` (2,000) installs have started warm that UTC day, the relay shall register a new install at the cold-start balance instead of a full pool, never refusing it.
- SG-LIMIT-031 (event) When `/v1/refresh` receives a genuine install token that is valid, or expired by no more than `refreshWindowMs` (35 days), for an install the relay knows, the relay shall return a new 24 h token for the same install, with no request body.
- SG-LIMIT-032 (unwanted) If `/v1/refresh` receives a token expired for longer, or for an install whose row no longer exists, then the relay shall answer `network/AttestationFailed` (HTTP 401) and create no row.
- SG-LIMIT-033 (ubiquitous) The relay shall charge a served step the sum over its model calls (the links of a fallback chain) of each call's reported usage cost, or of an estimate from the input and that call's emitted text when the call ended without a usage report, never less than `minStepMicros` per step, and nothing when no model call produced text or was abandoned.
- SG-LIMIT-034 (event) When the app first needs the relay and holds no install token, the device shall fetch a challenge, register, and keep the token in the OS secure store, with no user interaction.
- SG-LIMIT-035 (state) While the held token is past four fifths of its stated lifetime, the device shall refresh it before the next relay request, and send the token it has when the relay cannot be reached.
- SG-LIMIT-036 (unwanted) If the relay answers a request 401 with `TokenExpired` or `AttestationFailed`, then the device shall refresh, or register again (at most once a minute), and retry that request once.
- SG-LIMIT-037 (ubiquitous) The device shall return identity failures only as typed values, never showing a sign-in, an account prompt or an identity error.
- SG-LIMIT-038 (ubiquitous) The InstallDO shall give every served step its own `seq`, strictly increasing per install, carried in that step's next lease, `quota` frame and signed receipt; a crisis step served without the InstallDO's record (SG-LIMIT-022) carries seq 0 instead, never the seq of another step.
- SG-LIMIT-039 (ubiquitous) The InstallDO shall apply the quota rules of `admit` to the settled pool less the holds of in-flight steps (served, unsettled, younger than `holdTtlMs`), shall never evict an in-flight turn from its ring to admit an ordinary turn, and shall answer the soft landing to an ordinary turn while all 8 ring slots are in flight.
- SG-LIMIT-040 (state) While an install that started at the cold-start balance has not yet refilled to its cap, the relay shall set its probation abuse floor at `coldStartMicros` of debt instead of one full pool.
- SG-LIMIT-041 (event) When a turn's first step names in `restartOf` a turn that is in the install's ring, belongs to the running session, has not been restarted and is not itself a restart, the relay shall admit it without applying the quota rules and without counting a grace turn, once per restarted turn.

### 3.1 How the pools work (W5-S1b)

One JSON row per install (`relay/src/admission/bucket/state.ts`), changed only by four pure transitions that the InstallDO runs: `register`, `admit`, `claim`, `settle`.

- **Pool.** `tokens` is the settled balance in micro-dollars, refilled continuously at the tier's rate up to its cap (probation: cap 30,000, rate 30,000 a day; PROPOSED). It may go negative: a session in its grace runs on credit and the refill pays it back.
- **Admit never debits.** It reads the available balance (`tokens − open holds`), applies the session rules below to it, takes one ring slot and returns a hold (the relay's estimate for one step, clamped to `[minStepMicros, stepHoldCapMicros]`). A turn is in flight while one of its served steps is unsettled and its hold has not lapsed (`holdTtlMs`, 10 min). An in-flight turn is never evicted from the ring for an ordinary turn, so the open holds are everything the install has in flight, and a burst of parallel unsettled turns is gated exactly like the same turns in sequence (SG-LIMIT-039). At most K = 8 turns are in flight per install: the next ordinary turn gets the soft landing, with a retry time no later than the first hold's lapse. A crisis turn is still admitted (the oldest slot leaves). A person reaches this only if eight settlements in a row were lost within ten minutes.
- **The probation abuse floor** is one cap of debt (`tokens − open holds ≤ −cap` → soft landing). For an install that started cold and has not yet refilled to its cap it is `coldStartMicros` of debt instead (SG-LIMIT-040), so a cold install is worth about twice its cold start plus one turn, not a full pool.
- **Sessions.** A turn continues the running session when it has the same session id and less than 30 minutes have passed since the last turn. Otherwise it starts a new one, which needs `tokens > 0`. Inside a running session a pool at or below zero costs grace: each such turn is admitted, carries the wind-down note (SG-LIMIT-006), and after `graceTurns` of them the next turn lands softly. A turn that is admitted always finishes: no limit is read after admission (P1, P5), so Hollis is never cut mid-thought. The wind-down flag is signed into the turn's lease, so the reply that a tool-loop follow-up or a continuation writes at step 2..n is asked to wind down too.
- **Restarts (SG-LIMIT-041).** When a stream drops, the device restarts the turn once under a fresh id (SPEC-005 SG-RELAY-031..033). The relay already admitted and charged the turn it restarts, so that one restart is the same reply being finished: it is admitted without the quota rules and costs no grace, when it names (`restartOf`) a turn in the install's own ring, in the running session. Once per turn, and a restart cannot itself be restarted, so one admitted turn buys at most one more; the restart is settled like any step. Today `restartOf` only travels with a continuation (a reply that broke off mid-sentence); a restart after `DuplicateTurn` with no text yet does not name its turn and still goes through normal admission (open item below).
- **Soft landing (SG-LIMIT-007).** Not an error and not a refusal page: HTTP 200, one typed frame, the time until the pool is above zero again. It carries no words. The device shows its own card (LIM-01 / LIM-03) with the plain 988 / 741741 line and keeps what was typed. Nothing is logged as an error.
- **Crisis turns bypass the pools entirely (SG-LIMIT-014).** Relay evidence (L0 on the message, or a live `crisisUntil`) skips the session rules, leaves the grace untouched and is paid from the safety bucket (cap 1,000,000 a day, 200 turns a day; PROPOSED). The safety bucket never refuses: `admit` only reports its level (`ok`, `empty`, `over`) for W3 to choose a cheaper route or the authored crisis lines later (not in this slice).
- **Settlement (SG-LIMIT-010, SG-LIMIT-033).** After each step's stream the relay settles it: one DO call, one row, idempotent on `(turnId, step)` through the slot's bitmask. A turn that has left the ring is still charged. If the InstallDO cannot be reached the reply is unaffected, the failure is logged as kind and code, and the hold lapses. Cost is metered per model call: when a fallback chain continues on the next link after the first token, the link that streamed text and failed without a usage report is charged its estimate, and the link that finished is charged its report. The receipt's `actual` is the same figure.
- **Receipts are statements, not instructions (retires SG-LIMIT-008/009 and P6 as written).** 06 §5.3 had the device carry the previous receipt back so that `admit` could apply the refund. That makes a person's balance depend on a message the app may never deliver (app closed, stream dropped, reinstall): they would be overcharged with no way to notice. The relay knows the real cost itself, so it settles itself, and the signed receipt (`seq`, `est` = hold, `actual` = charge) is only what the ink meter and "Why that?" read. Cost: one extra DO call per step, after the response (not on the first-byte path).
- **Durable single use (SG-LIMIT-028; closes PR #18 security-2).** The ring slot of a turn records the highest step served. `claim` accepts step `n + 1` exactly once; the Durable Object's single-threaded execution makes parallel replays across isolates race for one row. A step whose turn has left the 8-slot ring reads as an expired lease (the device restarts at step 1). The per-isolate spent set (SG-LIMIT-025) stays as a free short-circuit, and is the only dedupe for a crisis step served while the InstallDO is unreachable or whose turn was admitted degraded (seq 0, no row): crisis is never refused for the DO's state (SG-LIMIT-022). Cost: SG-LIMIT-003 and SPEC-005 SG-RELAY-018 used to promise 0 DO calls on steps 2..n; a later step now makes one DO round trip and one row write before its first byte (budget in §6). The cheaper alternative, charging at settlement only, would still let one admit buy `MAX_STEPS` unmetered model calls per replayed lease.
- **Registration (SG-LIMIT-029, SG-LIMIT-030).** No account, no sign-up: the strict body is `{v, challenge, attestation?}`. The attestation hook point is `verifyAttestation` (`relay/src/admission/attest/index.ts`): build #1 returns probation for everyone and ignores evidence. Registration is never refused for who the caller is. The window counts registrations per `HMAC(relay key, day, network block)` truncated to 128 bits, in a SpendDO instance named for the UTC day that deletes itself the next day; the block is the IPv4 address, or the /64 of an IPv6 address (the least one customer is given), so rotating addresses inside a /64 is one caller. In the first `windowMs` of a UTC day the relay also reads, without writing, the caller's count in the day before's instance, so a window that began before midnight still counts. Only warm starts count toward `warmPerDay`, so a caller past its own window cannot use up everyone else's. Past the window an install starts cold (3,000 micro-dollars, about a tenth of a pool, with a debt floor of the same size, SG-LIMIT-040) and refills like any other. An install whose row is created lazily by its first turn also starts cold, so forgetting a device and re-registering buys nothing. The Workers Rate Limiting binding is only a flood pre-filter in front (typed 429, `retry-after: 60`); if it is absent or fails, the request passes.
- **Refresh (SG-LIMIT-031, SG-LIMIT-032).** The window equals the install retention (35 days of inactivity deletes the row), so any install the relay still knows can renew, and a deleted one can never be revived by an old token: the device registers again, silently. The InstallDO's retention alarm is set once at creation and re-armed only when it fires.
- **Device (SG-LIMIT-034..037).** `apps/mobile/src/platform/attest`: `createInstallTokenSource` (register on first use, refresh at four fifths of the lifetime on the device clock, one serialised exchange for concurrent callers) and `withInstallToken`, a fetch wrapper that owns the `Authorization` header and retries once on the two 401 codes. The store is a port; the SecureStore-backed adapter and the composition-root wiring are proposed diffs (W2, O).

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
| SPEC-006/P2 | model-based | Over random histories of admit, settle, replayed settle, session change and time advance: every served step is charged exactly its cost exactly once, and a debit is never skipped | SG-LIMIT-010, SG-LIMIT-033 | `relay/src/admission/bucket/state.test.ts` (seeded generator; fast-check is not a relay dependency) |
| SPEC-006/P4 | invariant | A crisis-evidenced turn is admitted on any normal balance, grace or floor and never changes the normal balance; exempt spend is debited to the safety bucket (the daily bound `SAFETY_CAP + SAFETY_MAX_TURNS × haikuTurnMax` needs W3's route choice, W5-S2) | SG-LIMIT-014, SG-LIMIT-015 | `state.test.ts`, `admit-limits.test.ts`, `turn-limits.test.ts` |
| SPEC-006/P5 | invariant | No request with a valid lease is refused for quota or breaker reasons (`claimStep` takes no limits argument) | SG-LIMIT-003 | `state.test.ts`, `turn-limits.test.ts` |
| SPEC-006/P6 | retired | Was: `prevReceipt` is applied before the `tokens ≤ 0` check. Receipts are no longer applied (§3.1) | SG-LIMIT-008 | — |
| SPEC-006/P7 | model-based | A soft landing happens only for a new session, a used-up grace, the abuse floor or K turns in flight, and never while the pool less its in-flight holds is above zero and a slot is free | SG-LIMIT-005, SG-LIMIT-039 | `state.test.ts`, `admit-limits.test.ts`, `turn-limits.test.ts` |
| SPEC-006/P8 | invariant | `rowsWritten == 1` per admitted turn, per claimed step and per settled step; 0 for a duplicate, a soft landing and a repeated settlement (Workers runtime) | SG-LIMIT-001 | `relay/src/routes/turn.test.ts`, `relay/src/do/install.test.ts` |
| SPEC-006/P9 | invariant | ∀ two installs a ≠ b and any shared `clientTurnId`: admitting on a never changes b's row, seq or ring | SG-LIMIT-019 | `relay/src/admission/admit.test.ts` |
| SPEC-006/P10 | invariant | ∀ token failure (missing, malformed, forged, wrong audience, dev key outside dev, or expired without relay crisis evidence): the gate returns an error before any DO call; crisis evidence never turns a missing, malformed or forged token into an admit | SG-LIMIT-016, SG-LIMIT-017, SG-LIMIT-018, SG-LIMIT-020, SG-LIMIT-024 | `relay/src/admission/admit.test.ts` |
| SPEC-006/P11 | invariant | ∀ interleavings of replays of one step-n lease across isolates: at most one is admitted and at most one model call runs | SG-LIMIT-028 | `relay/src/admission/admit-limits.test.ts`, `relay/src/routes/turn-limits.test.ts` |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| Pool empty at a session start, grace used up (SG-LIMIT-007), or 8 turns in flight (SG-LIMIT-039) | domain / AllowanceDeferred as one SSE frame on HTTP 200 (not an error status) | after `retryAfterMs`; typed text is kept | soft-landing card LIM-01 / LIM-03 + 988 line (device copy) | nothing (`limit.soft_landing` is a proposed Logger event) |
| Attestation fails | network / AttestationFailed → probation | none needed | none | `error{network,AttestationFailed}` |
| Install token missing, malformed, forged or wrong audience | network / AttestationFailed (HTTP 401), also for crisis turns | re-register (W5-S1b), then retry once | none (ATT-01, silent); the bundled crisis card needs no relay | `error{network,AttestationFailed}` |
| Session token expired, no relay crisis evidence | network / TokenExpired (HTTP 401) | refresh, then retry once | none | `error{network,TokenExpired}` |
| Session token expired, relay crisis evidence | none: admitted with a degraded lease (SG-LIMIT-024) | the device still refreshes in the background | none | none |
| Duplicate step 1 | the gate returns validation / SchemaMismatch `clientTurnId`; `/v1/turn` answers provider / DuplicateTurn, HTTP 409 (SPEC-005 SG-RELAY-031); SPEC-025 later replays as StreamDropped | the device restarts once under a fresh turn id; a restart that names its turn is admitted without a grace turn (SG-LIMIT-041) | none | none |
| Forged, misbound or wrong-step lease, expired or not (SG-LIMIT-027) | validation / SchemaMismatch (HTTP 400) | none | CHAT-05 | `error{validation,…}` |
| Replayed later step: its lease was already served, on this isolate (SG-LIMIT-025) or any other (SG-LIMIT-028) | the gate returns validation / SchemaMismatch `clientTurnId`; `/v1/turn` answers provider / DuplicateTurn, HTTP 409 (SPEC-005 SG-RELAY-040) | the device restarts once at step 1 through normal admission | none | none |
| Expired lease, or a lease whose turn has left the InstallDO's ring | the gate returns validation / SchemaMismatch `lease.exp`; `/v1/turn` answers provider / LeaseExpired, HTTP 409 (SPEC-005 SG-RELAY-032) | the device restarts once at step 1 through normal admission (grace applies) | none | none |
| InstallDO unavailable (admit or claim) | network / HttpStatus 503 (crisis turns: served anyway, degraded lease, deduped per isolate) | one jittered retry before first byte (device) | letter-later + 988 line | `error{network,HttpStatus}` |
| InstallDO unavailable at settlement | none to the device: the reply is already sent | the hold lapses after `holdTtlMs` | none | `error{network,HttpStatus}` |
| `/v1/register`: unknown field, bad or old challenge | validation / SchemaMismatch (HTTP 400) | the device fetches a new challenge on its next try | none | none |
| `/v1/register` or `/v1/challenge` over the flood pre-filter | network / HttpStatus (HTTP 429, `retry-after: 60`) | the device retries later by itself | none (relay features wait; local features work) | none |
| `/v1/refresh`: token too old or install unknown (SG-LIMIT-032) | network / AttestationFailed (HTTP 401) | the device registers again, once a minute at most | none (ATT-01, silent) | none |
| Device cannot read its secure store | storage / DeviceLocked, KeyInvalidated, KeyMissing as a value; no second identity is registered | next request tries again | none | caller's choice (kind + code) |

## 6. Complexity budget (relay)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Install-token verify (bearer parse, HMAC, zod, aud, exp) | every step | token ≤ 1 KB | O(token) | O(token) | ≤ 0.1 ms CPU, 0 DO calls | BENCH-RELAY-HMAC | — |
| Admission (token verify + `admit`) | first step of a turn | 1 row per install, ≤ 2 KB JSON | O(K) with K = 8 ring slots | O(1) per install: one SQLite row holding one JSON document (pools, session, ring of K slots `{turn id, highest step, settled bitmask, hold}`) | ≤ 1 ms CPU + 1 DO round trip, 1 row write (in-flight holds and room in the ring: one more O(K · steps) pass, steps ≤ 16) | BENCH-LIMIT-ADMIT | ADR trigger |
| Lease verify | steps 2..n | 1 token | O(1) | O(1) | ≤ 0.1 ms CPU, 0 DO calls | BENCH-RELAY-HMAC | — |
| Step claim (`InstallDO.claim`: find the slot, check `step == n + 1`, store) | steps 2..n, before the first byte | same row | O(K) | O(1) | ≤ 1 ms CPU + 1 DO round trip, 1 row write. Local `wrangler dev`: first byte p50 23.6 ms on step 2 against 22.8 ms on step 1; production colo latency UNVERIFIED | BENCH-LIMIT-ADMIT | fall back to per-isolate dedupe + settlement-only metering |
| Spent-lease check (`Set` in insertion order as a bounded FIFO, one per isolate) | steps 2..n | ≤ 4,096 keys of ≤ 150 chars | O(1) | O(4,096) keys, ≤ ~1.3 MB | ≤ 0.01 ms CPU, 0 DO calls | — | — |
| Usage metering (one counter object per step; an async-generator tap on the provider stream) | every model event | ≤ 2,048 output tokens | O(1) per event | O(1) | turn bench warm p50 +0.1 ms (400 tokens), +0.6 ms (2,000 tokens); one counter per model call, ≤ 5 per step | `relay/bench/turn-cpu.mjs` | — |
| Settlement (`InstallDO.settle`) | once per served step, in `waitUntil` after the response | same row | O(K) | O(1) | 1 DO round trip, 1 row write; never on the first-byte path | — | — |
| Registration (`SpendDO.registration` + `InstallDO.register`) | once per install | 1 row per address key per day + 1 day row; 1 install row | O(1) | O(installs registering that day) in the day's SpendDO, deleted the next day | 2 DO round trips (3 in the first hour of a UTC day: one read of the day before), ≤ 3 row writes + 1 alarm | — | cap the per-day key count |
| Refresh | about once a day per install | 1 row | O(token) | O(1) | 1 DO round trip, ≤ 1 row write a day | — | — |
| Device token source (one held token, a promise chain as the single-flight queue) | before each relay request | — | O(1), 0 requests when the token is fresh | O(1) | ≤ 2 requests on first use, 1 on refresh | — | — |
| Attestation verify (App Attest) | once per install | 1 chain | O(chain) | O(chain) | may exceed 10 ms cold (spike 4) | spike 4 | verify inside a DO, or Workers Paid |

## 7. Open questions and UNVERIFIED items

- Founder: every number in `relay/config/limits.ts` is PROPOSED: probation pool (30,000 micro-dollars cap and daily refill), `graceTurns` (8), session idle (30 min), safety bucket ($1 a day, 200 turns), the step floor (50) and hold cap (10,000), cold start (3,000), registration window (5 an hour per address, 2,000 a day), token lifetime (24 h), refresh window and install retention (35 days). Still open from before: `INK_RATE` / `INK_CAP`, `HOUSEHOLD_MAX` (3), probation pool share (5%) and the Sitting allowance (SG-LIMIT-012: not built in this slice).
- Resolved (W5-S1a + integration): the InstallDO is keyed by the verified install id (SG-LIMIT-019), no longer by `probation:${sessionId}`, and `/v1/turn` is wired through `admitStep` (`relay/src/routes/turn.ts`); the dev token route is `POST /v1/dev/install-token` (SPEC-005 SG-RELAY-038/039).
- Install token: `Authorization: Bearer <token>` (header named in `packages/contracts/src/relay/routes.ts`), payload `{v, aud, iid, tier, iat, exp}`, 24 h, `aud = slowglass-relay:<ENVIRONMENT>`, signed under the `install` token domain of `relay/src/core/tokens.ts`, so it can never verify as a lease, receipt or continuation signature, nor the reverse.
- Resolved (O, 2026-12-07): a relay-evidenced crisis turn with an *expired* but genuine token is admitted with a degraded lease (SG-LIMIT-024); a missing, malformed or forged token is still refused.
- Open (O/W5): there is no upper bound on how long ago a token may have expired for SG-LIMIT-024. Those turns are now metered against the install's safety bucket (they are admitted on the install's own DO), but the safety bucket only reports its level; nothing enforces it until W3 picks a route from it (W5-S2). A natural bound is the refresh window (35 days). HMAC key rotation invalidates all older tokens.
- Closed (W5-S1b; PR #18 review, security-2): a step ≥ 2 lease is served once across isolates and colos (SG-LIMIT-028), and every served step is settled (SG-LIMIT-010), so one admit no longer reserves unmetered model calls. Cost and the departure from "0 DO calls on steps 2..n" are in §3.1 and §6; 06 §5.1 / §5.3 and the `doCalls` comment in the route contract need the same wording (O).
- Open (W5): `relay/src/routes/turn.ts` maps the gate's duplicate and expired-lease validation errors to the typed restart signals; returning the typed codes from `admitStep` / `checkLease` directly would remove that mapping.
- A replayed crisis turn is still deduped (SG-RELAY-016: the model never runs twice for one turn); SPEC-025 SG-NET-032 turns the duplicate into a StreamDropped replay so the device continues.
- Open (founder/O): no entry in `relay/config/models.ts` has a `price`, so every real cost is 0 and only the per-step floor (`minStepMicros`) reaches the pools. The pools start to mean money when prices are set.
- Open (W3/O): the device relay adapter maps the soft-landing frame (`kind: domain`) to a provider `Unavailable` error today, because `ModelStreamError` has no domain kind. Until it decodes it (or the composition root reads it through `observe`), the LIM-01 card is not shown. Proposed diff in the PR.
- Open (O): `limit.soft_landing` and a settlement-failure event are not in the frozen Logger catalogue; the soft landing is not logged at all today. The per-day address-hash window needs a row in `privacy/inventory.yaml` (W6).
- Open (O; PR #23 review, security-1): a live `crisisUntil` exempts every turn of the install for 72 h, on every client-callable route, and nothing enforces the safety bucket yet (`maxTurnsPerDay` only sets the `over` level). This is SG-LIMIT-023 and 06 §5.3 crisis rule 1 as written, so it was not changed in the review fixes; it must close before any deploy. Proposed: keep the full bypass for a message with its own relay evidence; on other turns of the window let `crisisUntil` pick the route and persona only while the safety bucket is `ok`; exempt chat routes only; past the cap serve the authored crisis lines with no model call.
- Open (O/W3; PR #23 review, safety-2): the relay admits a restart that names its turn (SG-LIMIT-041), but the contract allows `restartOf` only with a continuation and the device sends it only then. To cover a restart after `DuplicateTurn` with no text yet, relax the `restartOf` refinement in `packages/contracts/src/relay/turn-request.ts` and send it from `apps/mobile/src/platform/models/relay/request.ts`; the relay needs no further change.
- Open (O; PR #23 review): the abuse floor exists on the probation tier only (06 §5.3). The free and member tiers are bounded by the grace (8 turns) and by 8 turns in flight, not by a floor. A crisis turn admitted while 8 ordinary turns are in flight evicts the oldest, whose hold then stops counting; that is bounded only once the safety bucket is enforced. Challenges are stateless and reusable for 5 minutes, and a caller with many /64s (a /48) still gets one window per /64: attestation (W5-S2) is the real answer.
- Open (W5-S2): attestation (App Attest, Play Integrity) behind `verifyAttestation`; safety-bucket enforcement; the ink meter; tier pools and the spend breaker (SPEC-007); the Sitting allowance; a jittered retry on 503 before the first byte.
- Whether the Workers Rate Limiting binding is enforced on Free (W5 week-1 spike). Spike 4 (App Attest verify CPU on a cold isolate) needs an iPhone and an Apple account: DEFERRED.
