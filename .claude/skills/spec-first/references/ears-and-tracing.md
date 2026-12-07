# EARS, IDs and tracing

From `docs/engineering/SPEC-PROCESS.md` §3, §6, §7, §9 and §12. Where they differ, SPEC-PROCESS wins.

## EARS patterns

| Tag | Template | Example |
|---|---|---|
| ubiquitous | The `<system>` shall `<response>`. | SG-PRIV-001 The app shall not include P2 data in any log record, notification text, widget snapshot or URL. |
| state | While `<precondition>`, the `<system>` shall `<response>`. | SG-MEM-003 While off-the-record is on, the Notebook shall not write episodes, utterances or Field Notes. |
| event | When `<trigger>`, the `<system>` shall `<response>`. | SG-NOTIFY-004 When a dose is logged, the Planner shall cancel any pending Shot Day reminder for that cycle within 2 s. |
| unwanted | If `<trigger>`, then the `<system>` shall `<response>`. | SG-MEM-002 If a fact matches a tombstone, then the Notebook shall neither store nor return it. |
| optional | Where `<feature>`, the `<system>` shall `<response>`. | SG-MEM-004 Where no on-device embedder is available, the Brain shall rank memories with full-text, recency and pin signals only. |
| complex | Combine clauses in the order **Where, While, When/If**, then "the system shall". | SG-CHAT-007 While a reply is streaming, when the upstream model fails after the first token, the relay shall continue the reply on the next chain entry inside the same response without a `replace` frame. |

Style: the subject comes from `systems:` (never "the user shall"); prefer If/Then over negations; numbers go in the sentence or the budget table; one behaviour per ID.

Line format and lint regexes (`scripts/spec-lint.ts`):

```ts
const REQ_LINE = /^- (SG-[A-Z]+-\d{3}) \((ubiquitous|state|event|unwanted|optional|complex)\) (.+)$/u;
const EARS = /^(?:Where .+?, )?(?:While .+?, )?(?:[Ww]hen .+?, |[Ii]f .+?, then )?[Tt]he [A-Za-z][\w -]* shall (?:not )?.+\.$/u;
```

## IDs

- `SPEC-NNN`: allocated by O, never reused.
- Requirements: `SG-<AREA>-NNN`, stable forever. A superseding spec gets new IDs; old ones are marked `retired`.
- Properties: `P<n>`, cited outside the spec as `SPEC-012/P2`.
- Benches: `BENCH-<AREA>-<NAME>`. Evals: `EVAL-<suite>`. Maestro: `.maestro/flows/<area>-<name>.yaml`.
- Areas: CHAT, MODEL, RELAY, LIMIT, SAFE, MEM, STORE, BACKUP, PRIV, CONSENT, NOTIFY, RITUAL, PATTERN, ERRAND, ONBOARD, BILL, RIG, UI, OBS, GAME (gamification), privacy sub-areas (CNS, AGE, AID, POL, SET, LED, EXP, ERS, BAK, TEL, RPT, CRS, LBL), SPEC-023 (GRD, MED, INJ, GPF), SPEC-025 (NET, ERR). A new area code is registered by O.

## Evidence types

| Evidence | Proves | Lives in |
|---|---|---|
| Unit test | one requirement | `*.test.ts` next to the code |
| Property test | a property | `*.test.ts` with `test.prop` (fast-check) |
| Bench | a budget (relative in CI, absolute on device) | `*.bench.ts`; the device bench screen |
| Eval | model behaviour | `evals/` suites |
| Maestro flow | an end-to-end path | `.maestro/flows/` |
| Device check | what CI can't see | manual checklist in `docs/perf/` or `docs/qa/` |

## Tracing

- Test titles start with the IDs they prove.
- Commit bodies: `Refs: SG-MEM-001, SPEC-011/P2`.
- `spec-trace` collects declared IDs from `docs/specs/**/*.md` and cited IDs from tests, `evals/**` and `.maestro/**`. It fails on declared-but-untested (once past `draft`) and on cited-but-undeclared IDs. `--strict` (for `verified`) also needs every property in a `test.prop`, every bench ID in a `*.bench.ts`, and no unchecked task boxes.

## Definition of Ready (spec may move to `accepted`)

- [ ] `spec-lint` green; every section filled or `n/a` with a reason.
- [ ] Every requirement is EARS, observable, with at least one planned evidence item.
- [ ] Complexity budget rows exist for every hot operation.
- [ ] Parity argument and privacy table complete; consent purposes named for off-device flows.
- [ ] Error table complete against the taxonomy; new codes proposed to O.
- [ ] Contract and port changes written as a diff for O.
- [ ] Critic findings resolved; O approved; founder approved if a human trigger applies.

## Definition of Done (a slice may merge)

1. `pnpm verify` green locally and in CI (types, lint, depcruise, Knip, unit, property, `spec-lint`, `spec-trace`).
2. Every claimed requirement ID has a passing test citing it.
3. Every claimed property has a passing `test.prop`; stateful code has a model-based test.
4. Hot-path changes: bench within 15% of baseline on the gating runner; device p95 within budget before `verified`; ALGORITHMS.md updated.
5. No new `try/catch` outside boundaries; every new error code is in the taxonomy and policy tables.
6. Privacy canary and deletion-coverage tests pass; no P2 in logs; consent wired for new off-device flows.
7. UI: RNTL tests, `testID`s, accessibility labels, `toBeAccessible`; Maestro updated if a critical path changed.
8. Model, prompt or route changes: eval smoke green, no suite down more than 3 points, safety at 100%, eval lock updated.
9. Risky behaviour sits behind a kill switch.
10. Native changes are smoke-tested on an Android device and an iPhone (founder-run where it needs paid builds).
11. The spec's tasks are checked off and its status updated.
