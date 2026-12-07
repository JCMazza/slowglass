---
name: spec-first
description: How to write, review and trace a Slowglass spec under Slowspec (`docs/engineering/SPEC-PROCESS.md`). It covers EARS requirements with stable `SG-AREA-NNN` IDs, correctness properties, acceptance criteria, the complexity budget (data structure, time and space, p95 on RefDevice-A, bench ID, breach plan), parity, privacy, errors, and tracing IDs into tests, commits and PRs. Use it before writing any feature code, when asked to "spec", "design", "plan" or "scope" a feature, when a task has no spec in `docs/specs/`, when reviewing or critiquing a spec, when adding a hot path, or when a test or commit needs requirement IDs. Code without a spec is not allowed here.
---

# Spec first

**No feature code without a spec.** The flow is spec, then review, then contracts and failing tests, then code, then evals, then merge (SPEC-PROCESS §4). The spec is the contract between parallel sessions: what the slice does, what it may fail with, what it costs, and how we will know it works.

## Step 0: find or claim the spec

1. Search `docs/specs/` (and SPEC-PROCESS §14's backlog) for an existing spec covering the work. If one exists, work from it and cite its IDs. Never edit an accepted spec's requirements inside a code PR; open `spec(NNN): amend ...`.
2. **Small change** (under a day, no frozen interface, no safety path, no budget): use the **mini-spec path**. Add 1-5 EARS lines with new IDs to the existing spec in the same PR as the code and its tests.
3. Otherwise start a new spec from `docs/specs/_TEMPLATE.md`. **O allocates `SPEC-NNN`**; until then, use the placeholder and ask O in the report. Name it `docs/specs/NNN-slug.md`. Split it into `NNN-slug/{spec,design,tasks}.md` past about 250 lines.

## Step 1: write it (every template section; `n/a - <reason>` if one truly doesn't apply)

Front matter: `id`, `title`, `status: draft`, `owner`, `reviewers` (add `human` for prompts or safety, migrations, paywall copy, native deps, rate limits, assets, or any paid service), `safety_critical`, `systems` (the only allowed subjects of "shall"), `areas`, `adrs`, `flags`, `contracts`.

**Requirements:** one EARS sentence per line, one "shall", observable, and numbers rather than adjectives. Tunable thresholds are config keys (`cfg.mem.rrfK`), not literals. Patterns and the lint regex are in `references/ears-and-tracing.md`.

**Properties:** for-all statements, each citing requirement IDs and each becoming at least one `test.prop` (invariant, differential, metamorphic, model-based, round-trip). Stateful code gets a model-based test.

**Acceptance criteria:** Given/When/Then rows, each naming the test, eval, Maestro flow or device check that proves it.

**Complexity budget:** one row per hot operation. See the next section and `references/complexity-budget.md`.

**The constitution sections** (each is checked by the critic):
- *Placement and parity:* where each flow runs and why. Off-device flows name their `DataRecipient`, consent purpose and retention, with an eval or bench number for parity.
- *Privacy:* every new field with its class (P0/P1/P2), where it's stored, whether it's in the backup, how forget and erase reach it, and retention. Logs are catalog events only.
- *Model-agnostic seam:* ports and capability flags read. No vendor model named outside config.
- *Errors:* every failure mapped to taxonomy `kind/code`, its retry or fallback, and the user-visible i18n key (plain, kind copy; see `hollis-voice`).
- *Safety:* the crisis path stays offline and outside error boundaries; nothing cuts a reply mid-stream.
- *Gamification hook:* `domain_event` names only, or `none` (see `slowglass-gentle-play`).
- *Rollout:* the kill switch, a forward-only migration, and a rollback plan.

## Step 2: the complexity budget

Each hot operation gets: **operation, when it runs, input bound (`n <= ...`), data structure and algorithm, time O(), space O(), p95 budget on RefDevice-A, resident memory, bench ID (`BENCH-AREA-NAME`), and what happens on breach** (a degrade path or an ADR trigger). Mark budgets UNVERIFIED until the device bench confirms them. Mirror each row into `docs/engineering/ALGORITHMS.md` in the same PR. In code, hot paths live in `src/hot/**` with JSDoc `@complexity` and `@bounds`.

## Step 3: review, then trace

- **Critic:** a fresh subagent with no implementation context reviews against the Definition of Ready (`references/ears-and-tracing.md`). Resolve every blocker, then O approves, then the founder if `human` is a reviewer.
- **Failing tests first:** one per requirement and per property, with titles that start with the IDs they prove: `test('SG-MEM-002 SPEC-011/P1 tombstoned facts are never returned', ...)`. Safety-critical specs (crisis 008, consent 014, erase 015, backup crypto 016, guardrails 023, connectivity 025) need tests written by a **different session** than the implementer.
- **Commits:** `Refs: SG-MEM-001, SPEC-011/P2` in the body. **PR titles:** `spec(NNN): ...`, `contracts: ...`, `feat(area): ... [SG-...]`, `fix(area): ... [SG-...]`.
- **Contract changes** (zod in `packages/contracts`, ports in `packages/core/src/ports`) go to O as a proposed diff, batched daily. Never edit frozen files.
- `spec-lint` and `spec-trace` run in `pnpm verify`. Untested IDs or unknown IDs fail the build once the spec leaves `draft`.

## Rules that catch people out

- If the spec is silent on something you need, stop and ask O, or open an amendment. **Don't invent behaviour.**
- If a requirement turns out wrong or a budget can't be met, amend the spec. Never quietly weaken a test or a threshold.
- Never mark a spec `verified` yourself.
- One behaviour per ID. If you wrote "and", consider splitting.

## Reference files

- `references/ears-and-tracing.md`: EARS patterns with Slowglass examples, the ID scheme and area codes, the lint regexes, the evidence types, the Definition of Ready and the Definition of Done.
- `references/complexity-budget.md`: how to fill the budget table, worked rows, the JSDoc tags, RefDevice-A and the measurement rules.
