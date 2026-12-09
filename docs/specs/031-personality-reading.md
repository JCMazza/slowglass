---
id: SPEC-031
title: Personality reading, reading card and Meet Hollis
status: draft
owner: W4
reviewers: [O, human]
safety_critical: false
systems: [app]
areas: [ONBOARD]
adrs: []
flags: []
contracts: []
supersedes: null
---

# SPEC-031: Personality reading, reading card and Meet Hollis

## 1. Problem

Onboarding ends on a placeholder "Sitting" screen, so the first visit has no moment where Hollis learns anything about the person or where the person meets him. Prompt 7 of the founder's build brief (fast mode, 2026-12-09) asks for a short personality reading, a reading card about the person, and a "Meet Hollis" screen with a wave, right before the paywall. This spec replaces the Sitting placeholder (SPEC-030 SG-ONBOARD-009) with those three steps.

## 2. Goals and non-goals

- Goal: six warm, playful questions, one per screen, answered with big tappable cards; a rule-based reading card in Hollis's voice; a Meet screen with Hollis waving; then the paywall route.
- Goal: answers stay on the phone, in the encrypted DB, and are never lost on restart.
- Non-goal: sending answers to any service; health, body, food or Life Chapter questions; sharing the card off the phone (a later slice); the paywall itself (owned by W5).

## 3. Requirements (EARS)

- SG-ONBOARD-011 (ubiquitous) The app shall show the reading after naming as 6 questions, one per screen, each with 4 answers drawn as tappable cards of at least 44 pt.
- SG-ONBOARD-012 (event) When the user picks an answer, the app shall store it in the encrypted DB before showing the next question, so that a restart opens the first unanswered question.
- SG-ONBOARD-013 (ubiquitous) The reading progress shall be drawn as shell scutes that fill in, with no numerals, counts or percentages on screen.
- SG-ONBOARD-014 (ubiquitous) The reading card shall be computed on the phone by fixed rules from the stored answers only, with no network request and no fact that is not an answer.
- SG-ONBOARD-015 (ubiquitous) The questions and the card shall contain no health, body, weight, food, dose or Life Chapter content.
- SG-ONBOARD-016 (event) When the user finishes the Meet screen, the app shall mark onboarding complete and hand over to the paywall route.
- SG-ONBOARD-017 (state) While Reduce Motion is on, Hollis's figure shall hold still instead of waving or breathing.

## 4. Correctness properties

| ID  | Kind       | Statement                                                                                                                                                                                   | Validates      | Test                                              |
| --- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------- |
| P1  | invariant  | ∀ complete answer sets a: `readCard(a)` is defined, its kind is one of the 4 kinds, it equals `readCard(a)` again (pure), and each of its 2 notes is a (question, answer) pair present in a | SG-ONBOARD-014 | `features/onboarding/model/reading.test.ts`       |
| P2  | invariant  | ∀ answer sets: the kind has the highest tally; ties go to the tied kind picked in the later question                                                                                        | SG-ONBOARD-014 | `features/onboarding/model/reading.test.ts`       |
| P3  | round-trip | saving answers one by one and reloading yields the same answers and the same next question                                                                                                  | SG-ONBOARD-012 | `features/onboarding/ui/onboarding-flow.test.tsx` |

## 5. Acceptance criteria

| #   | Given              | When                                   | Then                                                             | Proven by |
| --- | ------------------ | -------------------------------------- | ---------------------------------------------------------------- | --------- |
| A1  | a named Hollis     | the user answers 6 questions           | the reading card shows a kind and lines built from those answers | RNTL      |
| A2  | 3 answers given    | the app restarts                       | question 4 opens; answers 1-3 are still stored                   | RNTL      |
| A3  | the card is shown  | the user continues to Meet and taps on | `onDone` fires and the route goes to `/paywall`                  | RNTL      |
| A4  | the copy catalogue | scanned                                | no banned, body, food or weight words; no exclamation marks      | unit      |

## 6. Design

### 6.1 Contracts and ports

No contract change. Answers live in `setting['reading']` as `{answers: Record<QuestionId, AnswerId>}`, zod-parsed on read (boundary `db`). Steps: `naming → reading → card → meet → done`; a saved legacy `sitting` step resumes at `reading`.

### 6.2 Rules

Each answer gives one point to one of 4 kinds (lamp, fern, heron, kettle). The kind is the highest tally; a tie goes to the tied kind picked in the later question, so tap order never matters (P2). The card shows the kind's title (Hollis's reading), two lines that each restate an answer the person picked to questions 1-5 (answers leaning to the kind first, then the earliest others), one "a bit of" line for the runner-up kind when it has at least 2 points, Hollis's one-line remark, and a plain record of the letter style from question 6. No line states a trait the person did not pick, and nothing promises behaviour: the letter style is stored for a later slice to use on the phone. Hollis's figure (`HollisFigure`, Skia paths + RN Animated springs) is a local stand-in until `shared/ui/hollis-3d` lands.

## 7. Complexity budget

Not a hot path. `readCard` is O(q) time and O(k) space for q = 6 questions and k = 4 kinds (a fixed-size tally record). Loading answers is one indexed `setting` read.

## 8. Privacy

Answers never leave the phone and are not logged. They are personal preferences, not health data.

## 9. Errors

A failed answer write keeps the person on the same question with their pick shown and the UNK-03 line (SG-ERR-025).

## 10. Review log

| Date       | Review | Outcome | Notes                                                                         |
| ---------- | ------ | ------- | ----------------------------------------------------------------------------- |
| 2026-12-09 | self   | draft   | Fast mode. Copy is a draft for the founder or staff writer (hollis-voice §6). |
