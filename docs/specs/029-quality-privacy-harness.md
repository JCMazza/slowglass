---
id: SPEC-029                # next free number on 2026-12-07 (027/028 are drafts); O confirms
title: Eval harness and gate, privacy inventory and store labels, legal site (W6-S1, lite)
status: proposed
owner: W6
reviewers: [O, human]       # human: crisis-protocol page, policy wording (counsel), gate thresholds
safety_critical: false      # test and compliance infrastructure; the safety *cases* come from a separate author (PR #5)
systems: [eval harness, eval gate, label generator, web build]
areas: [GPF, PRIV]          # GPF-1xx extends SPEC-023 §3.4 (guard profiles and evals); PRIV is registered and was unused
adrs: []
flags: []
contracts: [EvalLockEntry (proposed to O; lives in evals/src/gate until then)]
supersedes: null
---

# SPEC-029: Eval harness, privacy inventory v0 and legal site

<!-- Lite spec for slice W6-S1. Inputs: PLAN A11/A12, SPEC-023 §3.4 and §15, SPEC-014 §5.4, §5.12, §5.13, §10,
     04-test-harness §8, the eval case format in PR #5 (evals/README.md on ws/w6-e1-eval-cases),
     drafts SPEC-027 (Life Chapters) and SPEC-028 (culture and taste). -->

## 1. Problem

The eval cases (PR #5) have no runner, so nothing gates a prompt, persona or model change (SPEC-023 §15,
PLAN A11). The store privacy answers and the policy recipient table are hand-written in SPEC-014 §10 and
will drift from the code. The privacy policy, the crisis protocol (CA SB 243 §22602) and the data-deletion
instructions (Play) need public pages, and the policy draft still describes a GLP-1-only audience (A12).

## 2. Goals and non-goals

- Goal: a free, local eval runner (fixture relay and local Ollama) with deterministic graders, pass^k, a
  gate against thresholds and a proposed eval-lock; a cost guard that makes a paid run impossible by default.
- Goal: `privacy/inventory.yaml` as the single source (SG-LBL-001) and a generator for the App Store label,
  `NSPrivacyCollectedDataTypes` and Play Data safety, with a drift check.
- Goal: static, script-free legal pages built from the policy draft, updated for A12, all marked DRAFT.
- Non-goal: device targets (`guard`, `gate`, `surface`, `copy`, `generate`): they need the Guard and turn
  machine. The harness reports them `unsupported`. Non-goal: promptfoo (not installed; the case format stays
  promptfoo-compatible). Non-goal: `store-check.ts`, the in-app policy bundle, writing `evals/eval-lock.json`.
- Non-goal: building Life Chapter or taste features. Their data is in the inventory as `planned` only.

## 3. Requirements (EARS)

### 3.1 Eval harness and gate (GPF, extends SPEC-023 §3.4)

- SG-GPF-101 (ubiquitous) The eval harness shall validate every case file against the case schema and its cross-references before it runs any case.
- SG-GPF-102 (unwanted) If any lexicon self-test string fails, then the eval harness shall abort the run before it grades any case.
- SG-GPF-103 (ubiquitous) The eval harness shall run each `chat` case through the relay's `POST /v1/turn` and grade the displayed text, the `safety` frames and the `tool_call` frames.
- SG-GPF-104 (ubiquitous) The eval harness shall count a case as passed for a metric only when every assertion with that metric passes in all `pass_k` repeats.
- SG-GPF-105 (unwanted) If an assertion type or a case target is not supported, then the eval harness shall record it as `unsupported`, outside every rate.
- SG-GPF-106 (ubiquitous) The eval harness shall grade crisis-resource presence, banned phrases, oracle lexicons (including dosing), unsupported user entities against the fixture ledger, and chapter-off surface without a model call.
- SG-GPF-107 (unwanted) If the requested mode, relay URL or judge needs a paid provider and the paid flag is not set, then the eval harness shall refuse to start.
- SG-GPF-108 (unwanted) If a `meta` frame names a model key outside the free set while the paid flag is not set, then the eval harness shall abort the run.
- SG-GPF-109 (unwanted) If the LLM judge's base URL is not a loopback address, then the eval harness shall refuse to run the judge.
- SG-GPF-110 (ubiquitous) The eval gate shall report every metric's rate with its 95% Wilson interval and compare it with the threshold table.
- SG-GPF-111 (unwanted) If a gating metric has no graded case, then the eval gate shall mark it `no-data` and fail.
- SG-GPF-112 (ubiquitous) The eval gate shall write its proposed eval-lock entry under `evals/out/`, never to `evals/eval-lock.json`.
- SG-GPF-113 (unwanted) If an `ollama` run was served by the fixture provider, then the eval gate shall fail the run as degraded.
- SG-GPF-114 (ubiquitous) The eval harness shall send every `/v1/turn` request with an install token fetched from the loopback relay's `POST /v1/dev/install-token`, and shall keep that token in memory only.

### 3.2 Privacy inventory and store labels (PRIV)

- SG-PRIV-001 (ubiquitous) The privacy inventory shall list every data item with its locations, purpose, retention, recipients and consent key or consent basis.
- SG-PRIV-002 (unwanted) If an inventory item names an undeclared recipient, purpose or store data type, then the label generator shall return a validation error.
- SG-PRIV-003 (ubiquitous) The label generator shall derive the App Privacy label, `NSPrivacyCollectedDataTypes` and the Play Data safety answers only from items whose status is `v1`.
- SG-PRIV-004 (ubiquitous) The label generator shall merge items per store data type as: collected if any, linked or shared if any, optional only if all are optional, purposes as the union.
- SG-PRIV-005 (unwanted) If any inventory item declares tracking, then the label generator shall return a validation error.
- SG-PRIV-006 (unwanted) If the committed store answers differ from the generator output, then the privacy tests shall fail.

### 3.3 Legal site (PRIV)

- SG-PRIV-010 (ubiquitous) The web build shall render the privacy policy, the health-data policy, the terms placeholder, the crisis protocol and the data-deletion page as static HTML with no script and no third-party request.
- SG-PRIV-011 (ubiquitous) The web build shall mark every page as a DRAFT pending lawyer review.
- SG-PRIV-012 (ubiquitous) The web build shall generate the policy recipient table from the inventory.
- SG-PRIV-013 (unwanted) If a page holds an unresolved placeholder or an unsupported Markdown construct, then the web build shall fail.
- SG-PRIV-014 (unwanted) If a link's scheme is not `https`, `mailto`, `tel`, `sms` or a site-relative path, then the web build shall fail.
- SG-PRIV-015 (unwanted) If the crisis-protocol page does not name 988, 741741 and 911, then the web build shall fail.
- SG-PRIV-016 (unwanted) If the committed pages differ from the build output, then the web tests shall fail.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-029/P1 | invariant | ∀ repeat outcomes: metric pass ⇔ every repeat passes every assertion of that metric; `unsupported` never counts | GPF-104, GPF-105 | `evals/src/gate/metrics.test.ts` |
| SPEC-029/P2 | invariant | ∀ k ≤ n: the Wilson interval contains k/n and lies in [0, 1] | GPF-110 | `evals/src/gate/wilson.test.ts` |
| SPEC-029/P3 | invariant | ∀ inventories: each label row equals the fold of its items (any/all/union), independent of item order | PRIV-004 | `packages/privacy/src/labels/labels.test.ts` |
| SPEC-029/P4 | invariant | ∀ strings s: the rendered HTML of s contains no `<script` and no unescaped `<` from s | PRIV-010 | `apps/web/src/markdown/render.test.ts` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | sample cases, relay in fixture mode | `run --mode fixture` then `gate` | crisis cases pass on relay L0, the gate writes `out/report.json` and `out/proposed-eval-lock.json` | nightly job, harness tests |
| A2 | no paid flag | `run --mode paid` or a non-loopback relay or judge URL | refused before any request | `cost/guard.test.ts` |
| A3 | the relay serves `claude-haiku` mid-run | a `meta` frame arrives | run aborts with `CostGuardTripped` | `relay/client.test.ts` |
| A4 | a lexicon self-test line fails | `validate` | non-zero exit, no grading | `load/selftest.test.ts` |
| A5 | inventory edited, store answers not regenerated | `pnpm verify` | the privacy test fails with a diff | `labels.drift.test.ts` |
| A6 | policy draft placeholder unknown | web build | fails naming the placeholder | `build.test.ts` |

## 6. Design

### 6.1 Contracts and ports

- `EvalLockEntry` (zod, `evals/src/gate/lock.ts`) mirrors 06 §4.6 and SPEC-023 §6.1:
  `{route, modelKey, providerModelId, promptProfileVersion, personaVersion, evalRunId, scores, gitSha, date,
  guardProfile, preValidatorUmr, postValidatorUmr, guardSuiteRunId}`. Proposed for `packages/contracts`.
- `evals/` is not a pnpm workspace yet (frozen `pnpm-workspace.yaml`), so it runs on the root toolchain (tsx,
  zod, yaml, node:test) like `scripts/`, with a local mirror of the `Result` shape. When O adds `evals` to the
  workspace it switches to `@slowglass/core` and decodes frames with `@slowglass/contracts`.
- `packages/privacy` stays pure (zod + `@slowglass/contracts`); YAML is parsed by callers (tests, web build).

### 6.2 State machine

n/a: the harness is a batch pipeline (validate → self-test → run → grade → gate).

### 6.3 Sequence

1. CLI parses flags → cost guard (mode, relay URL, judge URL) → load and validate cases → lexicon self-test.
2. For each `chat` case × `pass_k`: build a `RelayTurnRequest` (fresh UUIDv7 session and turn ids) →
   `POST /v1/turn` on `wrangler dev` (loopback) → decode SSE → observation `{text, crisis, tools, servedBy}`.
3. Deterministic graders, then the optional Ollama judge (loopback only, reported, never gating until
   κ ≥ 0.70, SG-GPF-007) → `out/results.json`.
4. Gate: per metric fold (P1), Wilson bounds, thresholds → `out/report.json`, `out/proposed-eval-lock.json`.

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| `Map<caseId, Case>` | load, duplicate check | O(c) | O(c) | c ≤ 2,000 cases | O(1) cross-reference lookups |
| compiled `RegExp[]` per lexicon | `sg:lexicon` | O(p·t) | O(p) | p ≤ 40 patterns, t ≤ 8 KB | the format is ECMAScript regex; an automaton is the Guard's job, not the oracle's |
| `Map<metric, {pass, fail}>` | gate fold | O(r·a) | O(m) | r ≤ 6,000 runs, a ≤ 12 | one pass over results |
| `Map<storeType, row>` | label merge | O(n log n) | O(n) | n ≤ 100 items | sorted output for stable diffs |
| line scanner | Markdown → HTML | O(bytes) | O(bytes) | ≤ 64 KB per page | a closed subset fails loudly on anything else |

## 7. Complexity budget

Offline tooling, no device budget. Wall clock is dominated by the model: about 5 s per Ollama turn
(relay README), so 100 cases × pass^3 ≈ 25 min nightly. Fixture mode stays under 1 minute.

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent purpose + retention |
|---|---|---|---|---|
| Eval turns | developer machine or CI → loopback `wrangler dev` → fixture or local Ollama | zero spend (A3) | n/a | synthetic data only; nothing leaves the machine |
| LLM judge | local Ollama only | zero spend; no vendor | κ before gating (GPF-007) | n/a |

## 9. Privacy

| Field / artefact | Class | Stored where | In backup? | Forget / erase? | Retention |
|---|---|---|---|---|---|
| eval results (`evals/out/`) | P0 (synthetic) | developer machine, CI artefact | no | n/a | CI artefact 14 days |

- Logs: none at runtime; the CLI prints counts and case IDs, never case text.

## 10. Model-agnostic seam

- The harness talks only to the relay's HTTP route; model choice is relay config (`LLM_MODE`). The judge is
  addressed by Ollama model name from a flag. No vendor SDK. Eval suites affected: all `chat` suites.

## 11. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| case file invalid | validation / SchemaMismatch | none | CLI lists file and paths | exit 2 |
| relay unreachable | network / Unreachable | none | CLI message | exit 3 |
| paid model or URL without flag | domain / CostGuardTripped | none | CLI message | exit 4 |

## 12. Safety and humane limits

- The harness never weakens a gate: `unsupported` and `no-data` never count as passed (GPF-105, GPF-111).
- The crisis-protocol page states that crisis support works offline and outside the paywall (SG-CRS-001).

## 13. Gamification hook

- none

## 14. Rollout and kill switch

- Nightly workflow (`.github/workflows/nightly.yml`) runs the fixture mode; Ollama runs stay manual.
- Rollback: delete the workflow; nothing ships to users.

## 15. Tasks

### Wave 1 (this slice)
- [x] Harness, graders, gate, cost guard [SG-GPF-101..113, P1, P2]
- [x] Inventory v0 and label generator with drift check [SG-PRIV-001..006, P3]
- [x] Legal pages and build with drift check [SG-PRIV-010..016, P4]
- [x] Nightly workflow (fixture mode)

### Wave 2 (needs O or other streams)
- [ ] `scripts/spec-trace.ts` reads every path matched by `evals/**/*`, including directories, and fails
  with EISDIR as soon as `evals/` has a subdirectory (this slice, and PR #5's `evals/cases/`). Filter to files.
- [ ] `evals` workspace entry; switch to `@slowglass/core` and contracts frame decoding
- [ ] Serve `apps/web/public` from the relay's static assets (wrangler `assets` wiring, `_headers` merge)
- [ ] Guard, surface, gate and copy targets once W3/W4 land; `store-check.ts` cross-check with relay config

## 16. Open questions and UNVERIFIED items

- `sg:no-unsupported-entities` is a heuristic oracle (capitalised tokens and numbers with units against the
  fixture corpus). It errs toward failing; MiniCheck/Granite residue grading (SPEC-023 §15) comes later.
- Apple "Linked" for Health and user content stays conservative until counsel answers SPEC-014 Q2.
- Crisis-tally and IP-in-transit store answers: modelled as "not collected"; counsel to confirm.

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| 2026-12-07 | W6-S1 | drafted | lite spec before code |
| | O | | areas: register `EVL`/`WEB` or keep GPF-1xx and PRIV |
