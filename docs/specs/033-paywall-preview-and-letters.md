---
id: SPEC-033
title: Paywall before the payoff (local preview only) and the ask to write
status: draft
owner: W5
reviewers: [O, human]     # human: paywall copy, the permission ask, and the real billing slice that replaces the preview note
safety_critical: false
systems: [app, Paywall, Preview store, Write ask]
areas: [BILL, NOTIFY]
adrs: []
flags: []
contracts: [PaywallStore (feature-local); optional AppDeps.askNotifyPermission (shared/lib, W4); requestNotifyPermission adapter (platform/notifications); proposed composition wiring (PR body); MIN_TARGET re-exported from shared/ui]
supersedes: null
date: 2026-12-09
---

# SPEC-033: Paywall before the payoff and the ask to write (Prompt 7, P7-S1)

<!-- LITE SPEC (SPEC-PROCESS §14). Number proposed by this slice; O allocates. Prices and the free tier come from
     docs/research/pricing/DECISIONS.md (2026-12-07). No billing SDK, no store products and no network in this
     slice (zero spend; payments are a heavy-review area): a plan tap explains that payments open with the
     store release and starts the same local preview. The real purchase flow is a later W5 slice. -->

## 1. Problem

Prompt 7 puts the price right before the payoff: after the reading and meeting Hollis, before home. The placeholder `/paywall` route says "Coming with W5". People need an honest price, two equal plans, plain cancel terms, what stays free, and a no-card 7-day preview, then a calm ask about notices with an easy "Not now".

## 2. Goals and non-goals

- Goal: the price plate with two equal, unselected plans; a prominent no-card preview path; a local preview start date.
- Goal: a sample note from Hollis, then the Android notification permission ask with "Not now"; the choice is recorded locally.
- Non-goal: purchases, receipts, entitlement checks, store prices, restore, the cancel flow (later W5 slices).
- Non-goal: scheduling any notification (the LocalNotifier slice owns that).

## 3. Requirements (EARS)

- SG-BILL-001 (ubiquitous) The Paywall shall show the monthly and the yearly plan as two controls of identical style, with neither marked selected.
- SG-BILL-002 (ubiquitous) The Paywall shall show the yearly plan's per-month figure, rounded to the cent, next to the yearly price.
- SG-BILL-003 (ubiquitous) The Paywall shall show how to cancel and what stays free for good, in the plain register.
- SG-BILL-004 (event) When the person starts the preview, the app shall store the preview start time on the phone and open the write ask.
- SG-BILL-005 (event) When the person taps a plan, the app shall say that payments open with the store release and start the same preview.
- SG-BILL-006 (unwanted) If the preview start cannot be saved, then the app shall log the storage code and still open the write ask.
- SG-BILL-007 (ubiquitous) The Paywall shall make no network call.
- SG-BILL-008 (event) When a preview is already stored, the app shall keep the first start time.
- SG-NOTIFY-001 (ubiquitous) The write ask shall show a sample note before the permission question.
- SG-NOTIFY-002 (event) When the person answers the write ask, the app shall store the choice on the phone and open home.
- SG-NOTIFY-003 (event) When the person taps "Not now", the app shall not call the phone's permission prompt.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | invariant | ∀ cents > 0 : perMonth(12·cents) = cents | SG-BILL-002 | `features/paywall/model/price.test.ts` |
| P2 | invariant | ∀ t1 ≤ t2 : start(t1) then start(t2) leaves startedAt = t1 | SG-BILL-008 | `features/paywall/ui/paywall-flow.test.tsx` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | a new person | the plate shows | both plans have equal style, none selected; cancel and free copy present; crisis line on screen | RNTL |
| A2 | no network (fetch throws) | they start the preview | the start time is stored, the write ask opens, fetch was never called | RNTL |
| A3 | the plate | they tap a plan | the preview starts and the store-release note shows; "Carry on" opens the write ask | RNTL |
| A4 | the write ask | they tap "Not now" | no OS prompt; `not-now` stored; home opens | RNTL |
| A5 | the write ask | they say yes | the OS prompt runs once; its answer is stored; home opens | RNTL |

## 6. Design

### 6.1 Contracts and ports

Feature-local (no frozen file changes): `PaywallStore { loadName, startPreview, saveNotifyChoice }` over `setting['paywall.preview'] = {startedAt}` (insert once) and `setting['notify.ask'] = {choice, at}` with `choice ∈ granted | refused | not-now | unavailable`. The phone prompt is the optional `AppDeps.askNotifyPermission(): AsyncResult<'granted' | 'refused', PlatformError>`: only the composition root may import `platform/` (eslint boundaries), so O wires `requestNotifyPermission` there (one line, proposed in the PR). Until then the yes path records `unavailable` and goes home. While the DB is opening, the actions show busy so no tap is dropped. Values are zod-parsed on read (boundary `db`). The expo adapter lives in `platform/notifications` (the only folder allowed to import `expo-notifications`); it creates the `letters` channel first, because Android 13 shows the prompt only once a channel exists.

### 6.2 Flow

`/paywall`: plate → (preview | plan → note → preview) → write ask → `router.replace('/')`. One route, two steps, so the root layout's crisis line stays under both.

## 7. Errors

| Case | What the person sees | Code |
|---|---|---|
| DB failed to open, or a write rejected | nothing; the flow continues (a preview is generous by design) | the DB's own StorageCode, logged |
| OS prompt throws, or the port is not wired | stored as `unavailable`; home opens | PlatformError logged (when thrown) |

## 8. Complexity budget

n/a: no hot path. Each step is O(1): one keyed row read or upsert.

## 9. Privacy

Only a timestamp and a choice enum are stored, on the phone. Nothing leaves it.
