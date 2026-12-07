# Slowglass spec-driven development ("Slowspec")

Status: **proposed** (2026-12-06). Owner: O. Template: [`docs/specs/_TEMPLATE.md`](../specs/_TEMPLATE.md). Related: [STANDARDS.md](./STANDARDS.md), [ALGORITHMS.md](./ALGORITHMS.md).

Slowspec borrows from free, verifiable sources and adds no paid tools:
- **GitHub Spec Kit** (MIT, v1.4.8): a constitution plus numbered spec folders and a spec → plan → tasks split. Optional locally (`/speckit-specify` in Claude Code); CI checks only our files. https://github.com/github/spec-kit
- **Kiro's spec format** (not the IDE): EARS requirements plus numbered *correctness properties* that cite requirement IDs and become property-based tests. https://kiro.dev/docs/specs/feature-specs/ · https://kiro.dev/blog/property-based-testing/
- **EARS** (Mavin et al., RE'09): five requirement patterns. https://alistairmavin.com/ears/
- **MADR 4.0 minimal** for ADRs, with a "Confirmation" section that names the CI check. https://adr.github.io/madr/

These facts come from `docs/research/06-raw-spec-dsa.md` Part A (checked 2026-12-06 via Context7 and search extracts).

---

## 1. Why specs first, here

- Six parallel agent sessions edit one repo. A spec is the contract between them: what the slice does, what it may fail with, what it costs, and how we will know it works.
- The founder's requirements (local-first parity, consent, free-first, model-agnostic, humane limits, quality) are easy to lose in code review. Each spec has a fixed section for each one, so they are checked before any code exists.
- Specs make agent output **checkable by script**: requirement IDs are traced to tests, properties to `test.prop`, and budgets to benches.

---

## 2. Constitution

Every spec is reviewed against these articles. O owns them. Changing one needs an ADR and the founder's approval. (O may move this section to `docs/specs/CONSTITUTION.md`.)

1. **Local-first with parity.** Data stays on the device unless keeping it local would make Hollis measurably dumber, slower or less safe. A spec that moves anything off the device states the quality it would lose locally, with an eval or bench number. A spec that moves something *onto* the device shows parity the same way.
2. **Hollis finishes his thought.** No limiter, quota, breaker or error path may cut a reply mid-stream. Limits apply at session admission, with a bounded in-session grace; tool steps ride a turn lease; breaker levels never change a running session's model.
3. **Safety is never paywalled, metered or network-dependent.** The crisis pre-screen and crisis card work offline and outside every error boundary.
4. **Model-agnostic.** No spec names a vendor model outside an adapter or a config entry. Budgets come from capability descriptors. Swaps are eval-gated.
5. **Consent before data leaves.** Every off-device flow names its `DataRecipient`, its consent purpose and its retention.
6. **Errors are values.** Pure code returns `Result<T, E>` with `E` from the taxonomy. `try/catch` only at boundaries.
7. **Complexity is declared.** Every hot path states its input bound, time and space complexity, and a p95 budget on RefDevice-A.
8. **Free-first.** A spec that adds a paid service or tool must say why no free option works, and it needs the founder's approval.
9. **Specs come before code.** A spec PR merges before, or together with, its first code PR.

---

## 3. Layout, numbering and IDs

```
docs/specs/
  _TEMPLATE.md
  NNN-slug.md                 # one file per spec (most specs)
  NNN-slug/                   # only when a spec outgrows ~250 lines:
    spec.md  design.md  tasks.md
docs/adr/NNNN-slug.md         # MADR minimal. Specs link ADRs; ADRs never link tasks
contracts/__snapshots__/      # z.toJSONSchema snapshots: the machine-readable half of each spec
```

- **Spec numbers** (`SPEC-NNN`) are allocated by O in the PR that opens the draft, and are never reused.
- **Requirement IDs** are `SG-<AREA>-NNN`, stable forever. A superseding spec gets new IDs; old ones are marked `retired`, never renumbered.
- **Property IDs** are `P<n>` scoped to the spec and written `SPEC-012/P2` when cited outside it.
- **Bench IDs** are `BENCH-<AREA>-<NAME>`; **eval suite IDs** are `EVAL-<suite>`; Maestro flows are `.maestro/flows/<area>-<name>.yaml`.

Area codes: `CORE` (SPEC-001), `CHAT`, `MODEL`, `RELAY`, `LIMIT`, `SAFE`, `MEM`, `STORE`, `BACKUP`, `PRIV`, `CONSENT`, `NOTIFY`, `RITUAL`, `PATTERN`, `ERRAND`, `ONBOARD`, `BILL`, `RIG`, `UI`, `OBS`, `GAME` (reserved for the separate gamification spec), plus the privacy spec's sub-areas `CNS`, `AGE`, `AID`, `POL`, `SET`, `LED`, `EXP`, `ERS`, `BAK`, `TEL`, `RPT`, `CRS`, `LBL`. Registered for SPEC-023: `GRD` (grounding and output validation), `MED` (health information and the Reference Shelf), `INJ` (injection and memory poisoning), `GPF` (guard profiles and evals). Registered for SPEC-025: `NET` (connectivity, outbox, streams and continuation), `ERR` (friendly errors, never losing typed text, accessibility of error states).

---

## 4. Lifecycle

```
draft ──► proposed ──► accepted ──► implementing ──► verified ──► (superseded)
 spec PR    review       merged      contracts PR → tests (red) → code PRs → eval → merge
```

| Stage | What happens | Who | Gate to leave the stage |
|---|---|---|---|
| **1. Spec** (`draft`) | Owning session writes `docs/specs/NNN-slug.md` from the template in a spec-only PR titled `spec(NNN): …` | Spec author | `spec-lint` green: front matter valid; every requirement matches EARS; IDs unique; all template sections present (or marked `n/a` with a reason) |
| **2. Review** (`proposed`) | Independent critique, then O review, then human review if a trigger applies | Spec critic subagent, O, founder | Critic checklist (§6) has no open blocker; O approves; founder approves if `reviewers` includes `human` |
| **3. Contracts and tests** (`accepted`) | O lands contract changes in **one batched `contracts:` PR per day** (zod schemas, port changes from every stream that day). The owning session writes **failing** tests: one per requirement and per property, benches with budgets, eval cases | O; test author | Tests compile, fail for the right reason, and `spec-trace` sees every ID |
| **4. Code** (`implementing`) | Small PRs on `ws/<id>-<slice>`; each cites requirement IDs in its title or body | Implementer | CI green; PR checklist ([STANDARDS §17](./STANDARDS.md#17-pull-request-checklist)) complete |
| **5. Eval** | Behavioural evals for any prompt, model, route or safety change; device bench for hot paths | Eval runner (W6), O | Eval thresholds met; device p95 within budget (or a recorded exception) |
| **6. Merge and verify** (`verified`) | O merges in order, runs `pnpm verify` and Maestro, then flips status | O | `spec-trace --strict` green; all tasks checked; bench results recorded in `docs/perf/` |
| `superseded` | A new spec replaces this one | O | Old IDs listed as retired in the new spec |

Rules:
- An **accepted** spec's requirements are never edited inside a code PR. Open a `spec(NNN): amend …` PR instead. Typos and clarifications that change no behaviour may be fixed in place.
- A code PR may land in the same PR as its spec only for a **mini-spec** (§10).
- If implementation shows a requirement is wrong or a budget can't be met, stop and amend the spec. Don't quietly weaken a test.

---

## 5. Roles for agent sessions

| Role | Who | Owns | May not |
|---|---|---|---|
| **Founder** (human reviewer) | the user | Approval of specs with human triggers: prompts and safety, migrations, paywall copy, the native-dependency list, rate-limit numbers, asset batches, any paid service | — |
| **O** (orchestrator) | the orchestrator session | Constitution, numbering, contracts and ports, eval lock, merge order, `verified` status | Implement feature code in a stream's paths |
| **Spec author** | owning workstream session (W1–W6) | The spec text, `tasks.md` waves | Edit contracts directly (propose a diff to O) |
| **Spec critic** | a fresh subagent with no implementation context | A written critique against §6 | Approve its own spec |
| **Test author** | owning session; for **safety-critical specs** a *different* session or subagent from the implementer | Failing tests, properties, benches, eval cases | Change acceptance criteria |
| **Implementer** | owning session | Code in owned paths | Edit test assertions or thresholds to make them pass; change a spec's requirements |
| **Eval runner** | W6 | promptfoo suites, `gate.ts`, eval-lock proposals, device bench runs | Lower a threshold without an ADR |
| **Code reviewer** | a fresh subagent per PR (e.g. `/code-review`) | Findings against STANDARDS | Merge |

**Safety-critical specs** (separation of duties required: a different session writes the tests): crisis layers, consent and disclosure, erase, backup cryptography. Rate limits, breakers, age gate and export still get the full lifecycle and founder review, but the implementer may write their tests until Dec 18 (§14).

Agent instructions (proposed for CLAUDE.md, which O owns):
- Read the constitution and your spec before coding. Cite IDs in commit bodies: `Refs: SG-MEM-001, SPEC-011/P2`.
- If the spec is silent on something you need, stop and ask O, or open an amendment. Don't invent behaviour.
- Never mark a spec `verified` yourself.

---

## 6. Writing requirements (EARS)

Every requirement is one sentence in one of five EARS patterns, with a stable ID, one "shall", and something a test can observe.

| Pattern | Template | Slowglass example |
|---|---|---|
| Ubiquitous | The `<system>` shall `<response>`. | SG-PRIV-001 The app shall not include P2 data in any log record, notification text, widget snapshot or URL. |
| State-driven | While `<precondition>`, the `<system>` shall `<response>`. | SG-MEM-003 While off-the-record is on, the Notebook shall not write episodes, utterances or Field Notes. |
| Event-driven | When `<trigger>`, the `<system>` shall `<response>`. | SG-NOTIFY-004 When a dose is logged, the Planner shall cancel any pending Shot Day reminder for that cycle within 2 s. |
| Unwanted behaviour | If `<trigger>`, then the `<system>` shall `<response>`. | SG-MEM-002 If a fact matches a tombstone, then the Notebook shall neither store nor return it. |
| Optional feature | Where `<feature>`, the `<system>` shall `<response>`. | SG-MEM-004 Where no on-device embedder is available, the Brain shall rank memories with full-text, recency and pin signals only. |

Combine clauses in this order only: **Where → While → When/If → the system shall**. Example: *SG-CHAT-007 While a reply is streaming, when the upstream model fails after the first token, the relay shall continue the reply on the next chain entry inside the same response without a `replace` frame.* (06 §5.5 is normative: `replace` follows only a refusal or an output-safety intervention.)

Style rules:
- `<system>` comes from the spec's declared `systems:` list (`app`, `relay`, `Brain`, `Notebook`, `Planner`, `Router`, …). No "the user shall".
- Prefer the If/Then pattern over negations of other patterns.
- Numbers (latency, counts, sizes) go in the requirement or the budget table, never "fast" or "quickly".
- One behaviour per ID. If you write "and", consider splitting.
- Numeric thresholds that will be tuned (fusion weights, similarity cut-offs) are named config keys, cited as `cfg.mem.rrfK`, not literals.

`spec-lint` regex (one line per requirement, after the ID and pattern tag):

```ts
// scripts/spec-lint.ts (excerpt)
const EARS = /^(?:Where .+?, )?(?:While .+?, )?(?:[Ww]hen .+?, |[Ii]f .+?, then )?[Tt]he [A-Za-z][\w -]* shall (?:not )?.+\.$/u;
const REQ_LINE = /^- (SG-[A-Z]+-\d{3}) \((ubiquitous|state|event|unwanted|optional|complex)\) (.+)$/u;
```

---

## 7. Properties, acceptance criteria and evidence

**Correctness properties** state what must hold for *all* inputs. Each cites the requirements it validates and becomes at least one `test.prop` (fast-check). Kinds we use (examples in [ALGORITHMS.md](./ALGORITHMS.md)):
- **Invariant:** `∀ store, query: result ∩ tombstoned = ∅`.
- **Differential:** the fast algorithm equals a slow, obviously-correct oracle (Aho–Corasick vs `indexOf`; heap top-k vs full sort).
- **Metamorphic:** a related input changes the output predictably (bigger token budget ⇒ packed value never decreases).
- **Model-based:** random command sequences against a simple model (`fc.commands` + `fc.modelRun`) for stateful code: outbox, notebook, notification reconcile, rate limiter.
- **Round-trip:** `decode(encode(x)) = x` (backup format, SSE events, migrations).

**Acceptance criteria** are Given/When/Then scenarios for behaviour a person would recognise. Each names the test that proves it.

| Evidence type | Proves | Lives in |
|---|---|---|
| Unit test | a single requirement | `*.test.ts` next to the code |
| Property test | a property | `*.test.ts` using `test.prop` |
| Bench | a budget (relative in CI, absolute on device) | `*.bench.ts`; device bench screen |
| Eval | model behaviour (safety, memory, persona, repetition) | `evals/` suites |
| Maestro flow | an end-to-end user path | `.maestro/flows/` |
| Device check | platform behaviour CI can't see (notifications, keychain, force-stop) | manual checklist in `docs/perf/` or `docs/qa/` |

Test titles start with the IDs they prove: `test('SG-MEM-002 SPEC-011/P1 tombstones are never returned', …)`.

---

## 8. Required spec sections beyond requirements

The template has a section for each. The critic checks each one.

**Complexity budget.** Each hot operation in the spec gets one row: operation, input bound (`n ≤ …`), data structure and algorithm, time, space, p95 budget on RefDevice-A, resident memory, bench ID, and *what happens on breach* (degrade path or ADR trigger). Budgets are targets until the device bench confirms them; mark them UNVERIFIED until then. Anything that appears in the summary table of [ALGORITHMS.md](./ALGORITHMS.md) must be updated there in the same PR.

**Local vs cloud placement and parity.** For each data flow: where it runs, why, and the evidence of parity (eval name and threshold, or bench). If something runs in the cloud, name the `DataRecipient`, consent purpose and retention.

**Privacy.** A table of every new field with its data class (P0/P1/P2), where it is stored, whether it is in the backup, how "forget" and "erase everything" reach it, and its retention.

**Model-agnostic seam.** Which ports and capability flags the feature reads. Confirm it names no vendor model. List any new capability flag (a contract change to O).

**Error table.** Every failure mapped to a taxonomy `kind/code`, its retry/fallback behaviour (from the policy tables), and the user-visible state (an i18n key in Hollis's voice).

**State machine.** For stateful features: states, events, guards and transitions as a table. The code's `transition()` switch is exhaustive over it.

**Gamification hook.** Which `domain_event` types the feature emits, if any. No gamification design.

---

## 9. Definition of Ready and Definition of Done

**Definition of Ready** (a spec may move to `accepted`):
- [ ] `spec-lint` green; every template section filled or `n/a` with a reason.
- [ ] Every requirement is EARS, observable and has at least one planned evidence item.
- [ ] Complexity budget rows exist for every hot operation.
- [ ] Parity argument and privacy table complete; consent purposes named for off-device flows.
- [ ] Error table complete against the taxonomy; new codes proposed to O.
- [ ] Contract and port changes written as a diff for O.
- [ ] Critic findings resolved; O approved; founder approved if a human trigger applies.

<a id="9-definition-of-done"></a>
**Definition of Done** (a slice may merge; a spec may become `verified` when all its slices are done):
1. `pnpm verify` is green locally and in CI (types, lint, depcruise, Knip, unit, property, `spec-lint`, `spec-trace`).
2. Every requirement ID the PR claims has a passing test whose title cites it.
3. Every property the PR claims has a passing `test.prop`, and stateful code has a model-based test.
4. Hot-path changes: bench within 15% of baseline on the gating (self-hosted) runner; device p95 within budget before the spec is `verified`; ALGORITHMS.md updated.
5. Errors: no new `try/catch` outside boundaries; every new code is in the taxonomy and the policy tables.
6. Privacy: privacy canary and deletion-coverage tests pass; no P2 in logs; consent purpose wired for new off-device flows.
7. UI: RNTL tests, `testID`s, accessibility labels, `toBeAccessible` on new screens; Maestro updated if a critical path changed.
8. Model, prompt or route changes: eval smoke green, full eval with no suite down more than 3 points, safety 100%, cost delta noted, eval lock updated.
9. Risky behaviour sits behind a kill switch (signed static JSON from our Worker).
10. Native changes: smoke-tested on one physical Android device and one iPhone (EAS build or TestFlight).
11. The spec's `tasks` are checked off and its status is updated.

---

## 10. Small changes: the mini-spec path

For a bug fix or a change under one day that touches no frozen interface, no safety path and no budget:
- The PR description carries 1–5 EARS lines with **new IDs added to an existing spec**, plus the tests that prove them.
- The same PR appends those lines to the spec's requirements (this is the one case where spec and code land together).
- If the change touches a safety-critical spec, use the full path.

---

## 11. Model and prompt swaps (the eval gate)

"Easy adapter" means adding a model is cheap. *Switching* Hollis to it stays deliberate:

1. The adapter passes the **conformance kit** (recorded streams: text, parallel tool calls, refusal, mid-stream overload, length cut, vision, abort). No network.
2. A `PromptProfile` for the model family exists and passes the packing properties with the model's own token estimator.
3. `evals:full` meets every threshold with the new `(modelKey, promptProfileVersion)` pair, including persona continuity against the current model's voice, latency (TTFT p95) and cost per turn.
4. O adds the pair to `evals/eval-lock.json`. CI fails if any route names a pair that isn't listed; remote config can only choose among listed pairs.
5. Rollout: 5% → 25% → 100% of **new sessions**.
6. A swap on a persona route triggers the **Same Friend Pledge**: 14 days' notice and a 90-day pin of the old version.

---

## 12. Tooling (free, in-repo)

```ts
// scripts/spec-trace.ts (sketch, ~120 lines). O(total bytes scanned): one regex pass per file.
const REQ = /\bSG-[A-Z]+-\d{3}\b/gu;
const PROP = /\bSPEC-\d{3}\/P\d+\b/gu;
const declared = collect('docs/specs/**/*.md', REQ);                        // Map<id, specFile>
const cited = collect(['**/*.{test,bench}.{ts,tsx}', 'evals/**', '.maestro/**'], REQ);
const untested = [...declared.keys()].filter((id) => !cited.has(id) && statusOf(declared.get(id)) !== 'draft');
const unknown = [...cited.keys()].filter((id) => !declared.has(id));
// --strict (for `verified` specs): also require every PROP in a test.prop, every budget row's BENCH id in a *.bench.ts,
// and no unchecked task boxes.
exitWith(untested, unknown);
```

- `spec-lint`: front matter schema (zod), EARS regex, unique IDs, required headings, ≤ 250 lines per file (beyond that, split into a folder). **Exception:** SPEC-023 and SPEC-025 may exceed 250 lines as single files until O splits them into `023-guardrails-and-grounding/{spec,design,tasks}.md` and `025-connectivity-and-errors/{spec,design,catalogue}.md`. Either form passes the lint.
- Both scripts run in `pnpm verify` and in CI on `ubuntu-slim` (cheap minutes on the free plan).
- PR titles: `spec(NNN): …`, `contracts: …`, `feat(area): … [SG-…]`, `fix(area): … [SG-…]`.

---

## 13. ADRs

- Use MADR 4.0 minimal: title; Context and Problem Statement; Considered Options; Decision Outcome with Consequences and **Confirmation** (the CI check or bench that enforces it).
- Write an ADR when a decision outlives one spec: a library choice, a port change, a budget exception, a constitution change.
- Planned: ADR-0007 Errors as values; ADR-0008 Module boundaries; ADR-0009 RefDevice-A; ADR-0010 Storage driver (expo-sqlite + SQLCipher; op-sqlite as an adapter); ADR-0011 Relay on Cloudflare Workers; ADR-0012 Hollis rig on Skia (Rive removed).

---

## 14. Initial spec backlog

Written before code, in roughly this order. "H" marks specs that need the founder's review. Owners follow the canonical tree in 06 §11.1 (generated by `scripts/gen-ownership.ts`).

**Dated v1 schedule (the lifecycle above is compressed until the Dec 18 iOS candidate):**
- **By Dec 8 (M0):** "lite" specs (requirements, error table, budget rows only) for the build #1 slices: SPEC-001, 003, 005, 006, 008, 009, 014. O reviews them in one pass; the founder reviews 006, 008, 009 and 014.
- **Dec 9–18:** for non-safety-critical specs, spec and code may land in the same PR (the mini-spec rule widened); design.md and tasks.md may follow. Contract changes are batched into one O PR per day.
- **Separate test author** is required only for the safety-critical specs: crisis (008), consent/disclosure (014), erase (015), backup crypto (016), guardrails and grounding (023) and connectivity and errors (025).
- **After Dec 18:** the full lifecycle applies, and every lite spec is completed before its spec is marked `verified`.

| Spec | Title | Owner | H |
|---|---|---|---|
| SPEC-001 | Result type, error taxonomy and policy tables | O | |
| SPEC-002 | Module boundaries and the adapter conformance-kit pattern | O | |
| SPEC-003 | `ModelProvider` port, capability descriptors and normalized events | O + W3 | |
| SPEC-004 | Router, fallback chain, retry policy and circuit breakers | W3 | |
| SPEC-005 | Relay turn protocol (SSE), stream normalization and resume | W3 | |
| SPEC-006 | Install identity, attestation, per-install limits, leases and session grace | W5 | H |
| SPEC-007 | Global spend breaker, tier pools and degradation levels | W5 | H |
| SPEC-008 | Crisis layers (L0 lexical on device and relay, L2 classifier) | W3 | H |
| SPEC-009 | Encrypted storage, key vault and migrations | W2 | H |
| SPEC-010 | Memory schema and bitemporal Field Notes | W2 | H |
| SPEC-011 | Memory retrieval ranking (hybrid) and embeddings | W2 | |
| SPEC-012 | Prompt planning, context packing and prompt profiles | W3 | H |
| SPEC-013 | Anti-repetition (avoid list and detection) | W3 | H |
| SPEC-014 | Privacy and consent (ledger, data recipients, AI disclosure, age, reports, labels; `docs/specs/privacy-and-consent.md`) | W6 (ledger) / W4 (screens) | H |
| SPEC-015 | Forget, topic wipe, export and erase everything | W2/W4 | H |
| SPEC-016 | Backup format (`.sgk`), targets and key escrow | W2 | H |
| SPEC-017 | Proactive planner, generate-on-open and local notifications | W5 | |
| SPEC-018 | Outbox and offline sends | W2 (repository) / W4 (lane policy) | |
| SPEC-019 | Streaming letter render | W4 | |
| SPEC-020 | Shot-cycle pattern detection ("Hollis noticed") | W2 | H |
| SPEC-021 | Hollis rig runtime (Skia + Reanimated) | W1 | |
| SPEC-022 | Logging, diagnostics and consent-gated telemetry | O | |
| SPEC-023 | Grounding, anti-hallucination and layered guardrails (`docs/specs/guardrails-and-grounding.md`; areas GRD, MED, INJ, GPF). **Safety-critical** | W3 (guard, profiles, persona rules) / W2 (memory gate, receipts) / W4 (letter UI) / W6 (evals, Reference Shelf build) | H (+ clinician reviewer for shelf cards) |
| SPEC-025 | Connectivity resilience and friendly error UX (`docs/specs/connectivity-and-errors.md`; areas NET, ERR). **Safety-critical** | W4 (turn machine, composer, copy) / W3 (relay checkpoints, continuation) / W2 (DDL) / W6 (copy lint, Maestro) | H |

The gamification spec is produced separately. It will consume `domain_event` and `ext_state` (SPEC-010) and gets its own numbers in the `GAME` area.
