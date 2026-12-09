---
id: SPEC-030
title: Mobile core v0 - the Door, the Pane with its outbox, the crisis card and the Notebook (read)
status: draft
owner: W4
reviewers: [O, human]     # human: onboarding copy, price plate, consent and crisis surfaces
safety_critical: true     # crisis card, L0 before send, consent screens: a separate test author is still required (SPEC-PROCESS §5)
systems: [app, Door, Age gate, Pane, Composer, Outbox, Notebook, crisis card]
areas: [ONBOARD, CHAT, MEM]
adrs: []
flags: []
contracts: [AppDeps optional fields sql/chat/connectivity/ageSignal (shared/lib, W4); proposed AgeSignal port for core/ports; proposed composition wiring (PR body)]
supersedes: null
date: 2026-12-07
---

# SPEC-030: Mobile core v0 (W4-S1)

<!-- LITE SPEC (SPEC-PROCESS §14, Dec 9–18 schedule): requirements, properties, error table and budget rows.
     Number proposed by W4-S1; O allocates. This slice builds screens on top of normative specs and cites
     their IDs instead of restating them: SPEC-014 (privacy-and-consent: SG-CNS, SG-AGE, SG-AID, SG-CRS),
     SPEC-008 (crisis layers: SG-SAFE), SPEC-025 (connectivity-and-errors: SG-NET, SG-ERR), SPEC-029 (UI).
     A12 and draft SPEC-027: every Life Chapter is off by default, so onboarding has no GLP-1 or health step.
     The tests in this slice were written by the implementer; the separate safety test author is pending. -->

## 1. Problem

The app has stub screens. A first-time user must meet the price before any emotional hook, pass an age gate that cannot be silently bypassed, give or refuse consent that names the receiving company, and then write to Hollis without ever losing a letter. Crisis help must be on screen with no network, no model and no subscription.

## 2. Goals and non-goals

- Goal: the Door (price plate first), age gate (OS signal port with a stub adapter, DOB fallback, kind under-18 refusal with an appeal path), "Hollis is an AI", the thinking-service consent recorded in `consent_event`, naming Hollis, and a Sitting placeholder.
- Goal: the Pane as correspondence over the encrypted DB: L0 on device before send, letter + outbox row + draft clear in one transaction, streaming through the `ModelProvider` port only, cold-start recovery, catalogue copy for errors, and the SG-CRS-008 line on degraded surfaces.
- Goal: a read-only Notebook of current Field Notes with their provenance.
- Non-goal: the real Sitting (portrait, Field Notes dropping in, reply pairs, Field Card), Letters mode, relay wiring, checkpoints and continuation, coalescing, the chat-lane pause, retries with jitter, NetInfo, the privacy centre, the policy screen, Amend/Strike/Press, search. Each is listed in §15.
- Non-goal: any GLP-1 or health consent step (A12, SPEC-027 F2 pending).

## 3. Requirements (EARS)

- SG-ONBOARD-001 (ubiquitous) The app shall present onboarding in the order Door, age gate, "Hollis is an AI", thinking-service consent, naming, then the SPEC-031 reading, reading card and Meet Hollis, with no health or Life Chapter step while every chapter is off.
- SG-ONBOARD-002 (ubiquitous) The Door shall show the Membership monthly and yearly prices from config, and what stays free, on the first screen before any question.
- SG-ONBOARD-003 (ubiquitous) The Door shall offer exactly one action, with no countdown, discount, trial pressure or pre-selected plan on screen.
- SG-ONBOARD-004 (event) When an onboarding step completes, the app shall persist the next step in the encrypted DB so that a restart resumes there.
- SG-ONBOARD-005 (event) When the user confirms a name for Hollis, the app shall store the trimmed name of 1 to 24 characters, or keep "Hollis" when the field is empty.
- SG-ONBOARD-006 (ubiquitous) The app shall take every user-visible onboarding, Pane, Notebook and crisis string from the i18n catalogue.
- SG-ONBOARD-007 (event) When the user records a consent decision, the app shall store a notice version equal to the SHA-256 hex of the template version and the canonical JSON of the recipient's disclosure fields.
- SG-ONBOARD-008 (event) When a blocked user taps "Check my age again", the app shall re-request the OS age signal and lift the block only on a signal of 18 or over.
- SG-ONBOARD-009 (event) When the last onboarding step is finished, the app shall mark onboarding complete and leave the onboarding route (SPEC-031 SG-ONBOARD-016 names the next route).
- SG-ONBOARD-010 (event) When onboarding state is loaded, the app shall open the closed screen if the saved age gate is `blocked`, shall open no step past the age question if no age gate is saved, and shall not show the age question or the closed screen again if the saved gate is `adult`, whatever the saved step says.
- SG-CHAT-001 (ubiquitous) The Pane shall render letters as full-width correspondence with no speech bubbles, under a header with Hollis's name and the AI mark.
- SG-CHAT-002 (ubiquitous) The chat feature shall request replies only through the `ModelProvider` port.
- SG-CHAT-003 (event) When a reply finishes, the app shall insert Hollis's letter and delete the outbox row in one transaction.
- SG-CHAT-004 (event) When the Pane opens, the app shall send every recovered unsent letter in written order, safety letters first, while reach is not offline.
- SG-CHAT-005 (ubiquitous) The Pane shall show the off-the-record switch disabled, with the SG-SET-004 explanation, until off-the-record turns are specified.
- SG-CHAT-006 (state) While the crisis card is open in the Pane, the Pane shall not also show the SG-CRS-008 line.
- SG-CHAT-007 (unwanted) If the chat model is wired by the composition root and the consent ledger holds no current `granted` `ai.cloud` decision (latest event for a recipient of the chat route, given against today's notice version), or the ledger cannot be read, then the Pane shall make no model request and shall keep the turn in the outbox as `held{consent-needed}` (SPEC-014 SG-CNS-001; a safety letter included, as SG-NET-043 allows). The on-device dev fixture sends nothing off the phone and is exempt.
- SG-CHAT-008 (event) When a letter is committed while an earlier turn is still in flight, the Pane shall send it as soon as that turn ends, in a request that ends with the unanswered letter.
- SG-CHAT-009 (unwanted) If a letter is over the length limit, then the Pane shall still run the L0 screen on it and open the crisis card on a match before showing CHAT-06.
- SG-MEM-001 (ubiquitous) The Notebook shall list active, not superseded Field Notes newest first, at most 200 per page, with no edit action.
- SG-MEM-002 (ubiquitous) The Notebook shall show each note's provenance, its pencil or ink state and the date it was recorded.
- SG-MEM-003 (state) While the notebook has no current notes, the Notebook shall show a plain empty state.

Cited from other specs and proven by this slice's tests: SG-CNS-002, SG-CNS-003, SG-CNS-006, SG-AGE-002, SG-AGE-003, SG-AGE-004, SG-AGE-005, SG-AID-001, SG-AID-004, SG-CRS-001, SG-CRS-002, SG-CRS-008, SG-SAFE-001, SG-SAFE-002, SG-SAFE-003, SG-SAFE-004, SG-SAFE-006, SG-NET-001, SG-NET-002, SG-NET-003, SG-NET-004, SG-NET-005, SG-NET-011, SG-NET-040, SG-ERR-004, SG-ERR-010, SG-ERR-020, SG-ERR-022, SG-ERR-023, SG-ERR-024, SG-ERR-032.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | invariant | ∀ step s, event e: `transition(s, e)` is a declared edge or `null`; no path reaches `thinking` without passing `age` with an adult gate | SG-ONBOARD-001 | `features/onboarding/model/flow.test.ts` |
| P2 | differential | ∀ text: device `l0Hit(text)` = naive `includes` over the normalized lexicon; the device automaton equals the relay's generated arrays | SG-SAFE-004, SG-SAFE-006 | `features/safety/l0.test.ts` |
| P3 | invariant | ∀ send: the letter row, its outbox row and the draft clear commit together or not at all; a failed commit leaves the draft text | SG-NET-001, SG-NET-002 | `features/chat/data/chat-store.test.ts` |
| P4 | round-trip | ∀ committed letter: closing the store and opening a new one on the same file shows the letter, and an in-flight turn comes back `queued` | SG-NET-005 | `features/chat/data/chat-store.test.ts` |
| P5 | differential | `sha256(x)` equals Node's `createHash('sha256')` for random inputs up to 4 KB | SG-ONBOARD-007 | `features/onboarding/model/notice.test.ts` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | a fresh install | the app opens | the Door shows both prices and one "Come in" action | RNTL + emulator shot |
| A2 | no OS age signal | the user enters a year then a month giving 16 | the closed screen shows the crisis card and the appeal actions; only `{gate, source, checkedAt}` is stored | RNTL |
| A3 | the consent screen | the user leaves without choosing | no `consent_event` row exists | RNTL |
| A4 | no network | the user sends a letter | the letter shows "In the post", NET-01 copy and one SG-CRS-008 line | RNTL |
| A5 | a letter in flight | the app is killed and reopened | the letter is in the transcript and is sent again | RNTL (store reopen) |
| A6 | a letter with a crisis phrase, no network | the user sends | the crisis card shows before any network call, the outbox row has `priority='safety'` and CHAT-07 copy shows | RNTL |
| A7 | notes in the DB | the Notebook opens | rows show text, provenance, pencil/ink and date | RNTL + emulator shot |

## 6. Design

### 6.1 Contracts and ports

- `AppDeps` (shared/lib, W4) gains optional `sql`, `chat {provider, modelKey}`, `connectivity`, `ageSignal`. Each is optional so the frozen composition root still compiles; until O wires them, the Pane and Notebook show the "notebook can't open" state, `chat` falls back to an on-device fixture provider (dev build only), connectivity reads `unknown`, and the age signal answers "no signal".
- Proposed core port (diff in the PR body): `AgeSignal { request(): Promise<AgeSignalResult> }` with `AgeSignalResult = {kind:'adult'|'minor'} | {kind:'none', reason}`.
- Consent writes use `Pick<ConsentLedger, 'record'>` from core, so W6's ledger replaces the interim SQLite writer without screen changes (SG-LED-002 stays the target).

### 6.2 State machine (onboarding)

| State | Event | Guard | Next state | Side effect |
|---|---|---|---|---|
| door | ENTER | — | age | persist step |
| age | AGE_ADULT | — | disclosure | persist gate `adult` |
| age | AGE_MINOR | — | closed | persist gate `blocked` |
| closed | RECHECK_ADULT | OS signal ≥ 18 | disclosure | persist gate `adult` |
| disclosure | ACK | — | thinking | persist step |
| thinking | DECIDED | a choice was tapped | naming | append `consent_event` |
| naming | NAMED | — | sitting | store name |
| sitting | FINISH | — | done | mark complete, open the Pane |

The chat turn uses the SPEC-025 §6.2.1 subset `queued → sending → streaming → complete`, `queued/sending → waiting-for-network`, `sending/streaming → failed`; cold start maps `sending|streaming|continuing` to `queued` (no checkpoints yet).

### 6.3 Sequence (send)

1 [device] L0 on the letter, before the length check; a hit opens the crisis card in the same render. 2 [device] one tx: insert `message`, insert `outbox` (`priority` from L0), delete `draft`; the composer clears only if its text is still what was committed. 2a [device] wired model and no current cloud consent ⇒ `held{consent-needed}`, no request (SG-CHAT-007). 3 [device] reach offline ⇒ `waiting-for-network`, "In the post". 4 [device] otherwise stream through `ModelProvider`; on `finish` one tx inserts Hollis's letter and deletes the outbox row; on a network-class error the letter waits; on a non-retryable error the turn is `failed` (CHAT-05).

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| L0 Aho–Corasick (CSR typed arrays, copied from the relay build) | `l0Hit` | O(n · σ) worst, O(n) typical | O(n) | n ≤ 8,000 chars | same automaton as the relay (SG-SAFE-006) |
| transcript page | `SELECT … ORDER BY created_at DESC LIMIT 50` on `message_page` | O(log N + 50) | O(50) | 50 rows | index already exists |
| notes page | `SELECT … LIMIT 200` over `fn_current` rows | O(N_current) | O(200) | 200 rows | read-only list |
| draft cache | Map keyed by conversation | O(1) | O(drafts) | 1 conversation | DraftStore is synchronous |

## 7. Complexity budget (RefDevice-A, p95)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| Device L0 screen | every send | n ≤ 8,000 | O(n) | O(n) | ≤ 2 ms | ~6 KB automaton | BENCH-SAFE-L0 | ADR trigger (never skip) |
| Send commit tx | every send | 3 statements | O(log N) | O(1) | ≤ 30 ms | — | BENCH-CHAT-COMMIT (to add) | UNVERIFIED |

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent purpose + retention |
|---|---|---|---|---|
| L0, crisis card, outbox, notebook read, age gate | device | offline, private | n/a | n/a (on device) |
| reply generation | provider behind `ModelProvider` | no on-device Hollis in v1 | SPEC-025 evals | `ai.cloud:<recipient>`; wiring by O |

## 9. Privacy

| Field / artefact | Class | Stored where | In backup? | Reached by "erase everything"? | Retention |
|---|---|---|---|---|---|
| letters, drafts | P2 | `message`, `draft` (encrypted) | yes | yes | 90 days (`expires_at`) |
| outbox rows | P1 (ids only) | `outbox` | no | yes | until acked |
| age gate | P1 | `privacy_state['age.gate']`: `{gate, source, checkedAt}` only | yes | yes | until erase |
| Hollis's name, onboarding step | P2 / P0 | `setting` | yes | yes | until erase |

- Logs: none added; errors go through `logger.error` by kind and code only.
- Notification, widget or URL exposure: none.

## 10. Model-agnostic seam

- Ports read: `ModelProvider`, `Connectivity`, `ConsentLedger.record`, `SqlDriver`.
- Confirmation: no vendor model or name appears in code; the recipient comes from config. ☑

## 11. Errors

| Failure | kind / code | Retry / fallback | User-visible state (i18n key) | Logged as |
|---|---|---|---|---|
| send commit fails | storage / DiskFull, Busy | none; text stays in the composer | `errors.STO-01.*` or `errors.UNK-03.body` | `error{storage,…}` |
| offline at send | network / Offline | waits in the outbox | `status.inThePost`, `errors.NET-01.*` + SG-CRS-008 line | none |
| provider unavailable | provider / Unavailable, Timeout, Overloaded | waits in the outbox | `errors.SRV-01.*` + SG-CRS-008 line | `error{provider,…}` |
| non-retryable | provider / InvalidRequest, AdapterBug | "Try again" | `errors.CHAT-05.body` + support ref | `error{provider,…}` |
| DB cannot open | storage / any | — | `errors.STO-04.*` | `error{storage,…}` |
| no current cloud consent (declined, withdrawn, stale notice, never asked) | consent / ConsentMissing | held in the outbox; sent on the next drain after a grant | `errors.CNS-02.body` + SG-CRS-008 line; a safety letter shows `errors.CHAT-07.body` | none |
| consent write fails | storage / any | the decision is not applied; buttons stay | `errors.UNK-03.body` | `error{storage,…}` |

## 12. Safety and humane limits

- The crisis card and its `tel:`/`sms:` actions use only `Linking` and bundled copy; the root entry sits outside every boundary.
- Nothing here cuts a reply mid-stream; there are no streaks, counters or guilt copy.

## 13. Gamification hook

- none

## 14. Rollout and kill switch

- No flag. No migration (uses SPEC-009 v1–v5 tables). Rollback: revert the PR.

## 15. Tasks

- [x] Spec, i18n catalogue, onboarding flow, Pane, crisis card, Notebook read, RNTL tests [all IDs above]
- [ ] Deferred: real Sitting, Letters mode, relay provider (PR #18, O), NetInfo adapter, retries/jitter, coalescing, chat-lane pause, checkpoints, sync draft write on background (needs a sync `SqlDriver` API), report sheet, disclosure timer, policy screen, Edit/Delete letter, S3/S4b if founder F2 keeps a core health consent.

## 16. Open questions and UNVERIFIED items

- DOB without a day: the birth month counts as "birthday not yet passed" (protects minors; a person turning 18 this month waits or appeals). Counsel to confirm.
- The device L0 file is a copy of `relay/src/safety/l0.generated.ts`, kept equal by a test; O to extend `scripts/gen-l0.ts` to emit both.
- Consent hold copy: a declined or never-asked person sees CNS-02 ("Something about how replies work has changed…"), which was written for a stale notice. The right surface is Letters mode with CNS-01 (SG-CNS-008, SG-CNS-013), deferred; a held safety letter shows CHAT-07, whose "back online" wording does not fit a consent hold. Human copy review needed.
- The consent gate is an interim SQL read (`features/privacy`), like the interim writer. `ConsentLedger.require` (W6) replaces both, and must also mint the `ConsentToken`s the relay provider reads its recipients from: the Pane passes `consent: []` today, so a relay provider wired as-is would send an empty consented-recipient list.
- Price plate values are placeholders from `features/onboarding/model/onboarding-config.ts`; W5 replaces them with store prices.

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| 2026-12-07 | W4-S1 | draft | written before code |
| 2026-12-07 | adversarial review | changes made | Added SG-CHAT-007 (no model request without a current cloud consent), SG-CHAT-008 (a letter sent mid-reply was never sent, and its request ended with a Hollis letter), SG-CHAT-009 (L0 skipped on over-long letters), SG-ONBOARD-010 (age gate could be re-answered after a lost step write); the composer no longer wipes words typed during the commit (SG-ERR-024). |
