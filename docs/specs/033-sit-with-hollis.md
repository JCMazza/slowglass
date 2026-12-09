---
id: SPEC-033
title: Sit with Hollis (body doubling) and the quiet celebration
status: draft
owner: W4
reviewers: [O, human]
safety_critical: false
systems: [app, Sit screen]
areas: [RITUAL, GAME]
adrs: []
flags: []
contracts: []
supersedes: null
---

# SPEC-033: Sit with Hollis (body doubling) and the quiet celebration

<!-- Prompt 7 step 7 (focus) and step 8 (celebration), Slowglass's own version. Fast mode, 2026-12-09.
     Copy is a draft for the staff writer (hollis-voice). -->

## 1. Problem

People who struggle to start or stay with a task do better with someone in the room ("body doubling").
Slowglass has no way for Hollis to keep someone company while they work. Prompt 7 asks for a focus sit with
a halfway check-in and a celebration at the end. It must stay humane: no countdown pressure, no score, no
streak, no reward loop (docs/research/07-gamification-keeping.md).

## 2. Goals and non-goals

- Goal: a calm sit of 10, 25 or 45 minutes with Hollis idle on screen, a soft ring of time, one check-in at halfway, and a warm, quiet end.
- Goal: the sit survives the screen turning off, the app going to the background and leaving the screen.
- Non-goal: notifications at the end (needs W5 notifications; a later slice), history of sits, any count or total.
- Non-goal: sending the intention to the model. Nothing here leaves the phone.

## 3. Requirements (EARS)

- SG-RITUAL-201 (ubiquitous) The Sit screen shall offer sit lengths of 10, 25 and 45 minutes and an optional line naming the task.
- SG-RITUAL-202 (ubiquitous) The Sit screen shall keep typed task text in the `draft` row `sit` within 300 ms of a change, on background and on leaving.
- SG-RITUAL-203 (ubiquitous) The app shall compute time sat from the start timestamp, the injected clock and paused time, never from a count of timer ticks.
- SG-RITUAL-204 (state) While a sit runs, the Sit screen shall show Hollis idle and a ring filled to the share of time sat, with no seconds or minutes left on screen.
- SG-RITUAL-205 (event) When half the chosen time has been sat, the Sit screen shall show one check-in line with the answers still going, done early and need a break.
- SG-RITUAL-206 (event) When the person answers need a break, the app shall pause the sit until they choose to go back to it.
- SG-RITUAL-207 (event) When the chosen time has been sat or the person says they are done, the Sit screen shall show Hollis's happy pose and one warm line.
- SG-RITUAL-208 (event) When the app returns to the foreground, the Sit screen shall recompute the sit from the clock within one render.
- SG-RITUAL-209 (state) While a sit runs and the person leaves the Sit screen, the app shall keep the sit in memory so that coming back resumes it.
- SG-GAME-201 (ubiquitous) The Sit screen shall not show a count, streak, score, total, badge, confetti or sparkle.
- SG-RITUAL-210 (ubiquitous) The Sit screen shall leave the crisis line from the root layout visible in every phase.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | invariant | ∀ sit, now: 0 ≤ progress(sit, now) ≤ 1 and is non-decreasing in `now` while not paused | SG-RITUAL-203 | `model/sitting.test.ts` |
| P2 | invariant | ∀ pause of length d: elapsed after resume = elapsed before pause (time paused never counts) | SG-RITUAL-206 | `model/sitting.test.ts` |
| P3 | invariant | the check-in is due iff progress ≥ 0.5 and it has not been answered | SG-RITUAL-205 | `model/sitting.test.ts` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | a 25 minute sit | the clock moves 12.5 min with no timer ticks in between and the app comes back | the check-in shows | RNTL `ui/sit-screen.test.tsx` |
| A2 | typed task text | the person leaves and comes back | the text is still there | RNTL |
| A3 | any phase | — | the crisis line is on screen | RNTL |
| A4 | a sit | the time is up | Hollis's happy pose and a kind line, buttons to write to Hollis and go home | RNTL |
| A5 | the screen | the sit runs | nothing numeric about time left is on screen | RNTL |

## 6. Design

### 6.1 Contracts and ports

Reads `Clock` (core port) and the `draft` table (SPEC-009 v3) under `conversation_id = 'sit'`. No contract change.

### 6.2 State machine

| State | Event | Guard | Next state | Side effect |
|---|---|---|---|---|
| choosing | start(minutes) | — | sitting | startedAt = now |
| sitting | tick / foreground | progress ≥ 1 | done(complete) | — |
| sitting | answer still going | progress ≥ 0.5 | sitting | checkIn = answered |
| sitting | answer need a break | — | resting | pausedAt = now |
| resting | back to it | — | sitting | pausedMs += now − pausedAt |
| sitting, resting | done early | — | done(early) | — |
| done | write / home | — | choosing | memory cleared |

### 6.3 Sequence

All on device. The screen re-renders once a second and on AppState `active`; each render derives the phase
from `(startedAt, minutes, pausedAt, pausedMs, now)`.

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| plain record `Sitting` | progress, phase | O(1) | O(1) | 1 | derived state, nothing to drift |

## 7. Complexity budget (RefDevice-A, p95)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| derive phase + ring | once a second | 1 sit | O(1) | O(1) | 1 ms | < 1 KB | n/a (trivial) | n/a |

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent purpose + retention |
|---|---|---|---|---|
| sit timing, task text | device | nothing to compute elsewhere | n/a | n/a (on device) |

## 9. Privacy

| Field / artefact | Class (P0/P1/P2) | Stored where | In backup? | Reached by "forget" / "erase everything"? | Retention |
|---|---|---|---|---|---|
| task text | P1 | encrypted `draft` row `sit` | as drafts are | erase everything | until replaced |
| sit timing | P0 | memory only | no | n/a | until the sit ends or the app is killed |

- Logs: none.
- Notification, widget or URL exposure: none.

## 10. Model-agnostic seam

- Ports and capability flags read: none (no model call).
- Confirmation: this spec names no vendor model outside config entries. ☑
- Eval suites affected: none.

## 11. Errors

| Failure | kind / code | Retry / fallback | User-visible state (i18n key) | Logged as |
|---|---|---|---|---|
| DB not open or draft write fails | storage / * | keep the text in memory for the session | none (the field keeps the text) | none |

## 12. Safety and humane limits

- Crisis path: the root layout's crisis line stays outside every boundary and visible on this screen.
- Can anything here cut a reply mid-stream? No: there is no model call.
- Humane: no streak, count, score or total; the ring shows time together, not time left; the end is Hollis's happy pose and one line, the same every time (no variable reward). Ending early is treated the same as finishing.
