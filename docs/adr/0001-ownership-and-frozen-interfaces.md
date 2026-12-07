# ADR-0001: Exclusive path ownership and frozen interfaces

- Status: accepted (M0, 2026-12-07)
- Deciders: O; founder (plan amendment A9)
- Related: 06 §11.1–§11.4, `scripts/ownership.ts`, `docs/engineering/OWNERSHIP.md`

## Context and Problem Statement

Six workstream sessions (W1–W6) and the orchestrator (O) build Slowglass in parallel from one repo. Two sessions editing the same file, or a stream quietly changing a shared contract, would break merges and the other streams' assumptions. We need one answer to "who may edit this path?" that tools can enforce.

## Considered Options

1. A hand-written ownership table in a doc, enforced by review.
2. GitHub CODEOWNERS with required reviews (needs GitHub Pro on a private repo).
3. **One data file (`scripts/ownership.ts`) that generates the ownership table and the lint globs, plus a list of frozen interfaces that only O changes.**

## Decision Outcome

Chosen option 3.

- `scripts/ownership.ts` holds the canonical tree (06 §11.1), each glob's owner and whether it is frozen. `scripts/gen-ownership.ts` writes `docs/engineering/OWNERSHIP.md` and the boundary element lists from it.
- **Frozen interfaces** (06 §11.3) change only through O, as a proposed diff: `packages/contracts/**`, `packages/core/src/{result,errors,ports,testing}`, root configs, the lockfile and every `package.json`, `app.config.ts`, `eas.json`, routes, the composition roots, relay core/config/wrangler, `ci.yml`, `CLAUDE.md`, `specs/constitution.md`, ADRs 0001–0012 and generated files.
- Contract changes land in **one batched `contracts:` PR per day** (SPEC-PROCESS §4).
- Every owned path got a typed stub in M0, so streams start from compiling code.
- Merges follow the order in 06 §11.4.

### Consequences

- Good: ownership is checkable, and the table cannot drift from the lint globs.
- Good: no paid GitHub feature is needed.
- Bad: O is a bottleneck for contract changes. The daily batch bounds the wait to one day.
- Neutral: paths outside every glob have no owner; O assigns them when they first matter.

### Confirmation

- `pnpm gen:check` (in `verify:static` and CI) fails if `OWNERSHIP.md` or the generated globs drift from `scripts/ownership.ts`.
- ESLint boundaries and dependency-cruiser use the generated element lists.
- The merge guard (`docs/engineering/MERGE-GUARD.md`) routes every merge through `pnpm ship`.
