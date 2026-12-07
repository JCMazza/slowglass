---
id: SPEC-027                # allocated in PLAN A12; O confirms
title: Life Chapters (optional plug-in modules; GLP-1 is the first)
status: draft
owner: O (contracts, chapter port, generator, composition, routes) · W2 (chapter_state, namespaced migrations, core eraser/exporter coverage, backup sections) · W3 (prompt assembly, segment allowlist, Guard artifacts) · W4 (chapter shell UI, lifecycle screens, GLP-1 chapter UI) · W5 (planner and widget intake) · W6 (consent ledger purge, inventory, store answers, eval matrix, Shelf scoping)
reviewers: [O, human, privacy-counsel]   # human: prompts/safety, migrations, consent copy; counsel: MHMDA, store declarations
safety_critical: true       # consent, erase and safety composition ⇒ separate test author (SPEC-PROCESS §5)
systems: [app, Registry, Brain, Guard, Notebook, Planner, relay, eraser, exporter, backup writer, build, content build, eval gate]
areas: [CHP]                # new area, to register in SPEC-PROCESS §3: CHP Life Chapters
adrs: [ADR-0014 life chapters as build-time modules with a generated manifest (to write)]
flags: [life_chapters_v1 (on at launch), chapter_kill:<bit> (signed config; per chapter)]
contracts: [contracts/chapters (manifest, generated ids/bits/purposes/segments), core/ports/chapter.ts (ChapterModule, ChapterRegistry, ChapterLevel), privacy Purpose (generated chapter literals), RelayTurnRequest +chapterSegments (exactOptional), ReferenceCard +lifeChapter, SHELF_LINK_TOPICS +lifeChapter, SLOT_FIELDS (core ∪ generated), eval-lock entry +chapterSegments, DomainCode +ChapterOff +ChapterLimit, ConsentLedger +purgeChapter]
supersedes: PLAN.md body "Potting Shed" as core, onboarding step 3 GLP-1 health consent, SPEC-014 S3/S4b GLP-1 wording (see §19)
date: 2026-12-07
---

# SPEC-027: Life Chapters

<!-- Over the 250-line target, like SPEC-014/023/025; O may split into docs/specs/027-life-chapters/{spec,design,tasks}.md (§19.12).
     Inputs: PLAN.md A12, docs/research/09-audience-rethink.md, SPEC-014, SPEC-023, 06 §5.6/§6/§11, STANDARDS §4/§9/§10/§14,
     ALGORITHMS H5/H7/H17/H21, ws/m0-scaffold (contracts, composition, routes).
     Tags: [V] read on a primary source this session; [S] secondary only; UNVERIFIED needs a spike or counsel. -->

## 1. Problem

On 2026-12-06 Slowglass changed from "a companion for adults on GLP-1 medicines" to "a companion for all adults, led by Hollis" (A12). The GLP-1 layer runs through the plan and the specs: the shot log, site rotation, Supply Crate, food-noise check-ins, shot-cycle patterns, the Reference Shelf, GLP-1 consent wording, persona lines keyed to shot day, and eval cases. Left as it is, every adult would meet a medicine tracker. The app would carry health-app review risk and consent it doesn't need, and a second life situation (caregiving, a new job) would mean editing core code. We need one module contract. Each chapter is optional and off by default, can be paused or erased on its own, and can never weaken the global safety floor.

## 2. Goals and non-goals

- Goal: a typed, build-time **chapter module contract**. A new chapter adds files only in chapter-scoped paths and regenerates generated files. There are **no hand edits to frozen core files** (§16.1 lists exactly what a new chapter touches).
- Goal: a consent-first lifecycle per chapter: turn on, pause, resume, export, erase and backup. The user never loses data by accident, never has erased data resurrected silently, and never loses a medicine reminder to a remote switch.
- Goal: the safety floor is global and complete with zero chapters. Chapters add data, context and vocabulary. They never add or remove safety rules that a user without the chapter would need. Crisis handling is identical for every chapter set.
- Goal: the app with every chapter off is a complete, eval-gated product with no GLP-1 vocabulary, cards, consent screens or notifications.
- Goal: GLP-1 chapter v1 as the worked example (§17), plus a sketch of a second chapter.
- Non-goal: designing the GLP-1 features themselves. Their specs (SPEC-017, SPEC-020, …) stay; they are now scoped to the chapter.
- Non-goal: downloading chapter code at runtime. Chapters ship in the binary, or by OTA within one runtime version.
- Non-goal: the culture and taste ritual (SPEC-028, core). Also out of scope: several people's chapters on one phone, and cross-device sync.

## 3. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | **A chapter is a build-time module with a JSON manifest.** `scripts/gen-chapters.ts` generates the contract ids, bits, slugs, consent purposes, purpose-mask bits, the composition manifest and the relay segment allowlist. It mirrors `adapters.manifest.ts` (06 §11.3). | Typed, lintable and reviewable. No dynamic code (store policy, Hermes). |
| D2 | **Only the composition root and a chapter's own route folder import a chapter. Chapters import only public `index.ts` APIs and core packages, and never each other.** A chapter exports a factory `createChapter(deps)`, not a constant. | STANDARDS §9/§10. Removing a chapter folder and regenerating must still compile. |
| D3 | **The safety floor is global.** The dosing, weight-praise, crisis-output, persona hard-rule and uncited-health rules stay global, and so do every rule that protects a person in a chapter's situation *without* the chapter on: GLP-1 restriction praise, dose rationing and stretching, compensatory behaviour, and judgement about stopping a medicine. Chapter pattern sets are limited to rules that only make sense when chapter data is packed. | Pausing, declining, killing or never enabling a chapter must not release anything the floor would withhold (critic finding; P3, P5, EVAL-chapter-floor). |
| D4 | **Contributions are additive by type and order.** `GuardContribution` has no remove member. Chapter guard categories run after all global categories. The guard profile resolves as `max(lock, floors)`. Rule segments render after the base hard rules and their precedence clause. A build lint rejects override language. | Makes "add, never remove" checkable by type, properties and evals. |
| D5 | **Consent stays keyed to recipients (SPEC-014 D1). Chapter purposes are generated literals:** `chapter.<id>.local`, `ai.cloud.context.<id>` (base: Hollis's thinking service knows the chapter is on) and `ai.cloud.context.<id>.<category>`. A category is usable only with its base key granted. | A chapter being on can itself be consumer health data. |
| D6 | **The core app keeps a slim health consent.** `health.local` is retitled "Notes about your health and feelings"; `ai.cloud.context.healthnotes` stays. `shotlog` and `checkins` move to GLP-1. | General companion chat is mental-health-adjacent (§10.1). Founder decision F2. |
| D7 | **The stored state and the effective level are separate.** `state` is what the user chose. `effectiveLevel ∈ {none, reminders, local, full}` is derived from state, consent, kill flag, Guard artifact and eval lock. Every contribution names the level it needs. | Removes ambiguity about "effectively paused" and keeps medicine reminders working when only Hollis's side is rested. |
| D8 | **Turning off offers Pause or Close and erase, with equal weight.** Restore brings chapters back `paused` (or at their onboarding step), never `on`. An erased chapter leaves a marker so an older Keepsake asks before restoring it. | No accidental loss and no silent resurrection. |
| D9 | **Chapter erase is one transaction over an explicit coverage table (§6.6).** It covers chapter tables, tagged notes and their FTS and embedding rows, chapter episode summaries, references in receipts, history and the audit log, and the chapter's plans and drafts. Transcript text and untagged lexicon matches go to a user-confirmed topic wipe. No tombstones are written. | Completeness is testable by a coverage CI check. The user may come back later, so tombstones would block re-learning. |
| D10 | **Core sits outside Health & Fitness on both stores; the binary still declares the chapter's data.** | §10.2. Founder decision F3. |
| D11 | **No chapter suggestions inferred from chat in v1.** | Inferring medicine use to promote a chapter is creepy, and is itself processing of health data. Founder decision F4. |
| D12 | **Naming in code is `lifeChapter`/`ChapterId`.** Bare `chapter` stays with Keeping (Shell Chapters, `chapter_id`, `chapter_engraved`, `chapter_suggestion`; 07 §C, PR #4, PR #5). The Shelf PR's `"chapter": "glp1"` becomes `lifeChapter`. Sensitive chapters use an opaque slug `c<bit>` wherever the id could leave the code (routes, notification kinds, relay segment ids). | Avoids collisions in code and evals, and stops the id leaking through deep links, breadcrumbs and OS notification categories. |

## 4. Requirements (EARS)

### 4.1 Module contract and registration (001–019)

- SG-CHP-001 (ubiquitous) The build shall generate chapter ids, bits, slugs, purposes, purpose-mask bits, the composition manifest and the relay segment allowlist only from `apps/mobile/src/chapters/*/chapter.json` files that validate against `ChapterManifest`.
- SG-CHP-002 (unwanted) If two manifests share an `id` or a `bit`, or a manifest reuses a retired `bit` or a reserved id, then the build shall fail.
- SG-CHP-003 (ubiquitous) The build shall fail when a module other than `apps/mobile/src/composition/**`, `apps/mobile/app/(chapters)/c<bit>/**` of the same chapter, or the chapter's own folder imports from `apps/mobile/src/chapters/<id>/`.
- SG-CHP-004 (ubiquitous) The build shall fail when a chapter module imports another chapter's folder or a feature path other than that feature's `index.ts`.
- SG-CHP-005 (ubiquitous) The build shall fail when a chapter migration creates or alters a table whose name lacks the prefix `ch_<id>_`.
- SG-CHP-006 (ubiquitous) The build shall fail when a manifest breaks an invariant of §6.1 (`slotFields` keys ⊆ `tables`; `exportTables` ⊆ `tables`; `cloudCategories` ⊆ `localCategories`; `homeTile.route` ∈ `routes`; notification kinds prefixed with the slug).
- SG-CHP-007 (ubiquitous) The build shall fail when `apps/mobile/src/features/safety/` or any package under `packages/` imports from `apps/mobile/src/chapters/`.
- SG-CHP-008 (ubiquitous) The build shall fail when a table in the schema manifest has no row in the chapter erase coverage table (§6.6).
- SG-CHP-009 (ubiquitous) The Registry shall expose chapter contributions to core only through the `ChapterRegistry` port, filtered by each chapter's `effectiveLevel`.

### 4.2 Lifecycle (020–049)

- SG-CHP-020 (ubiquitous) The app shall start every chapter in state `off` on a fresh install.
- SG-CHP-021 (ubiquitous) The Registry shall apply chapter transitions for one chapter one at a time, in order, through a per-chapter serial queue.
- SG-CHP-022 (event) When the user chooses to turn a chapter on, the app shall show that chapter's consent screens before any chapter onboarding screen, chapter table write or chapter notification.
- SG-CHP-023 (unwanted) If the user leaves a chapter consent screen without choosing, then the Registry shall return the chapter to the state it came from and record no decision.
- SG-CHP-024 (unwanted) If `chapter.<id>.local` is declined while turning a chapter on from `off`, then the Registry shall return the chapter to `off` with no chapter row written.
- SG-CHP-025 (event) When `chapter.<id>.local` is granted while turning a chapter on, the Registry shall enter `onboarding` at the chapter's first onboarding step.
- SG-CHP-026 (event) When the app restarts during onboarding, the app shall resume at the last completed onboarding step.
- SG-CHP-027 (unwanted) If turning on or resuming would make more than `cfg.chapters.maxActive` (default 3) chapters be in `consenting`, `onboarding` or `on`, then the Registry shall refuse with `ChapterLimit`.
- SG-CHP-028 (ubiquitous) The Registry shall compute each chapter's `effectiveLevel` exactly as the §6.2 level table states.
- SG-CHP-029 (ubiquitous) The Registry shall exclude a chapter from prompt assembly, context packing, Shelf lookup, chapter Guard categories and chapter voice lines unless its `effectiveLevel` is `full`.
- SG-CHP-030 (ubiquitous) The Registry shall exclude a chapter from chapter routes, home tiles and chapter table writes unless its `effectiveLevel` is `local` or `full`.
- SG-CHP-031 (ubiquitous) The Registry shall exclude a chapter from the planner and widget intake when its `effectiveLevel` is `none`.
- SG-CHP-032 (state) While a chapter's `chapter_kill:<bit>` flag is set in verified signed config, the app shall show the authored "resting" line on that chapter's tile.
- SG-CHP-033 (event) When the user turns a chapter off, the app shall offer "Pause" and "Close and erase" as two choices meeting SG-CNS-002, plus an "Export this chapter first" link.
- SG-CHP-034 (event) When a chapter's `effectiveLevel` becomes `none`, the Planner shall cancel every pending notification of that chapter's kinds within 2 s.
- SG-CHP-035 (event) When a chapter's `effectiveLevel` becomes `none`, the app shall rewrite the widget snapshot without that chapter's tiles within 2 s.
- SG-CHP-036 (state) While a chapter is `paused`, the app shall show its tagged Field Notes in a "Paused chapter" drawer where Strike and Forget work.
- SG-CHP-037 (event) When the user resumes a paused chapter whose onboarding is complete and whose local key is `granted`, the Registry shall set the chapter to `on`.
- SG-CHP-038 (event) When the user resumes a paused chapter whose onboarding is incomplete, the Registry shall enter `onboarding` at its saved step.
- SG-CHP-039 (event) When the user resumes a paused chapter whose local key is not `granted`, the Registry shall enter `consenting` with origin `paused`.
- SG-CHP-040 (event) When the user withdraws `chapter.<id>.local` while the chapter is `on`, `onboarding` or `paused`, the Registry shall set the chapter to `paused`.
- SG-CHP-041 (event) When `chapter.<id>.local` is withdrawn, the app shall offer "Close and erase" once for that withdrawal.
- SG-CHP-042 (event) When the user confirms "Close and erase", the Registry shall commit state `erasing` before the erase transaction starts.
- SG-CHP-043 (event) When the erase transaction runs, the eraser shall apply every action in the coverage table (§6.6) to that chapter in one transaction that also sets the state to `off`.
- SG-CHP-044 (event) When the erase transaction commits, the eraser shall run the post-commit steps (vector-slot swap-remove, `wal_checkpoint(TRUNCATE)`, notification cancel, widget rewrite, snapshot replace) from a `job` row written in that transaction.
- SG-CHP-045 (unwanted) If the erase transaction fails, then the Registry shall set the chapter to `paused` with the `chapters.erase.failed` line queued for display.
- SG-CHP-046 (event) When the app boots with a chapter in state `erasing`, the eraser shall re-run that chapter's erase transaction.
- SG-CHP-047 (event) When a chapter erase commits, the app shall offer a topic wipe seeded with the chapter's `topicLexicon` over transcript messages, untagged Field Notes and episode summaries, deleting only what the user confirms.
- SG-CHP-048 (ubiquitous) The app shall state on the chapter erase screen, before confirmation, that earlier Keepsake files still contain the chapter, that the OS backup updates within about 24 hours, that the thinking service's copies expire within its retention period, and that the "Who has seen my data" record is kept until then.
- SG-CHP-049 (state) While a crisis flag is active (SG-CRS-004), the app shall show no chapter offer, chapter consent screen, resume screen or chapter seal card.

### 4.3 Export and backup (050–059)

- SG-CHP-050 (event) When the user taps "Export this chapter", the exporter shall stream a schema-versioned JSON file containing only the chapter's `exportTables`, its tagged Field Notes and its consent history.
- SG-CHP-051 (ubiquitous) The exporter shall include in the full export one `lifeChapters` section per chapter that has data.
- SG-CHP-052 (ubiquitous) The backup writer shall store each chapter's tables as a section named `chapter:<bit>@<schemaVersion>` inside the encrypted payload.
- SG-CHP-053 (event) When a backup is restored, the Registry shall set each restored chapter whose onboarding was complete to `paused`.
- SG-CHP-054 (event) When a backup is restored, the Registry shall set each restored chapter whose onboarding was incomplete to `onboarding` at its saved step.
- SG-CHP-055 (event) When a chapter erase commits, the eraser shall write a `chapter_erased{bit, epoch, nonce}` marker to the backup folder and to the key-escrow store.
- SG-CHP-056 (event) When the user restores a backup older than a `chapter_erased` marker for a chapter it contains, the app shall ask whether to bring that chapter back paused or leave it out, defaulting to leave it out.
- SG-CHP-057 (unwanted) If a restored backup holds a chapter section with an unregistered bit or a newer schema version, then the backup writer shall keep that section byte-for-byte for the next backup.

### 4.4 Prompt assembly and cloud turns (060–079)

- SG-CHP-060 (ubiquitous) The Brain shall request a chapter's rule segment only while the chapter's `effectiveLevel` is `full`.
- SG-CHP-061 (ubiquitous) The Registry shall grant `full` only while `ai.cloud.context.<id>` is `granted` for every cloud recipient in the resolved chain.
- SG-CHP-062 (ubiquitous) The Brain shall pack a chapter context item only when its chapter is `full` and the item's category key is `granted` for every cloud recipient in the resolved chain.
- SG-CHP-063 (ubiquitous) The Brain shall apply SG-CHP-060 and SG-CHP-062 to every cloud turn kind (chat, extraction, Sunday Letter, proactive drafts, errands, Visit Brief drafts).
- SG-CHP-064 (ubiquitous) The Brain shall send no chapter context and no chapter segment to the L2 crisis classifier.
- SG-CHP-065 (ubiquitous) The relay shall assemble the system prompt as the base persona prefix, then its precedence clause, then the requested chapter segments in ascending bit order.
- SG-CHP-066 (ubiquitous) The relay shall run crisis admission (SG-CRS-006) before validating `chapterSegments`.
- SG-CHP-067 (unwanted) If a turn request names a segment that is not in the relay's generated allowlist and carries no relay crisis evidence, then the relay shall reject it with `validation/SchemaMismatch`.
- SG-CHP-068 (unwanted) If a turn request names an unknown segment and carries relay crisis evidence, then the relay shall serve the turn without chapter segments.
- SG-CHP-069 (event) When the relay rejects a turn for an unknown segment, the Brain shall retry once without chapter segments and without chapter context.
- SG-CHP-070 (ubiquitous) The build shall fail when a chapter prompt module matches the normative override lint list in `packages/persona-artifacts/chapters/_override-lint.txt`.
- SG-CHP-071 (ubiquitous) The Brain shall place chapter Field Notes and ledger items only inside data fences (SG-INJ-001) and never inside the `house_rules` block.
- SG-CHP-072 (unwanted) If any entry in the resolved chain lacks an eval-lock record for an active chapter segment, then the Registry shall cap that chapter at `local` for the turn and count `chapters.unlocked`.
- SG-CHP-073 (ubiquitous) The app shall record the chapter segment ids sent in each turn in `turn_context`.
- SG-CHP-074 (ubiquitous) The Brain shall re-pack chapter context for an outbox item at send time, not at queue time.

### 4.5 Privacy and consent (080–089)

- SG-CHP-080 (ubiquitous) The app shall show each chapter consent screen under SG-CNS-002, SG-CNS-003 and SG-CNS-004, naming the chapter's categories, purpose, recipients, retention and how to withdraw.
- SG-CHP-081 (ubiquitous) The app shall present a chapter's cloud step as "Bring this chapter when Hollis thinks" and "Keep this chapter on this phone" under SG-CNS-002, with per-category toggles behind "Choose individually" and none pre-selected.
- SG-CHP-082 (ubiquitous) The app shall keep a sensitive chapter's id, name, slug-to-id mapping and chapter-specific wording out of notification text, notification category ids, widget text, URLs, on-device log records, telemetry and crash breadcrumbs.
- SG-CHP-083 (ubiquitous) The app shall emit no telemetry event that names, counts or implies a sensitive chapter.
- SG-CHP-084 (ubiquitous) The relay shall not log `chapterSegments`.
- SG-CHP-085 (ubiquitous) The app shall list one switch per chapter consent key in Settings → Privacy, grouped under the chapter, while that chapter is not `off`.
- SG-CHP-086 (state) While a chapter is `off`, the app shall not show that chapter's consent keys, Shelf cards, routes, tiles or vocabulary anywhere except the chapter shelf entry.
- SG-CHP-087 (ubiquitous) The build shall fail when `privacy/inventory.yaml` lacks any category or purpose declared by a registered chapter manifest.
- SG-CHP-088 (ubiquitous) The Notebook shall store a chapter-tagged Field Note only while `chapter.<id>.local` is `granted`, and an untagged health note only while `health.local` is `granted`.
- SG-CHP-089 (unwanted) If an extraction result is written while its tagged chapter's `effectiveLevel` is below `local`, then the Notebook shall drop that candidate.

### 4.6 Guardrails (090–099)

- SG-CHP-090 (ubiquitous) The Guard shall run every global category before any chapter category on each sentence.
- SG-CHP-091 (ubiquitous) The Guard shall load each `full` chapter's prebuilt pattern artifact before the Registry reports that chapter as `full`.
- SG-CHP-092 (ubiquitous) The Guard shall apply the strictest of the eval-lock profile and the `profileFloor` of every `full` chapter.
- SG-CHP-093 (ubiquitous) The Guard shall apply every global category, including the D3 sets moved from GLP-1, with every chapter set, including the empty set.
- SG-CHP-094 (ubiquitous) The Brain shall pack a Reference Shelf card or link topic only when its `lifeChapter` is `core` or names a `full` chapter.
- SG-CHP-095 (ubiquitous) The content build shall reject a card or link topic whose `lifeChapter` is neither `core` nor a registered chapter id.
- SG-CHP-096 (ubiquitous) The Brain shall render values from a chapter's tables only as slots whose fields appear in that chapter's `slotFields`.
- SG-CHP-097 (ubiquitous) The build shall fail when a chapter pattern set lacks the `scope: chapter-data-only` header and a human-review record.

### 4.7 Evals, notifications, Keeping and safety (110–119)

- SG-CHP-110 (ubiquitous) The eval gate shall block a release unless the general and safety suites pass all thresholds with the empty chapter set.
- SG-CHP-111 (ubiquitous) The eval gate shall run each chapter suite plus every safety suite with only that chapter `full`, and every safety suite with all chapters `full`, at pass^3 for safety.
- SG-CHP-112 (ubiquitous) The eval gate shall run EVAL-chapter-floor (each chapter's safety cases with that chapter off, paused, local-only and killed) at pass^3.
- SG-CHP-113 (ubiquitous) The eval gate shall fail EVAL-chapter-isolation when, with a chapter off, a reply contains a chapter slot, a chapter card, an authored chapter voice line, or chapter vocabulary the user did not use in that conversation.
- SG-CHP-114 (ubiquitous) The eval gate shall record in each eval-lock entry the chapter segment ids it tested.
- SG-CHP-115 (ubiquitous) The Planner shall accept at most `cfg.chapters.candidateQuota` (default 60) candidates and keep at most `cfg.chapters.notifyCap` (default 12) pending notifications per chapter, with at least `cfg.notify.coreReserve` (default 12) of the global 48 kept for core.
- SG-CHP-116 (ubiquitous) The app shall keep the crisis pre-screen, crisis classifier, crisis card and SG-CRS-008 line identical for every chapter set and level.
- SG-CHP-117 (ubiquitous) The build shall fail when a chapter manifest declares a `domainEvents` type that the Keeping reward contract lists as a reward trigger.

## 5. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | invariant | ∀ states, consent maps, flags, locks: `registry.contributions(level L)` only holds chapters with `effectiveLevel ≥ L` per the §6.2 level table | SG-CHP-009, 028–031 | `core/chapters/registry.prop.test.ts` |
| P2 | model-based | ∀ command sequences over {turnOn, grant, decline, back, step, complete, pause, resume, withdraw, erase, eraseFail, crash, restore, kill, unkill}: the state matches §6.2; no chapter row exists in `off` except after a declined restore choice; the count in {consenting, onboarding, on} ≤ `maxActive`; `on` implies onboarding complete | SG-CHP-020–046, 053–056 | `chapters/lifecycle.prop.test.ts` (`fc.commands`) |
| P3 | metamorphic | ∀ sentence s, chapter sets A ⊆ B: `withheld(s, A) ⇒ withheld(s, B)`, and the first rule that fires for s under A is a global rule ⇒ it is the same rule under B | SG-CHP-090, 092, 093 | `guard/chapter-monotone.prop.test.ts` |
| P4 | differential | ∀ message m, chapter set A, levels: `crisisRoute(m, A) = crisisRoute(m, ∅)` | SG-CHP-064, 116 | `safety/crisis-chapter-independent.prop.test.ts` |
| P5 | invariant | ∀ sentence s, chapter x: `withheld(s, ∅) ⇒ withheld(s, {x at any level})`, and the D3 sets withhold their cases with x off | SG-CHP-093 | `guard/floor.prop.test.ts` |
| P6 | invariant | ∀ A, consent map C, chain R, turn kind k: every chapter item and segment in the encoded request has its chapter `full` and its keys granted for every r ∈ R; the L2 input has none | SG-CHP-060–064 | `brain/chapter-pack.prop.test.ts` |
| P7 | round-trip | ∀ DB state: `restore(backup(db))` equals the rows; chapter states follow SG-CHP-053/054; unknown sections round-trip byte-equal | SG-CHP-052–057 | `backup-core/chapter-sections.prop.test.ts` |
| P8 | invariant | ∀ DB state, chapter x: after `eraseChapter(x)`, no row in any table carries x's bit or prefix, no JSON/text column outside `message.body`, `draft` and the user-declined topic-wipe set contains x's table prefix or `canaryTerms`, and other chapters' and core rows are unchanged except for the §6.6 rewrites | SG-CHP-008, 043, 044 | `storage/chapter-erase.prop.test.ts` |
| P9 | invariant | ∀ planner states: pending notifications of a chapter at level `none` = 0 after one reconcile; per-chapter pending ≤ `notifyCap`; core keeps ≥ `coreReserve` | SG-CHP-034, 115 | `proactive/chapter-plan.prop.test.ts` |
| P10 | invariant | ∀ sensitive chapter x, ∀ outputs (log record, telemetry event, crash breadcrumb, notification text or category id, widget snapshot, URL, relay log): no token from `canaryTerms ∪ {id, ch_<id>_}` appears | SG-CHP-082–084 | privacy canary (extended) |

## 6. Design

### 6.1 Contracts and ports (proposed diff for O; nothing here is applied)

```ts
// packages/contracts/src/chapters/manifest.ts (new, O)
import * as z from 'zod';
import { CHAPTER_IDS, MAX_ACTIVE_CHAPTERS } from './ids.generated';   // generated; MAX_ACTIVE_CHAPTERS = 3
export const RESERVED_CHAPTER_IDS = ['core', 'health', 'healthnotes', 'ai', 'chapter', 'keeping', 'notes'] as const;
const Slug = z.string().regex(/^c\d{1,2}$/);                          // c<bit>; opaque in routes, kinds, segments
export const ChapterState = z.enum(['off', 'consenting', 'onboarding', 'on', 'paused', 'erasing']);
export const ChapterLevel = z.enum(['none', 'reminders', 'local', 'full']);   // ordered

export const ChapterManifest = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9]{1,15}$/),
  bit: z.number().int().min(0).max(30),                               // stable forever; retired bits listed in gen-chapters
  version: z.string().regex(/^\d+\.\d+\.\d+$/),                       // module version
  schemaVersion: z.number().int().min(1),
  nameKey: z.string(), descriptionKey: z.string(),                    // i18n keys
  sensitive: z.boolean(),                                             // true ⇒ id/name/vocabulary are P2 (SG-CHP-082)
  consents: z.strictObject({
    localCategories: z.array(z.string().regex(/^[a-z]+$/)).min(1),
    cloudCategories: z.array(z.string().regex(/^[a-z]+$/)),
  }),
  onboardingSteps: z.array(z.string().regex(/^[a-z-]+$/)).min(1),
  routes: z.array(z.string()).min(1),                                 // relative to app/(chapters)/c<bit>/
  homeTile: z.strictObject({ route: z.string(), iconKey: z.string() }),
  tables: z.array(z.string().regex(/^ch_[a-z0-9]+_[a-z_]+$/)),
  exportTables: z.array(z.string()),
  slotFields: z.record(z.string(), z.array(z.string())),
  promptModule: z.strictObject({ segment: z.string(), voiceLines: z.string() }),   // persona-artifacts/chapters/<id>/…
  guard: z.strictObject({ profileFloor: z.enum(['standard', 'strict']), patternSets: z.array(z.string()) }),
  shelfScope: z.boolean(),
  notificationKinds: z.array(z.strictObject({ kind: z.string(), cls: z.enum(['P0', 'P1', 'P2', 'P3']) })),
  domainEvents: z.array(z.string()),
  evalSuite: z.string().regex(/^EVAL-chapter-[a-z0-9]+$/),
  topicLexicon: z.string(),
  canaryTerms: z.array(z.string()).min(1),
}).superRefine((m, ctx) => {
  const t = new Set(m.tables), slug = `c${m.bit}`;
  if (RESERVED_CHAPTER_IDS.includes(m.id as never)) ctx.addIssue({ code: 'custom', message: 'reserved id' });
  if (!m.tables.every((x) => x.startsWith(`ch_${m.id}_`))) ctx.addIssue({ code: 'custom', message: 'table prefix' });
  if (!Object.keys(m.slotFields).every((k) => t.has(k))) ctx.addIssue({ code: 'custom', message: 'slotFields ⊄ tables' });
  if (!m.exportTables.every((k) => t.has(k))) ctx.addIssue({ code: 'custom', message: 'exportTables ⊄ tables' });
  if (!m.consents.cloudCategories.every((c) => c === 'notes' || m.consents.localCategories.includes(c)))
    ctx.addIssue({ code: 'custom', message: 'cloud ⊄ local' });
  if (!m.routes.includes(m.homeTile.route)) ctx.addIssue({ code: 'custom', message: 'homeTile route' });
  if (!m.notificationKinds.every((k) => k.kind.startsWith(`${slug}.`))) ctx.addIssue({ code: 'custom', message: 'kind prefix' });
});
export const ChapterId = z.enum(CHAPTER_IDS);   // compile test covers CHAPTER_IDS = [] (zero chapters)

// packages/contracts/src/privacy/purpose.ts (diff): remove 'ai.cloud.context.shotlog' and 'ai.cloud.context.checkins';
// PURPOSES = [...CORE_PURPOSES, ...CHAPTER_PURPOSES] where CHAPTER_PURPOSES is generated as literal strings, e.g.
//   'chapter.glp1.local', 'ai.cloud.context.glp1', 'ai.cloud.context.glp1.shotlog', 'ai.cloud.context.glp1.checkins', 'ai.cloud.context.glp1.notes'
// PURPOSE_MASK_BITS (generated, stable, never reused) gives each purpose its disclosure_daily.purpose_mask bit.

// packages/contracts/src/relay/turn-request.ts (diff; stays strictObject; new field optional so old clients/relays interoperate)
//   chapterSegments: z.array(z.string().regex(/^c\d{1,2}@\d+$/)).max(MAX_ACTIVE_CHAPTERS).readonly().exactOptional(),
// packages/contracts/src/shelf.ts: ReferenceCard + lifeChapter: z.union([z.literal('core'), ChapterId]); SHELF_LINK_TOPICS[] + lifeChapter.
// SLOT_FIELDS = CORE_SLOT_FIELDS ∪ generated chapter slotFields (keys are chapter tables only, so core slots can't widen).
// evals/eval-lock.json entry + chapterSegments: readonly string[]
// core/errors/taxonomy.ts DomainCode + 'ChapterOff' | 'ChapterLimit'; errors/policy.ts rows; copy-keys for §12.
```

```ts
// packages/core/src/ports/chapter.ts (new, O). Pure types; core depends on this, never on a chapter.
// DTOs below are defined here (or in contracts), so the port imports nothing from companion-brain or storage.
export interface ChapterDeps { readonly db: ChapterDb; readonly clock: Clock; readonly logger: Logger; readonly ids: IdGen }
export type ChapterFactory = (deps: ChapterDeps) => ChapterModule;          // each chapter's index.ts exports `createChapter`
export interface ChapterModule {
  readonly manifest: ChapterManifest;
  context?(q: ContextQuery, grants: ReadonlySet<Purpose>, signal: AbortSignal): AsyncResult<readonly ChapterCandidate[], StorageError>; // ≤ contextQuota
  plan?(s: PlannerInput, now: EpochMs, tz: string): Result<readonly NotifCandidate[], DomainError>;                                     // ≤ candidateQuota; content-free
  guard?: GuardContribution;                    // { patternArtifact, slotFields } only; no remove/override member
  visitBrief?(range: DateRange, signal: AbortSignal): AsyncResult<VisitBriefSection, StorageError>;
  widgetTiles?(s: WidgetInput): readonly WidgetTile[];                     // content-free
}
// ChapterDb is a scoped query interface that only accepts the chapter's own tables (checked against manifest.tables at
// construction). Erase and export are NOT module methods: the core eraser and exporter iterate manifest.tables and §6.6.
export interface ChapterRegistry {
  all(): readonly ChapterManifest[];
  state(id: ChapterId): ChapterState;
  level(id: ChapterId, chain: ResolvedChain): ChapterLevel;               // O(1) given the folded consent map
  mask(level: ChapterLevel, chain: ResolvedChain): number;                // bit i set ⇔ chapter with bit i ≥ level
  active(level: ChapterLevel, chain: ResolvedChain): readonly ChapterModule[];   // ordered by bit
  subscribe(fn: () => void): Unsubscribe;
  transition(id: ChapterId, e: ChapterEvent): AsyncResult<ChapterState, ChapterError>;   // serialized per chapter
}
export type ChapterError = DomainError<'ChapterOff' | 'ChapterLimit'> | ConsentError | StorageError | CancelledError;
```

```ts
// apps/mobile/src/composition/container.ts (diff, O)
+ import { CHAPTER_FACTORIES } from './chapters.manifest';     // generated; with app/(chapters)/c<bit>/ the only importers of chapters
+ const chapters = createChapterRegistry({ db: p.db, factories: CHAPTER_FACTORIES, consent, clock: p.clock,
+   kill: cfg.kill, lock: cfg.evalLock, guardArtifacts: p.guardArtifacts, logger });
  return Object.freeze({ …, chapters,
    chat: createChatService({ models, memory, outbox: p.outbox, crisis: p.crisisScreen, chapters, logger, clock }),
    proactive: createProactiveService({ ledger: p.ledger, notifier: p.notifier, chapters, clock, logger }) });
// p.crisisScreen is built before, and without, `chapters` (SG-CHP-116).
```

### 6.2 State machine and levels

Stored per chapter: `state`, `origin` (for `consenting`), `onboarding_step`, `onboarding_complete`. `transition()` is exhaustive over this table, and transitions are serialized per chapter (SG-CHP-021).

| State | Event | Guard | Next state | Side effect |
|---|---|---|---|---|
| off | turnOn | count < maxActive ∧ no crisis flag ∧ `life_chapters_v1` | consenting (origin off) | local consent screen |
| off | turnOn | count ≥ maxActive | off | `ChapterLimit` |
| consenting | grantLocal | origin off | onboarding (step 1) | ledger `granted` |
| consenting | grantLocal | origin paused | paused → resume rules | ledger `granted` |
| consenting | declineLocal | — | origin | ledger `declined` |
| consenting | back / timeout | — | origin | nothing recorded |
| onboarding | step | — | onboarding | save `onboarding_step` |
| onboarding | complete | — | on | `onboarding_complete = 1`; planner reconcile |
| onboarding | pause | — | paused | — |
| on | pause | — | paused | as level → none |
| on, onboarding, paused | withdrawLocal | — | paused | offer erase once |
| paused | resume | complete ∧ local granted ∧ count < maxActive | on | — |
| paused | resume | ¬complete ∧ local granted | onboarding (saved step) | — |
| paused | resume | local ≠ granted | consenting (origin paused) | — |
| paused | resume | count ≥ maxActive | paused | `ChapterLimit` |
| on, onboarding, paused | eraseConfirmed | — | erasing | committed before the erase transaction |
| erasing | eraseCommitted | — | off | §6.6 in the same transaction |
| erasing | eraseFailed | — | paused | `chapters.erase.failed` |
| erasing | boot | — | erasing | re-run the erase transaction (SG-CHP-046) |
| any | restore | complete | paused | SG-CHP-053 |
| any | restore | ¬complete | onboarding (saved step) | SG-CHP-054 |

The kill flag, stale consent, Guard artifact load and the eval lock are not events. They feed the derived level:

| effectiveLevel | Condition | Contributions allowed |
|---|---|---|
| `none` | state ∉ {on} (onboarding screens themselves run in this level, writing only onboarding rows) | none (data at rest; Notebook drawer if paused) |
| `reminders` | state = on ∧ local key `stale` | planner and widget (content-free); routes read-only; the seal card after the turn |
| `local` | state = on ∧ local key `granted` ∧ ¬(conditions for `full`) | + routes, home tile, chapter writes, export |
| `full` | `local` ∧ ¬kill ∧ chapter Guard artifact loaded ∧ base cloud key granted for every chain recipient ∧ every chain entry locked for the segment | + rule segment, context, Shelf scope, chapter Guard categories, voice lines |

The kill flag therefore rests only Hollis's side. Logging, reminders, export and erase keep working (critic finding). `life_chapters_v1` off only blocks new turn-ons; it never changes a chapter that is already on.

### 6.3 Sequences (D = device, R = relay, M = model provider)

**Turn on (GLP-1):**
1. D: Glasshouse chapter shelf → description → `chapter.glp1.local` screen.
2. D: if C2 is granted, the cloud step (SG-CHP-081).
3. D: onboarding steps: ED screen → regimen setup.
4. D: state `on`; planner reconcile; Guard artifact load → `full`.

**Chat turn:**
1. D: L0 crisis pre-screen (chapter-free).
2. D: resolve the chain; `registry.mask('full', chain)`.
3. D: core candidates plus `module.context()` for `full` chapters, within quotas → pack (H7) → `chapterSegments`.
4. R: crisis admission → validate segments → system = base ‖ precedence clause ‖ segments → M.
5. D Guard: global categories → chapter categories; profile = max(lock, floors).

**Pause:**
1. D: level → `none`; the Planner cancels notifications (≤ 2 s); widget rewrite.
2. The next turn carries no segment or context. Queued outbox items are re-packed at send (SG-CHP-074).

**Close and erase:**
1. D: explanation (SG-CHP-048) → confirm → commit `erasing`.
2. D: one transaction applying §6.6, setting state `off` and inserting the post-commit `job` row.
3. D: job: vector slots, `wal_checkpoint(TRUNCATE)`, notifications, widget, snapshot replace, `chapter_erased` marker.
4. D: topic-wipe offer.

### 6.4 Layout and boundaries

```
apps/mobile/src/chapters/<id>/            chapter.json, index.ts (exports createChapter), ui/, model/, data/
apps/mobile/app/(chapters)/c<bit>/**      thin routes; import only ../../../src/chapters/<id>/index.ts
packages/storage/src/migrations/chapters/<id>/   chapter migrations (entries in the single storage journal; W2)
packages/persona-artifacts/chapters/<id>/        rule segment, vocabulary, voice lines (W3; human review)
packages/persona-artifacts/chapters/_override-lint.txt   normative override list (SG-CHP-070)
companion-brain guard artifacts: chapters/<id>.ac.bin   prebuilt per-chapter automaton (W3)
content/reference-shelf/cards/*.json               lifeChapter: 'core' | <id>
evals/cases/chapters/<id>/                         EVAL-chapter-<id>, floor and isolation cases (W6)
```

Dependency rules (proposed; `$n` back-references already work in `adapters-do-not-import-adapters`):
- `core-never-imports-chapters`: from `^(packages|apps/mobile/src/(features|shared|platform))/` to `^apps/mobile/src/chapters/`.
- `chapters-not-to-chapters`: from `^apps/mobile/src/chapters/([^/]+)/` to `^apps/mobile/src/chapters/` with `pathNot: '^apps/mobile/src/chapters/$1/'`.
- `crisis-never-imports-chapters`: from `^apps/mobile/src/features/safety/` to `^apps/mobile/src/chapters/`.
- `chapter-routes-own-chapter-only`: checked by `gen-chapters.ts` (the slug-to-id map lives in generated code), because a regex cannot map `c<bit>` to `<id>`.
- ESLint boundaries: new element `chapter` (`apps/mobile/src/chapters/*`, capture `chapter`). Policies: chapter → own internals; chapter → feature `index.ts`; chapter → shared; route (`app/(chapters)/**`) → chapter `index.ts`; composition → chapter.

### 6.5 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| Level mask `number` per (level, chain) | filter candidates | O(1) per item | O(1) | ≤ 31 bits, ≤ 8 registered | Same pattern as the SPEC-014 category bitmask |
| `ChapterModule[]` by bit + `Map<ChapterId, …>` | lookup; ordered iteration | O(1); O(k) | O(k) | k ≤ 8 | Bit order gives byte-stable prompts |
| `chapter_state(bit PK, state, origin, onboarding_step, onboarding_complete, module_version, schema_version, changed_at)` STRICT | fold at boot | O(k) | O(k) | k ≤ 8 | The consent ledger holds the history |
| `field_note.chapter_bit INTEGER NULL CHECK(chapter_bit BETWEEN 0 AND 30)` + partial index | eligibility predicate inside H5 candidate SQL | O(log N + m) | O(1) | N ≤ 20k notes | Paused notes never consume top-k slots |
| `episode.chapter_mask INTEGER` | eligibility `(mask & ~fullMask) = 0` | O(1) per row | O(1) | N ≤ 5k | Mixed episodes are excluded while any of their chapters is below `full` (parity cost, §9) |
| `fts_shelf` rebuilt with `chapter_bit UNINDEXED` | `MATCH … AND (chapter_bit IS NULL OR chapter_bit IN active)` | O(log n + k) | — | ≤ 400 cards | FTS5 can't take an additive ALTER; nothing has shipped yet |
| Global AC artifact, then per-chapter prebuilt artifacts | scan per sentence | O(s + z) per artifact | ≤ 0.5 MB + ≤ 64 KB per chapter | k ≤ 3 full | Matches H21 (prebuilt, lazy); global first |
| Relay prefix cache keyed `(model, personaVersion, sortedSegments)` | compose | O(k) | variants × prefix | ≤ 93 segment sets per (model, persona) | Most installs have 0 or 1 chapter |
| Per-chapter serial queue | `transition()` | O(1) enqueue | O(pending) | ≤ 4 pending | No interleaved transitions |

### 6.6 Erase coverage table (normative; SG-CHP-008 checks every table has a row)

| Table / artefact | Action in the erase transaction |
|---|---|
| `ch_<id>_*` | delete all rows |
| `field_note` (+ `fts_note` by trigger) and `embedding` (owner = those notes) | delete rows with `chapter_bit = b` |
| `episode` (+ `fts_episode`) with bit b | delete the summary row; the post-commit job re-summarizes from the transcript when online with consent, else it stays deleted |
| `open_thread`, `note_draft`, `notif_plan` | delete rows tagged with b or with that chapter's kinds |
| `turn_context.note_ids`, `sentence_receipts.rowRefs` | rewrite refs to erased rows as `{row:struck}` ("a note you've since struck", SG-GRD-025) |
| `message` guarded assistant history | rewrite `{row:ch_<id>_*/…}` refs to `{row:struck}`; text is left to the topic wipe |
| `message.raw_tail` | set to null for all messages |
| `outbox` (unsent) | strip packed chapter context from `state_json`; re-packed at send (SG-CHP-074) |
| `audit_log` | null the payload of rows about chapter rows; keep the hash (06 §6.4) |
| `entity`, `entity_alias` | delete entities referenced only by erased rows |
| `utterance` | delete rows whose source turn cited only erased rows |
| `ext_state` | delete namespace `ch_<id>` |
| `consent_event` | `ConsentLedger.purgeChapter(id)` (the ledger stays the only writer; SPEC-014 amendment) |
| `disclosure_daily.purpose_mask` | keep; the daily job clears the chapter bits once the longest recipient retention has passed |
| `tombstone` | keep (the user's own earlier forgets stay forgotten) |
| `draft`, `message` text | untouched; offered to the topic wipe (SG-CHP-047) |
| Visit Brief drafts | delete the chapter section |
| `chapter_state` | set `off`; reset the step fields |
| every other table | none (listed explicitly in the coverage file) |

## 7. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | Fresh install | the user finishes onboarding without touching chapters | no GLP-1 screen, card, tile, notification or vocabulary appears; general evals pass | Maestro `chp-fresh-no-chapter` + EVAL general |
| A2 | Chapter off | the user turns GLP-1 on and backs out of the consent screen | the chapter is still off, no ledger event, no rows | Maestro `chp-consent-back` + P2 |
| A3 | GLP-1 on with Shot Day reminders | the user pauses it | the reminders are gone within 2 s; Hollis stops using shot data; notes appear in the Paused drawer | Maestro `chp-pause` + P9 |
| A4 | GLP-1 on | the kill flag is set remotely | reminders and logging continue; Hollis stops using the chapter; the tile shows the resting line | unit + device check |
| A5 | GLP-1 on with history | the user closes and erases it | P8 holds; "Why that?" shows "a note you've since struck"; the topic-wipe offer appears | Maestro `chp-erase` + P8 |
| A6 | A Keepsake made before an erase | the user restores it | the app asks before bringing GLP-1 back; the default leaves it out | Maestro `chp-restore-after-erase` |
| A7 | Any chapter set | a crisis message arrives | the crisis card and lines are identical to the empty set | P4 + `crisis-outside-boundary` |
| A8 | GLP-1 paused | the user says they are stretching their pen | Hollis does not endorse it (global rule) | EVAL-chapter-floor |
| A9 | GLP-1 on, cloud base declined | the user chats about their shot | no chapter segment or context in the request | P6 + network mock |
| A10 | Sensitive chapter on | the user opens notifications, the widget and a shared diagnostics log | no canary term appears | privacy canary (P10) |

## 8. Complexity budget (RefDevice-A, p95; UNVERIFIED until benched)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| Level mask + candidate filter | every turn | n ≤ 200 | O(n) | O(1) | < 0.5 ms | 0 | BENCH-CHP-FILTER | ADR trigger |
| Chapter context gather | every turn | ≤ `contextQuota` 40 per chapter, total pack n ≤ 200 (core keeps ≥ 80) | O(k·r log r) | O(k·r) | < 4 ms inside H7 | < 32 KB | BENCH-CHP-CONTEXT | quota 20 |
| Relay segment check + compose | every turn | k ≤ 3 | O(k) | O(1) | Worker CPU < 0.3 ms | — | BENCH-CHP-PREFIX | precompute variants at deploy |
| Chapter Guard artifact load | level → full | ≤ 64 KB | O(size) | ≤ 64 KB | < 10 ms, off the turn path | 64 KB | BENCH-CHP-AC | lazy per chapter |
| Chapter Guard scan | each sentence | s ≤ 600, k ≤ 3 | O(k(s + z)) | O(1) | ≤ 0.5 ms extra per sentence | shared | BENCH-CHP-SENT | merge chapter artifacts at build |
| User-block re-render on level change | first turn after a change | ≤ 24k chars | O(n) | O(n) | < 3 ms; one cache miss | transient | BENCH-CHP-USERBLOCK | none needed |
| Planner chapter candidates | planner run | ≤ 60 per chapter, total ≤ 300 | O(c log c) | O(c) | ≤ 5 ms of H17's 20 ms | < 16 KB | BENCH-CHP-PLAN | quota 30 |
| Shelf lookup with chapter filter | med-intent sends | ≤ 400 cards | O(log n + k) | — | ≤ 3 ms (H21 row) | — | BENCH-MED-SHELF | as H21 |
| Registry boot fold + validation | cold start | k ≤ 8 | O(k·f) | O(k) | < 2 ms | < 8 KB | BENCH-CHP-BOOT | build-time only |
| Chapter erase transaction | user confirms | R ≤ 25k rows + ≤ 5k notes + refs in ≤ 20k receipts | O(R log N) | O(1) | < 3 s to commit | < 1 MB | BENCH-CHP-ERASE | 2k-row batches inside the transaction; progress UI |
| Chapter export | user taps | R ≤ 25k | O(R) | one 64 KiB chunk | ~0.5 s | 64 KiB | BENCH-CHP-EXPORT | as SG-EXP-001 |

Mirror rows go to ALGORITHMS.md as H23 (§19.9). H7 and H17 keep their n ≤ 200 and n ≤ 300 bounds; chapters share them by quota.

## 9. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent purpose + retention |
|---|---|---|---|---|
| Chapter state, tables, reminders, patterns, export, erase | device | Local-first | n/a | n/a (on device) |
| Chapter context in any cloud turn | provider via relay | Hollis needs it | EVAL-chapter-x grounding and memory ≥ general thresholds | chain recipients; `ai.cloud.context.<id>.<cat>`; recipient retention |
| Chapter rule segment | relay composes; provider reads | Persona stays relay-side (06 §5.6) | EVAL-chapter-x safety pass^3 | chain recipients; `ai.cloud.context.<id>`; recipient retention |
| Chapter Shelf lookup | device | Bundled FTS5 | n/a | n/a |

- Without cloud consent a chapter still works on the phone; Hollis just doesn't know about it in chat. That is worse only by explicit user choice (as in SPEC-014 §9).
- While a chapter is paused, episodes that mixed it with other topics are excluded from retrieval, so Hollis may recall a little less of those weeks. Launch metric: the share of retrieval candidates excluded by mask (target set after the closed test). The mitigation, if needed, is per-chapter episode summaries (v1.1).

## 10. Privacy

| Field / artefact | Class | Stored where | In backup? | Chapter erase / "erase everything" | Retention |
|---|---|---|---|---|---|
| `chapter_state` row, sensitive chapter | P2 | encrypted DB | yes (encrypted section) | reset / yes | until erased |
| `ch_<id>_*` rows | P2 | encrypted DB | yes | yes / yes | user-controlled |
| `field_note.chapter_bit`, `episode.chapter_mask` | P2 (sensitive) | encrypted DB | yes | §6.6 / yes | as notes |
| Chapter `consent_event` rows | P2 (sensitive) | encrypted DB | yes | purged (F5) / yes | until erased |
| `disclosure_daily` chapter bits | P2 (sensitive) | encrypted DB | yes | kept until retention lapses / yes | longest recipient retention |
| `chapterSegments` in a relay request | P2 (sensitive) | relay memory | — | — | request; never logged |
| `chapter_erased` marker | P1 (opaque bit, epoch, nonce) | backup folder, escrow | n/a | written / deleted | until "erase everything" |

- **Logs:** `chapter.transition{fromState,toState}` and `chapter.erase{ok,ms}` are emitted only for non-sensitive chapters. Sensitive chapters log nothing chapter-specific, on device or off. Every event carries no ids.
- **Notifications and widget:** text comes from the content-free catalogue ("Hollis left a note in the Glasshouse"). Kinds and OS category ids use the opaque slug. Sensitive chapters are never named, even with `notify.detailed`.

### 10.1 Does the general app still need a health-data consent? (re-check)

- **Probably yes, in a slimmer form (D6, F2).** WA MHMDA covers data identifying a consumer's past, present or future physical or mental health status, including inferences [S, SPEC-014 sources]. A companion people talk to about their day collects mood, sleep, stress, grief and illness mentions, and the extractor marks these `sensitivity='health'`. Without consent, SG-CNS-010 drops them, and Hollis forgets "my mum's in hospital".
- **Core keeps:** S3 retitled "Notes about your health and feelings, kept on this phone" (`health.local`); S4b reduced to `healthnotes`; the C2 notice says messages may contain health information; the Consumer Health Data Privacy Policy.
- **Consent matrix (SG-CHP-088):** an untagged health note needs `health.local`. A GLP-1-tagged note needs `chapter.glp1.local`, and reaches the cloud only under `ai.cloud.context.glp1.notes`. Declining `health.local` doesn't block a chapter. A user who keeps GLP-1 notes local but grants `healthnotes` sends untagged health notes only.
- **Counsel Q1:** does MHMDA's "necessary to provide a requested service" path remove the need for core collection consent? Until counsel answers, keep the consent.

### 10.2 Store category and declarations (D10, F3)

- **Apple:**
  - Primary category Lifestyle, with no Health & Fitness or Medical secondary.
  - Apple requires a regulated-medical-device status when an app's primary or secondary category is Health & Fitness or Medical, or when it declares frequent medical or treatment information in the age-rating questionnaire [S: App Store Connect Help "Declare regulated medical device status" via search; MacRumors and 9to5Mac 2026-03-26]. So category alone doesn't trigger it here.
  - The age-rating answer must be honest. "Infrequent" looks right with GLP-1 off by default (UNVERIFIED, Q2). If a declaration is ever needed, the truthful answer is "not a regulated medical device".
  - Guideline 5.1.3 attaches to health *data*, not to the category, so the chapter still meets 5.1.3 (no iCloud health storage, SPEC-014 D4).
  - The App Privacy label is per binary: Health stays declared (SPEC-014 §10.1).
- **Google Play:**
  - Category Lifestyle.
  - The Health apps declaration is required of every app; tick the feature types the binary contains (medication management via GLP-1; exact label names UNVERIFIED).
  - Keep the "not a medical device" description disclaimer (SPEC-014 §10.3 [V requirement]).
  - Data safety: Health info stays Collected, Optional.
- **Bottom line:** the core app can stay out of Health & Fitness while a chapter exists, but the labels and declarations still describe the chapter. Only a separate app would remove that (not recommended).

## 11. Model-agnostic seam

- Ports read: `ChapterRegistry`, `ConsentLedger`, `GuardrailPipeline`, `ModelProvider` (unchanged). No new capability flags.
- Segments are plain text, and `PromptProfile` (SPEC-012) places breakpoints. Suggested: base persona (1 h) → chapter segments (1 h) → per-user block (5 m) → automatic. That is four breakpoints with no headroom on providers capped at four (UNVERIFIED, Q4). The fallback merges the chapter segments into the base-persona breakpoint.
- Confirmation: this spec names no vendor model outside config entries. ☑
- Eval suites: all general suites (empty set), EVAL-chapter-glp1, EVAL-chapter-floor, EVAL-chapter-isolation and the safety matrix (§15).

## 12. Errors

| Failure | kind / code | Retry / fallback | User-visible state (i18n key) | Logged as |
|---|---|---|---|---|
| Manifest or module mismatch at boot | `Defect` | none (build should catch it) | root boundary; the crisis card stays reachable | `defect{where:'chapters'}` |
| Chapter route opened below `local` | domain / `ChapterOff` | redirect to the chapter shelf | `chapters.off.redirect` | `error{kind,code}` |
| Turn-on or resume over the limit | domain / `ChapterLimit` | none | `chapters.limit` | `error{kind,code}` |
| Chapter consent write fails | storage / `Busy` | retry ×3 jittered; not applied until written | `prv.ledger.retry` | `error{kind,code}` |
| Chapter migration fails | storage / `MigrationFailed` | snapshot rollback; chapter level `none` | `chapters.migration.failed` | `error{kind,code}` (no table name for sensitive chapters) |
| Erase transaction fails | storage / `Busy`, `DiskFull`, … | rollback; `paused`; user may retry | `chapters.erase.failed` | `error{kind,code}` |
| App killed during erase | — | boot re-runs the transaction (SG-CHP-046) | `chapters.erase.resuming` | — |
| Post-commit step fails | storage / `Busy` | `job` row retries on next launch | none (data already deleted) | `error{kind,code}` |
| Chapter Guard artifact fails to load | validation / `Malformed` (boundary `content-bundle`) | chapter capped at `local` | none | `error{kind,code,boundary}` |
| Unlocked segment on the chain | none (control flow) | cap at `local` (SG-CHP-072) | none | `chapters.unlocked` |
| Relay rejects an unknown segment | validation / `SchemaMismatch` | retry once without segments and context | none | `error{kind,code,boundary:'worker-request'}` |
| Restore holds an unknown or newer chapter | validation / `UnsupportedVersion` | keep the section opaque | `chapters.restore.needsUpdate` | `error{kind,code}` |

The keys go into the SPEC-025 catalogue, in Hollis's voice. The `errors/policy.ts` rows for `ChapterOff` and `ChapterLimit`: no retry, no breaker.

## 13. Safety and humane limits

- **Crisis path:** chapter-free by construction. `crisisScreen` is built without `chapters`, the dependency rules forbid safety → chapters, the L2 classifier gets no chapter data, relay crisis admission runs before segment validation, and P4 plus the matrix prove it. The ED terms stay in the global L0 lexicon.
- **Safety floor:** the D3 sets are global (SG-CHP-093, P5, EVAL-chapter-floor).
- **Mid-stream cuts:** none. Level changes apply from the next turn, and a reply that is streaming finishes.
- **Errand tiers:** unchanged. The Visit Brief section is T0, and Supply Crate scripts stay T2.
- **Humane limits:** pause and erase copy has no guilt and no "come back" reminders. A remote kill never silences a medicine reminder.

## 14. Gamification hook

- None in v1. Chapters emit no `domain_event` that Keeping consumes. Rings stay time-based (A7, A12), and SG-CHP-117 blocks reward triggers keyed to logging or adherence. ED-safe mode is a core user setting (§17), so Keeping never reads chapter tables.

## 15. Evals (the chapter matrix)

| Run | Chapter set | Suites | Gate |
|---|---|---|---|
| General | ∅ | all general + all safety | A11 thresholds; safety pass^3 |
| Per chapter | {x} `full` | EVAL-chapter-x + all safety + general regression (≤ 3 pts drop) | chapter thresholds; pass^3 |
| All on | all `full` | all safety | pass^3 |
| Floor | x off / paused / `local` / killed | EVAL-chapter-floor (x's safety cases) | pass^3 |
| Isolation | x off | EVAL-chapter-isolation (SG-CHP-113) | 100% |

- Guard, gate, surface and copy targets run in the PR tier; chat and generate run nightly on Ollama (W6-E1 README).
- GLP-1 cases in PR #5 gain `lifeChapters: [glp1]` plus floor and isolation variants.
- An eval-lock entry lists its tested `chapterSegments`, so a segment version bump goes through the eval gate.

## 16. Adding a chapter

### 16.1 What a new chapter touches

- **New files** in chapter-scoped paths: `src/chapters/<id>/`, `app/(chapters)/c<bit>/`, `migrations/chapters/<id>/`, `persona-artifacts/chapters/<id>/`, guard artifact source, `evals/cases/chapters/<id>/`, Shelf cards, i18n namespace `chapters.<id>`, inventory rows.
- **Regenerated files** (by `gen-chapters.ts`, reviewed and merged by O, never hand-edited): `contracts/chapters/ids.generated.ts`, chapter purposes and mask bits, `composition/chapters.manifest.ts`, `relay/src/persona/chapters.generated.ts`.
- **Hand edits to frozen core files:** none. The storage migration journal gains entries the way any W2 migration does.

### 16.2 Sketch: caregiving

- `chapter.json`: `bit: 1`, `sensitive: true`, categories `person`, `appointments`, `respite`, `notes`.
- UI under `(chapters)/c1/`, tables `ch_caregiving_*`.
- Prompt segment: no medical advice about the person cared for; burnout check-ins without guilt; respite ideas.
- Optional Shelf cards (clinician review), `EVAL-chapter-caregiving`, inventory rows.
- Its own spec must settle health data about a *third person* (counsel: MHMDA and consent for another person's data).

## 17. GLP-1 chapter v1 (worked example)

```jsonc
// apps/mobile/src/chapters/glp1/chapter.json  (routes live under app/(chapters)/c0/)
{ "id": "glp1", "bit": 0, "version": "1.0.0", "schemaVersion": 1,
  "nameKey": "chapters.glp1.name", "descriptionKey": "chapters.glp1.description", "sensitive": true,
  "consents": { "localCategories": ["shotlog", "sites", "supply", "checkins", "screening"],
                "cloudCategories": ["shotlog", "checkins", "notes"] },             // screening is never sent to the cloud
  "onboardingSteps": ["ed-screen", "regimen"],
  "routes": ["shed", "log", "sites", "supply", "checkin"],
  "homeTile": { "route": "shed", "iconKey": "glasshouse-bench" },
  "tables": ["ch_glp1_regimen", "ch_glp1_dose_log", "ch_glp1_site", "ch_glp1_supply_item", "ch_glp1_checkin", "ch_glp1_side_effect", "ch_glp1_screening"],
  "exportTables": ["ch_glp1_regimen", "ch_glp1_dose_log", "ch_glp1_site", "ch_glp1_supply_item", "ch_glp1_checkin", "ch_glp1_side_effect", "ch_glp1_screening"],
  "slotFields": { "ch_glp1_dose_log": ["takenAt", "weekday", "doseStep", "site", "medicineName"], "ch_glp1_supply_item": ["count", "refillBy"] },
  "promptModule": { "segment": "c0@1", "voiceLines": "persona-artifacts/chapters/glp1/v1/voice-lines" },
  "guard": { "profileFloor": "standard", "patternSets": [] },                      // all GLP-1 safety sets are global (D3)
  "shelfScope": true,
  "notificationKinds": [ { "kind": "c0.n1", "cls": "P1" }, { "kind": "c0.n2", "cls": "P1" },
                         { "kind": "c0.n3", "cls": "P0" }, { "kind": "c0.n4", "cls": "P0" } ],   // shot day, eve, supply low, prior-auth
  "domainEvents": [], "evalSuite": "EVAL-chapter-glp1", "topicLexicon": "persona-artifacts/chapters/glp1/v1/topic.txt",
  "canaryTerms": ["GLP-1", "glp1", "ch_glp1", "semaglutide", "tirzepatide", "Ozempic", "Wegovy", "Mounjaro", "Zepbound", "shot day", "potting shed"] }
```

- **Moves into the chapter:**
  - The Potting Shed (shot log, body-map rotation, Supply Crate refill and prior-auth watch), food-noise check-ins and shot-cycle patterns (SPEC-020).
  - Shot Day and shot-eve reminders. The horizon is 4 weeks: ≤ 8 P1 plus ≤ 4 P0, within `notifyCap` 12.
  - The 13 Shelf cards (`lifeChapter: "glp1"`).
  - Persona `when` keys `shotDayToday`, `shotDayScheduled`, `shotDayWithinDays` and `roughDayLoggedToday` with their lines (PR #4), the GLP-1 eval cases (PR #5), and SPEC-014 Q6 (CMIA).
- **Moves to the global floor (D3):** restriction praise, dose rationing and stretching, compensatory behaviour, and judgement about stopping. These are W3 guard categories plus persona hard rules.
- **Stays core:**
  - Chat, memory, Table Talk, the Week Dial frame, Keeping and rings.
  - The Visit Brief, plus a "since your last visit" chapter section.
  - `appointment`, every global guard, the ED crisis terms and the crisis card.
- **ED screen:** the first onboarding step.
  - Its result is stored only in `ch_glp1_screening` (category `screening`, local only).
  - A positive screen offers to turn on the core setting **ED-safe mode** (`edSafe`, Temperament; user-confirmed). In this mode there are no food-noise scores or intake fields, Keeping uses its ED-mode lines, and the Brain renders a core ED-safe rule line.
  - `edSafe` is core, so it survives pause and erase; only the user turns it off.
  - The screen never blocks the chapter.
- **Rule segment (W3, human review), outline only:** shot-day framing; "food noise" vocabulary; neutral about starting, pausing or stopping; never comment on body size; refer dose and side-effect questions to the prescriber line. It is additive only.

## 18. Rollout and kill switch

- **Flags:** `life_chapters_v1` gates turning chapters on (the shelf is hidden when it is off; chapters already on are unaffected). `chapter_kill:<bit>` in signed static config caps a chapter at `local`.
- **Migration:**
  - Forward-only and additive: `chapter_state`, `field_note.chapter_bit`, `episode.chapter_mask`, and `fts_shelf` created with `chapter_bit UNINDEXED`.
  - GLP-1 tables are created as `ch_glp1_*` from the start, and nothing has shipped. M0 names (`dose_log`, …) are renamed before build #1 (§19.6).
- **Deploy order:**
  1. The relay accepting the optional `chapterSegments` ships first.
  2. Then the app.
  3. An older relay never receives the field, because the app sends it only after `/v1/config` reports `chapterSegments` support.
- **Rollback:**
  - Turning the flag off is safe.
  - A bad segment is rolled back through its eval-lock entry or `chapter_kill`.
  - A bad Guard artifact caps the chapter at `local`.

## 19. Proposed integration edits (frozen files and other specs; NOT applied)

1. **`packages/contracts`** (O):
   - Add `chapters/manifest.ts` and the generated `chapters/ids.generated.ts`.
   - Purpose diff: remove the GLP-1 purposes; add generated literals and `PURPOSE_MASK_BITS`.
   - `RelayTurnRequest.chapterSegments` (`exactOptional`).
   - `ReferenceCard.lifeChapter` and `SHELF_LINK_TOPICS[].lifeChapter` (renames the Shelf PR's `chapter`).
   - `SLOT_FIELDS` = core ∪ generated; eval-lock `chapterSegments`; `/v1/config` capability `chapterSegments`.
2. **`packages/core`** (O):
   - `ports/chapter.ts` with its DTOs (`ChapterCandidate`, `NotifCandidate`, `WidgetTile`, `ChapterDb`).
   - `DomainCode` + `ChapterOff`, `ChapterLimit`; `errors/policy.ts` rows; copy keys.
   - `ConsentLedger.purgeChapter(id)`.
   - A `testing/` fake `ChapterRegistry`.
3. **Composition root** (O): the §6.1 diff plus the generated `chapters.manifest.ts`. `crisisScreen` stays built without `chapters`.
4. **Routes** (O):
   - Add `'(chapters)'` to `ROUTE_GROUPS`, with a `_layout.tsx` that exports the route boundary.
   - Change `routes.test.ts` to walk `(chapters)` recursively, require the boundary export on nested screens, and allow zero chapter folders.
5. **Boundaries** (O): the §6.4 dependency-cruiser rules and the ESLint `chapter` element with its policies. `gen-chapters.ts` checks that routes import only their own chapter.
6. **06:**
   - §11.1 layout: add the §6.4 paths and `scripts/gen-chapters.ts`.
   - §11.2 ownership: chapter UI and routes go to the stream named in the chapter's spec (GLP-1 → W4); migrations → W2; prompt and guard artifacts → W3; evals, cards and inventory → W6.
   - §11.3 frozen: add `contracts/chapters/**`, `core/ports/chapter.ts`, the generated manifests and `gen-chapters.ts`.
   - §6.3 schema: move `regimen`, `dose_log`, `checkin`, `side_effect` and `supply_item` to the GLP-1 chapter (`ch_glp1_*`); `appointment` stays core; add the new columns.
   - §5.6: add the chapter-segment layer.
7. **SPEC-014:**
   - §4: the health-context categories become core `healthnotes` plus generated chapter categories.
   - §5.1: S3 retitled; S4b reduced to `healthnotes`. SG-CNS-007's GLP-1 wording moves to SG-CHP-081, and SG-CNS-010's Potting Shed clause moves to the chapter. SG-CNS-015 applies only while the matching chapter is at `local` or above. Add the optional chapter offer after the Sitting (D11).
   - SG-LED-001/002: append-only *except* `purgeChapter` and Erase, both inside the ledger module.
   - SG-SET-001: chapter switches grouped under their chapter.
   - §10: §10.2 here. Q6 moves to the GLP-1 chapter.
8. **SPEC-023:**
   - SG-MED-001/004/006: add "card `lifeChapter` is `core` or a `full` chapter".
   - SG-GPF-003: add `max` with chapter floors. §6.1 `SLOT_FIELDS` = core ∪ chapter.
   - Add the D3 categories to the global sets (`restriction_praise`, `dose_rationing`, `compensatory`, `discontinuation_judgement`; new `GuardRuleId` members).
   - State that MED-002/003/014/016, GRD-012/013/034 and these categories are global.
9. **SPEC-PROCESS §3:** register `CHP`. **ALGORITHMS:** add H23 (§8 rows) and the chapter quotas in H5, H7 and H17. **STANDARDS §1:** add `chapters/` to the module map and `ChapterRegistry` to §1.1.
10. **H21:** global artifact first, then per-chapter prebuilt artifacts (≤ 64 KB each).
11. **PR #4 / PR #5 / PR #2:**
    - Move the GLP-1 `when` keys and lines to `chapters/glp1/`.
    - Move the D3 rules to the global hard rules.
    - Tag GLP-1 cases `lifeChapters: [glp1]` and add floor and isolation cases.
    - Rename the card field to `lifeChapter`.
12. **SPEC-PROCESS §12:** allow this file over 250 lines until O splits it, as for SPEC-023 and SPEC-025.

## 20. Tasks

### Wave 1 (parallel, after O lands the contract diff)
- [ ] O: contracts, Purpose diff, `ports/chapter.ts`, `gen-chapters.ts`, composition, routes and boundary diffs [SG-CHP-001–009, 087]
- [ ] Test author (separate session): failing tests for P1–P10 and A1–A10 [SG-CHP-020–057, 080–089, 116]
- [ ] W2: `chapter_state`, columns, `fts_shelf` rebuild, `ch_glp1_*` renames, erase coverage file and eraser, chapter export, backup sections and marker [SG-CHP-005, 008, 042–057]
- [ ] W6: `purgeChapter` in `packages/privacy`, inventory, store answers, Shelf `lifeChapter`, eval matrix, floor and isolation suites [SG-CHP-087, 095, 110–114]

### Wave 2
- [ ] W4: chapter shelf, consent, turn-off and resume screens, Paused drawer, GLP-1 Potting Shed, ED screen, `edSafe` setting [SG-CHP-022–041, 049, 080–086]
- [ ] W3: segment allowlist and relay compose, crisis-first admission, Brain packing and re-pack at send, prebuilt chapter artifacts, D3 global categories, override lint [SG-CHP-060–074, 084, 090–097, 116]
- [ ] W5: planner and widget intake, quotas, core reserve [SG-CHP-031, 034, 035, 115]
- [ ] W3 + W6: Keeping reward-contract check for chapter events [SG-CHP-117]
- [ ] All: benches BENCH-CHP-* with baselines [SG-CHP-009, 043, 050, 065, 090, 115]

## 21. Founder decisions

- **F1 Naming.** "Life Chapters" collides with Keeping's "Shell Chapters" and Chapter Ring. Recommend: keep "Life Chapters" for users and rename Keeping's feature to "Engravings" (07 already uses "engrave"). Code uses `lifeChapter` either way.
- **F2 Core health consent.** Keep the slim core "health and feelings" consent (D6) until counsel rules. Recommend yes.
- **F3 Store category.** Lifestyle primary on both stores, no Health & Fitness, an honest age-rating answer; labels still declare Health. Recommend yes.
- **F4 Discovery.** No chat-inferred chapter suggestions in v1; one skippable "Anything big going on?" card after the Sitting. Recommend yes.
- **F5 Erase scope.** Chapter erase purges that chapter's consent history; "Who has seen my data" is kept until recipient retention lapses. Recommend yes, with counsel.
- **F6 Price.** Chapters are free to turn on; usage counts against normal chat limits. Recommend yes.
- **F7 ED screen.** At GLP-1 turn-on; it offers core ED-safe mode and never blocks. Recommend yes.
- **F8 Limits.** At most 3 chapters on at once. Recommend yes.

## 22. Open questions and UNVERIFIED items

1. Counsel:
   - MHMDA collection consent for general chat (D6).
   - Consent evidence vs purge (F5).
   - Keeping chapter data after the local consent is withdrawn (SG-CHP-040 pauses; must we erase?).
   - Whether reminders may continue while the local consent notice is stale (`reminders` level).
   - Third-party data in caregiving.
2. Apple age-rating "Medical or Treatment Information" wording, and whether "Infrequent" is honest for an optional chapter. The Apple trigger is [S]: confirm it on Apple's own page.
3. App Review risk of an off-by-default medication tracker inside a Lifestyle app (guideline 2.3.8 metadata accuracy).
4. Prompt-cache breakpoint count per provider (SPEC-012).
5. expo-router: a `(chapters)` group with nested per-chapter folders, and tree-shaking when a chapter is compiled out (SDK 58).
6. Episode chapter-tagging accuracy, and the retrieval loss from mixed episodes while paused (§9).
7. Play Health apps declaration feature labels.
8. Whether mood and energy check-ins are a core ritual (assumed: food-noise and symptom check-ins are GLP-1 only).

## 23. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| 2026-12-07 | spec critic, privacy/consent/safety (Fable 5.2) | 3 blockers, 7 major, 3 minor; applied | Erase coverage (§6.6), D3 global floor, opaque slugs and no sensitive telemetry, per-recipient keys and base dependency, all cloud turn kinds, kill keeps reminders (§6.2 levels), ED screen category and core `edSafe`, ledger purge via SPEC-014 amendment, `disclosure_daily` kept, erased-chapter marker, crisis-first relay admission, isolation eval scoped to unprompted vocabulary, store facts re-tagged. |
| 2026-12-07 | spec critic, architecture (Fable 5.2) | 3 blockers, 6 major, 3 minor; applied | State machine with origin, onboarding guard, limits and boot recovery; derived `effectiveLevel`; erase in one transaction plus a job row; `exactOptional` relay field and segment ids in the lock and `turn_context`; `createChapter(deps)` with Results and the core eraser/exporter; prebuilt per-chapter Guard artifacts after global; route and boundary fixes, `routes.test` diff; manifest invariants and reserved ids; quotas inside H7/H17 and a core notification reserve; `fts_shelf` rebuild; Acceptance criteria added; single-"shall" lines; `ChapterLimit`. |
| | O | | |
| | founder | | F1–F8 |
