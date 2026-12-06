---
id: SPEC-NNN
title: <short noun phrase>
status: draft            # draft | proposed | accepted | implementing | verified | superseded-by:SPEC-NNN
owner: W?                # owning workstream session
reviewers: [O]           # add `human` if: prompts/safety, migrations, paywall copy, native deps, rate limits, assets, paid service
safety_critical: false   # true ⇒ tests written by a different session than the implementer (SPEC-PROCESS §5)
systems: [app]           # names allowed as the subject of "shall" (app, relay, Brain, Notebook, Planner, Router, …)
areas: [MEM]             # requirement ID areas used in this spec
adrs: []                 # e.g. [ADR-0007]
flags: []                # kill switches / feature flags
contracts: []            # zod schemas or ports added/changed (proposed to O as a diff)
supersedes: null
---

# SPEC-NNN: <title>

<!-- Target ≤ 250 lines. Every section is required; write `n/a — <reason>` if it truly does not apply.
     Process: docs/engineering/SPEC-PROCESS.md. Standards: docs/engineering/STANDARDS.md. -->

## 1. Problem

<!-- 2–4 sentences: what is wrong or missing, for whom, and why now. Link the concept doc section if relevant. -->

## 2. Goals and non-goals

- Goal:
- Non-goal:

## 3. Requirements (EARS)

<!-- One line each: `- ID (pattern) sentence.` Patterns: ubiquitous | state | event | unwanted | optional | complex.
     Order of clauses: Where → While → When/If → the <system> shall <response>. One "shall" per line. Numbers, not adjectives. -->

- SG-AREA-001 (event) When <trigger>, the <system> shall <response>.
- SG-AREA-002 (unwanted) If <trigger>, then the <system> shall <response>.
- SG-AREA-003 (state) While <precondition>, the <system> shall <response>.

## 4. Correctness properties

<!-- ∀-statements. Each cites requirements and becomes ≥ 1 `test.prop`. Kinds: invariant | differential | metamorphic | model-based | round-trip. -->

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | invariant | ∀ … : … | SG-AREA-002 | `path/to/x.test.ts` |
| P2 | differential | fast(x) = oracle(x) for all x within bounds | SG-AREA-001 | |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | | | | unit / prop / Maestro flow / eval / device check |

## 6. Design

### 6.1 Contracts and ports

<!-- zod schema names (packages/contracts), ports used or changed (packages/core/src/ports). Paste the proposed diff for O. -->

```ts
// proposed contract / port excerpt
```

### 6.2 State machine

<!-- For stateful features. The code's transition() switch must be exhaustive over this table. -->

| State | Event | Guard | Next state | Side effect |
|---|---|---|---|---|

### 6.3 Sequence

<!-- Short numbered steps or an ASCII sequence. Mark which steps are on device, on the relay, or at a provider. -->

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|

## 7. Complexity budget (RefDevice-A, p95)

<!-- One row per hot operation. Budgets stay UNVERIFIED until the on-device bench confirms them. Mirror rows in docs/engineering/ALGORITHMS.md. -->

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| | | n ≤ | O() | O() | ms | KB | BENCH-AREA-NAME | degrade to … / ADR trigger |

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence (eval or bench + threshold) | DataRecipient + consent purpose + retention |
|---|---|---|---|---|
| | device / relay / provider | | | n/a (on device) |

## 9. Privacy

| Field / artefact | Class (P0/P1/P2) | Stored where | In backup? | Reached by "forget" / "erase everything"? | Retention |
|---|---|---|---|---|---|

- Logs: the catalog events this feature adds (names and attribute types only; no P2):
- Notification, widget or URL exposure: none / describe the content-free text:

## 10. Model-agnostic seam

- Ports and capability flags read:
- New capability flags proposed (contract change):
- Confirmation: this spec names no vendor model outside config entries. ☐
- Eval suites affected:

## 11. Errors

<!-- Every failure → taxonomy kind/code. Retry and fallback come from the policy tables; don't restate them unless overriding. -->

| Failure | kind / code | Retry / fallback | User-visible state (i18n key) | Logged as |
|---|---|---|---|---|
| | storage / Busy | retry ×3 jittered | none | `error{kind,code}` |

## 12. Safety and humane limits

- Crisis path affected? How it stays offline and outside error boundaries:
- Can anything in this spec cut a reply mid-stream? (must be "no", with the reason):
- Errand tier (T0–T3), if any:

## 13. Gamification hook

- `domain_event` types emitted (names and payload schema only), or `none`:

## 14. Rollout and kill switch

- Flag / kill switch:
- Migration (forward-only, additive if shipped by OTA):
- Rollback plan:

## 15. Tasks

<!-- Waves of tasks; each cites requirement and property IDs. Agents tick boxes as they finish. -->

### Wave 1 (parallel)
- [ ] Contracts diff to O [SG-AREA-001]
- [ ] Failing tests for SG-AREA-001..003, P1, P2
- [ ] Bench BENCH-AREA-NAME with baseline

### Wave 2
- [ ] Implementation [SG-AREA-001, P2]

## 16. Open questions and UNVERIFIED items

- 

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| | spec critic | | |
| | O | | |
