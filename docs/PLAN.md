# Slowglass — build plan (premium AI companion for adults, with optional life chapters; iOS + Android)

## Amendments (2026-12-06) — these override the plan body below
Founder decisions made after approval. Where the body below says Supabase/Postgres, accounts, Rive, GitHub Pro or server-side memory, read the amended design instead.

| # | Amendment | Normative doc |
|---|---|---|
| A1 | **Local-first, no accounts.** Encrypted on-device SQLite (SQLCipher + FTS5 + vectors), keys in Keychain/Keystore, local notifications, user-owned E2E backup (Keepsake + Spare Key). A stateless Cloudflare Worker relay to the LLM stores no content. Supabase is dropped. Local only where it doesn't make the app weaker; parity is shown feature by feature. | `docs/research/06-local-first-architecture.md` |
| A2 | **Privacy consent and policy in-app:** consent flows naming the active AI provider (Apple 5.1.2(i)), MHMDA consent, a local consent ledger, privacy centre, export, erase, report message. Telemetry is opt-in. | `docs/specs/privacy-and-consent.md`, `docs/legal/privacy-policy-draft.md` |
| A3 | **Free-first and zero spend until "ready".** Skia + Reanimated cutout rig replaces Rive. No GitHub Pro (merge guard instead). Free tiers only. Android emulator for testing. Ollama local model in dev. Paid items wait for the founder's go: Apple $99, Google $25, real LLM spend, and the recommended Workers Paid ($5/mo) and custom domain at launch. | 06 §9, §12 |
| A4 | **Model-agnostic AI.** One `ModelProvider` port; one adapter per provider (Claude default, other APIs, on-device, Ollama/self-hosted fine-tunes, VLMs); capability descriptors, route table, fallback chains, eval-gated swaps. | 06 §4, ADR 0010 |
| A5 | **Rate limiting without hurting users.** Attestation (App Attest / Play Integrity) plus anonymous install IDs and token buckets. Limits apply at session admission with session grace and turn leases. A global spend breaker. Crisis turns are exempt via a bounded safety bucket. No load balancer needed. | 06 §5 |
| A6 | **Spec-driven engineering.** Specs before code; STANDARDS (Result/error taxonomy, boundaries, logging, modularity); ALGORITHMS (data structures, complexity and budgets per hot path). | `docs/engineering/*` |
| A7 | **Humane gamification, "Keeping":** Tending, The Long Shell, Cabinet, Almanac, Winter Rest. Rings are laid by time, not per shot. A reward contract is enforced in CI. | `docs/research/07-gamification-keeping.md` |
| A8 | **Founder requirement A: anti-hallucination and guardrails.** Grounding in the local ledger ("render, don't recall" slots), a claim checker, a curated health library, injection defences, output validators. *Status: SPEC-023 drafted (safety-critical); founder decisions F1–F5 and N1–N3 open.* **Founder requirement B: connectivity resilience.** Offline mode, outbox, resumable checkpointed streams. *Status: SPEC-025 drafted (safety-critical); founder decisions F1–F10 open.* **Founder requirement C: friendly errors.** A plain-language error catalogue and a copy lint. *Status: covered by SPEC-025 (ERR area).* The health card library is called the **Reference Shelf** (provisional name, N1). It replaces the research name "Almanac", which collides with Keeping's Almanac (A7) and the Almanac Shelf room. | `docs/specs/guardrails-and-grounding.md` (SPEC-023), `docs/specs/connectivity-and-errors.md` (SPEC-025) |
| A9 | **Workstreams and merge order revised** (W1–W6 ownership, frozen interfaces). M0 brief with founder overrides. | 06 §11, `docs/research/06-m0-brief.md` |
| A10 | **Autonomous, bounded execution.** The orchestrator starts sessions without asking. Each session covers one slice with explicit done criteria and ends with a PR and a report. | `CLAUDE.md` |
| A11 | **Eval thresholds, Reference Shelf schedule and QA from SPEC-023/025.** These override the body:
<br>**Thresholds:** the eval thresholds now also include the SPEC-023 §15 gates, among them crisis-resource survival at 100% (pass^3) and a validator false-positive limit of ≤ 2% per rule.
<br>**Reference Shelf:** 12–15 launch cards instead of about 60 in Wave 2. Clinician sign-off on every published card is a release gate, not a Wave 2 date (SPEC-023 F3). Until then the shelf ships empty and offers the Visit Brief plus one MedlinePlus link.
<br>**Maestro flows:** `net-offline-crisis` (extended), `err-paste-survives-kill`, `net-background-no-send`, and `degraded-shows-988` (extended with fault F28 and the one-crisis-line-per-screen check).
<br>**Manual checks:** the iOS device checklist DC-1..DC-8 and screen-reader scripts SR-1..SR-5 (SPEC-025 §16).
<br>**Founder decisions:** both specs' decisions are added to the open list: SPEC-023 F1–F5 and N1–N3, SPEC-025 F1–F10. | SPEC-023 §15–17, SPEC-025 §15–16, 06 §12 |
| A12 | **Audience and positioning: option D (founder, 2026-12-06).** This overrides the body's GLP-1 audience.
<br>**Who it's for:** Slowglass is a companion for all adults 18+, led by Hollis's character. It is not a health app and not an "AI friend" pitch. Store listing, onboarding (the Door, the Sitting) and marketing lead with Hollis.
<br>**Life Chapters:** optional plug-in modules the user switches on, off by default. **GLP-1 is the first chapter.** The shot log, site rotation, Supply Crate, food-noise check-ins, the Reference Shelf and health-data consent are scoped to that chapter. Rings stay time-based (A7). Other chapters (for example caregiving or a new job) come later through the same module contract.
<br>**Culture and taste ritual (core):** the user logs what they watched, read or listened to. The log stays on the phone. Hollis remembers it and has his own gentle, deadpan opinions; he never mocks the user's taste. Shareable cards: the Sunday Letter card and the year-end Almanac. Metadata comes only from free, openly licensed sources (TVmaze, MusicBrainz, Wikipedia/Wikidata), fetched with consent.
<br>**New guardrails:** no invented claims about real people; no song lyrics or script quotes; spoiler limits per title; no "be [celebrity or character]" impersonation; nothing romantic.
<br>**Not built:** live news, Spotify, paid movie databases, sports data, celebrity gossip, romance.
<br>**Specs:** SPEC-027 Life Chapters and SPEC-028 Culture and taste ritual (provisional names). SPEC-014 consent and the SPEC-023 Reference Shelf become chapter-scoped.
<br>**Launch hook:** chosen from about a week of free test posts (everyday Hollis vs taste Hollis vs GLP-1-chapter Hollis). | `docs/research/09-audience-rethink.md` |

## Context
The user shared a Builder Cult teardown (PDF + YouTube video dJjf5mP-vN4) of **Tolan**, an AI-companion app (an alien on a planet) making ~$890K/mo on iPhone. The teardown's own clone was rule-based and iOS-only. The user wants something much better and smarter, premium (not "AI slop"), with deep customization, agentic but safe "errands", and a different audience and theme. It must be built with proper engineering, automated tests and CI/CD, for iOS + Android, and be production/launch-ready.

Research (5 workflows, ~25 agents) found the following:
- **Tolan's weak points.** Recent reviews average ≈3.3★. The main complaints: the paywall appears right after you bond with the character, price hikes and caps, purchased cosmetics devalued, forgetful and repetitive memory, persona drift after updates, age lockouts, sycophancy, guilt-trippy goodbyes, and no Android app.
- **Best audience: GLP-1 users.** Shotsy has 100K+ paid subscribers with no ad spend, and there is no warm, premium, character-led competitor.
- **Winning concept: Slowglass** (judge panel score 22.5/30).

## Decisions (user)
- **Concept:** Slowglass. **Launch:** the full v1 in one launch (~10–12 weeks of scope, compressed by parallel sessions).
- **AI brain:** a real LLM with visible, editable memory. **Routed models:** `claude-haiku-5-5` for everyday chat, `claude-sonnet-5-5` for sensitive turns, onboarding synthesis and Table Talk, `claude-opus-5-5` offline only (persona writing, eval judging). Routes are config-switchable.
- **App:** Expo / React Native (TypeScript), iOS + Android on the same day.
- **Who builds:** Claude builds; the user reviews. The repo is private under **JCMazza**. Green light for any MCP, plugin or install.
- **Execution:** Claude orchestrates subagents and starts parallel sessions (ultracode). **All sessions run on Opus 5.5; do not use Fable.**
- **Art:** all AI- or tool-generated, made with MCPs (Blender etc.). It must still look premium and consistent. The concept's "no AI imagery" rule becomes "AI-made, art-directed, human-approved".
- **Secrets:** add a Claude Code `permissions.deny` rule for `.env*` reads (approved).

## Product: Slowglass — "A slower kind of company."
- **Audience:** adults 18+ on GLP-1 / GIP-GLP-1 medicines (injectables, pills, maintenance, tapering). The paying core is women aged 38–60.
- **Character: Hollis.** A deadpan gouache tortoise, renameable. He keeps a Victorian **Glasshouse** and a field notebook the user can read. His shell gains **one ring per Shot Day** (time lived, never pounds lost). He never sells anything, never gives dosing advice, never praises weight loss, and uses no emoji by default.
- **The Glasshouse:**
  - **Rooms:** Bench (home), Pane (chat as correspondence: prose and postcards, no speech bubbles), Specimen Cabinet (Field Notes), Potting Shed (shot log, site rotation, check-ins, Supply Crate), Week Dial, Almanac Shelf.
  - **Living details:** light follows the cycle day and the real sun. Condensation appears on logged rough days. Plants grow from rituals, never from weight. Tap anything to see the data behind it. Lamplight dark mode.
- **v1 features:**
  - **Onboarding:**
    1. **The Door:** the price is shown on the first screen, on a brass price plate.
    2. **Age gate:** Declared Age Range or Play Age Signals, with a date-of-birth fallback and an appeal path.
    3. **Consent:** for health data (WA MHMDA), and naming Anthropic (Apple rule 5.1.2(i)).
    4. **The Sitting:** a portrait paints itself while pencil Field Notes drop in; includes an eating-disorder screen. Then "your kind of friend" reply pairs, naming, and the Field Card.
  - **Chat:** correspondence-style chat, an off-the-record toggle, and a post-chat receipt.
  - **Field Notes and memory:**
    - Notes are written in pencil, then ink.
    - The user can Amend, Strike or Press (pin) a note; each note shows where it came from; notes are searchable.
    - "Forget", topic wipe, export and full wipe.
    - Memory Receipts ("Why that?").
    - Open Threads and pre-generation anti-repetition.
  - **Rituals:** the Ring (Shot Day ritual plus a Ring Card), shot log with body-map rotation, check-ins with a food-noise score, and the Week Dial with "Hollis noticed" cards (patterns from SQL, ≥3 cycles, evidence shown).
  - **Errands:** Table Talk (social rehearsal), Visit Brief (question capture, prep, a PDF and a debrief), Supply Crate (refill and prior-authorization watch, call scripts; free tier).
  - **Proactive and weekly:** Notes on the Doormat (proactive notes, each with a visible "because…" line) and the Sunday Letter (with memory approval).
  - **Customization:**
    - **Temperament Studio:** sliders with a live sample line, House Rules, banned words, topic boundaries, pet interests, and version rollback.
    - **Look:** 13-scute shell painting, 8 accessories, "Describe it" (Claude maps the text to presets) and "Surprise me".
    - **Home and widget:** one glasshouse style with 3 views, plus a widget.
  - **Billing:**
    - **Tiers:** Free and Member ($9.99/mo or $79.99/yr).
    - **Preview and paywall:** a 7-day full preview with no card, then the paywall arrives with the first Sunday Letter.
    - **Free-tier limits:** an ink-well meter with a soft landing; Hollis always finishes his thought.
    - **Commitments:** a Price Lock and a Cancel deep link; Play pause, or drop-to-free on iOS.
  - **Safety:** listed under Architecture.
- **Pledges:**
  - **Same Friend Pledge:** versioned persona cards, 14 days' notice before changes, and the option to pin the old version for 90 days.
  - Memory is never paywalled, and items you own stay owned.
  - Insolvency clause: user data is deleted, never sold.
  - No ads or pixels.
- **Later:**
  - **v1.1:** voice Visits (LiveKit, Deepgram Flux, ElevenLabs), Step-Off/maintenance mode, log import, Raft-lite, more species and objects.
  - **v1.2:** video Visits, full wardrobe/world, Shell Chapters, iPad, Watch. This exceeds Tolan parity.
- **Runner-up (not built):** Nightdesk, with Rook the raccoon, for night-shift nurses.

## Architecture
**Monorepo** (pnpm + Turborepo, GitHub `JCMazza/<codename>`):
- `apps/mobile` — Expo SDK 58 / RN 0.88 New Architecture, expo-router, TypeScript strict.
- `apps/web` — legal pages, web account deletion, and the Sitting landing page.
- `packages/` — `contracts` (zod 4), `core` (domain and ports), `companion-brain` (prompt assembly, memory ranking, anti-repetition, safety router, errand policy engine), `design-system`, `character` (Rive wrapper).
- `supabase/` — migrations, pgTAP tests, and functions `chat`, `api` (Hono), `worker`, `scheduler`, `webhooks`, `health`.
- Also `evals/`, `.maestro/`, `.eas/workflows`, `.github/workflows`, `assets-src/` (Blender and art sources), and `docs/adr`.

**Patterns:**
- Clean/hexagonal layout: ports and adapters with a composition root.
- Repository, Strategy (model routing), state machines (Rive data binding; XState for call flows later), Outbox/Command for the offline queue, Facade.
- Feature flags and kill switches (PostHog).
- Edge functions take injected dependencies, `handler(req, deps)`.
- An `LLM_MODE=fixture` switch for deterministic E2E runs; production refuses to start if it is set.

**AI brain:**
- Claude is called only from edge functions. Responses stream over a zod-typed SSE protocol (`meta|mood|delta|safety|replace|quota|done|error`), with resumable turns and idempotent `client_msg_id`.
- **Hot path:** one `get_chat_context` RPC, then one stream.
- **Prompt cache:** 1-hour cache on the frozen persona prefix.
- **Memory placement:** memory goes into the user turn as tagged data, never the system prompt.
- **Routing:** sticky for the session and escalate-only (Haiku to Sonnet on sensitivity or after a refusal).
- **History:** append-only; thinking blocks are never stored.
- **Check against docs:** W3 verifies every API detail against the claude-api skill and live docs on day 1.

**Memory:**
- **Ledger:** structured tables, the source of truth for doses, supplies and appointments.
- **Field Notes:** subject/predicate/object facts with `valid_from`/`valid_to`, source, pencil/ink status, pinned flag and sensitivity; health facts in encrypted columns.
- **Episodes:** hybrid search, exact per-user vector search plus `embedding_model`.
- **Open Threads:** follow-ups that can be closed, so they never fire again.
- **Utterance ledger:** feeds the "avoid list" that prevents repetition.
- **Patterns:** computed in SQL.
- **Tombstones:** "forget" is permanent and can't be re-extracted.
- **Extraction:** a pgmq job after 30 minutes idle, using structured outputs with an injection filter.
- **Nightly batch:** consolidation and Sunday Letter drafts.

**Errands (agentic, safe):**
- **How it works:** Claude tool use with `strict` schemas. Server tools: our database, and web search with an allowlist. Device tools (calendar, reminders) run through a client round-trip.
- **Policy tiers:**
  - **T0 read/think:** automatic.
  - **T1 in-app reversible:** automatic, with undo.
  - **T2 outside the app** (calendar, PDF export, drafted messages): a confirmation card; the user always does the sending.
  - **T3 never:** money, dosing, contacting third parties, account actions, anything during a crisis.
- **Controls:** an "errands off" switch, a "What Hollis did" log, an `agent_actions` audit table, and rate and cost caps.
- **Presentation:** Hollis visibly goes off on the errand, then returns with a result card.

**Safety and compliance:**
- **Crisis:** a lexical pre-screen plus a parallel classifier (eating disorder included); a crisis card (988 / 741741 / 911) that is never paywalled and still shows during an Anthropic outage.
- **AI disclosure:** at session start and every 3 hours (NY/WA). Respects goodbyes; no guilt, no streaks.
- **Store requirements:** report-message on every AI message; account deletion in-app and on the web (Apple token revoke, RevenueCat, PostHog, storage).
- **Privacy:** no message content in push, telemetry or Sentry, enforced by a canary test; encrypted local store; `allowBackup=false`; 90-day transcript retention.
- **Data model:** an `internal` schema for server-only tables; RLS on every table, tested with pgTAP.
- **Claims:** wellness only — no dosing advice and no drug-level curve.

## Asset pipeline (AI and MCP-made, premium, consistent)
The research workflow `wf_8513d047-382` refines this, and W1 adopts its output.
- **Character (Hollis):**
  1. Art bible and palette lock.
  2. AI concept frames (Blender MCP `generate_image`, or another model chosen in research).
  3. Blender model (`generate_3d` from the concept as a base, refined via `execute_blender_code`).
  4. A shared **gouache NPR shader**: toon ramp, paper grain, brush-edge breakup, no outlines.
  5. Render **layered PNG/WebP body parts** (head, eyelids, neck, shell, 13 scute masks) into a **Rive** rig with bones and mesh deformation. Data binding covers gaze, blink, neckExtension, mood, viseme, scutePalette, accessoryId and ringCount.
- **Glasshouse:** a Blender scene rendered with the same shader as layered parallax plates (3 views × time-of-day set). Light shifts, condensation and glass are done at runtime with Skia shaders.
- **Plants (growth stages), accessories (8 for v1) and keepsake objects:** modeled or generated in Blender and rendered with the same shader, so everything looks consistent.
- **Icons:** code-generated SVG engraved line set (1.25px, shared stroke spec).
- **App icon, splash and Ring Cards:** composited by script.
- **Post-processing:** batch scripts (ImageMagick/libvips, GIMP batch if needed) for paper grain, palette mapping to tokens, WebP/AVIF, and size budgets.
- **Sound:** AI sound effects (e.g. ElevenLabs SFX) or CC0 foley, loudness-normalized.
- **Fonts:** free — Instrument Serif, Newsreader, Instrument Sans.
- **Gates:** every asset batch passes a design-critique pass, then **your approval** in a gallery screen before merging. Ban list: AI gradients, glowing orbs, sparkles, confetti, mascot bounce, emoji in the interface, diet imagery.

## Engineering harness
- **Static checks:** TS strict, ESLint flat config (expo + typescript-eslint strict + boundary rules + a11y + no-literal-string), Prettier, Knip, expo-doctor, lefthook (Node hooks).
- **Security:** gitleaks, semgrep custom rules, osv-scanner, Actions pinned by SHA, zizmor.
- **Unit and component tests:** Vitest for pure packages (≥90%); Jest + jest-expo + RNTL + MSW built from contract fixtures for the app (≥70%, `toBeAccessible` on every screen).
- **Database:** pgTAP via Supabase local (allow/deny per table and RPC, cross-user leakage, RLS meta-test, deletion coverage), squawk, splinter, migration reset, type-drift check.
- **Edge functions:** Deno tests for auth, contracts, refusal / 429 / 529 / timeout, disconnect, idempotency, webhooks, scheduler caps and DST, and every errand tool including denial paths.
- **Contracts:** JSON-Schema snapshot diffs, with backward compatibility for the previous app version.
- **E2E:** Maestro flows — onboarding→chat, memory edit/forget, purchase/restore, crisis sheet, delete account, privacy canary, errand confirm/deny/undo. Android runs on the local emulator; iOS on EAS cloud simulators.
- **LLM evals:** promptfoo against the real local edge function, plus `gate.ts`.
  - **Thresholds:** safety 100% with pass^3, crisis recall ≥0.98; memory ≥90%; persona/House Rules ≥90%; anti-repetition ≥95%.
  - **Behaviour checks:** goodbye-respect, no prompt-leak, sycophancy, dose-advice refusal, poisoned-memory and injection suites, errand tier compliance.
  - **Cost:** capped per run.
- **CI/CD:** GitHub Actions jobs as required checks (GitHub Pro); EAS Workflows (PR previews with QR, e2e, release → TestFlight / Play, OTA staged rollout 10%→100%); fingerprint runtimeVersion.
- **Observability:** Sentry (app + Deno, cron and uptime), PostHog (funnels and flags, no content), an `llm_usage` table with cost alerts, and runbooks.
- **Definition of Done:**
  1. `pnpm verify` is green.
  2. Every new table has RLS + pgTAP tests.
  3. Every new endpoint has a zod contract + Deno tests.
  4. Every UI change has RNTL tests, testIDs and a11y.
  5. Every prompt change passes evals.
  6. Risky features sit behind a flag.
  7. Each change is smoke-tested on a device.

## Skills, plugins and MCPs (vendor-official)
- **To install:** Expo plugin (skills + Expo MCP), Supabase plugin (MCP **dev project only, read-only**), Callstack react-native-best-practices, RevenueCat AI toolkit, Sentry, PostHog (read-only), Maestro MCP, Rive editor MCP, Context7. Also update the Blender MCP add-on (`uvx mcp-for-blender install-addon`).
- **Already here:** Figma MCP, claude-api, and the engineering:* and design:* skills, plus build-eval.
- **Avoid:** community App Store Connect MCPs and unvetted skills.

## Execution: sessions, workstreams, order
- **O (this session, orchestrator):**
  - Owns the frozen interfaces: contracts, ports, root configs, lockfile, `app.config`, `eas.json`, `routes.ts`, the composition root, `supabase/config.toml`, the edge `_shared/core`, `ci.yml`, and `CLAUDE.md`.
  - Lands contract changes one at a time.
  - Only O runs native builds and hosted deploys.
  - Merges in order and runs verify + Maestro after each merge.
- **M0 Scaffold** (one session, blocking, ~1–2 days):
  - Monorepo, CI green, contracts v0, DB manifest, ADRs 0001–0006.
  - All native modules installed, with stubs at their final paths.
  - Supabase foundation and the RLS meta-test; EAS profiles.
  - Spikes: SSE on an Android release build, Rive data binding, edge bundling.
  - First dev builds on the Android emulator and the iPhone, and the first AAB.
- **Parallel workstreams** (each is its own session, git worktree and `ws/<id>-<slice>` branch, with exclusive file ownership, all on Opus 5.5 and using workflows internally):
  - **W1 — Design system, character and assets:**
    - Tokens, primitives, the dev gallery, `packages/character`, and customization screens.
    - Asset pipeline via Blender, Rive and scripts, plus `design/**` and `assets-src/**`.
  - **W2 — Data platform and memory:**
    - Schema and RPCs; the worker (extraction, tombstones, episodes, working set, ledger).
    - Patterns SQL and the memory API.
  - **W3 — AI brain and chat edge:**
    - `companion-brain`, `functions/chat`, the LLM adapter and fixture mode, personas and routes.
    - Safety router and errand policy engine with server-side tools; Haiku vs Sonnet eval spike on day 1.
  - **W4 — Mobile core:**
    - Onboarding (Door, age, consent, the Sitting), correspondence chat with the outbox, Field Notes and Receipts.
    - Report message, crisis card, Bench/home, Potting Shed logs, and the Ring.
    - Errand confirmation cards and the activity log; settings.
  - **W5 — Money, notifications and account lifecycle:**
    - RevenueCat (preview entitlement, Sunday Letter paywall, Price Lock, meter), webhooks and `/bootstrap`.
    - Scheduler for proactive notes, Sunday Letter delivery and Supply Crate alerts; push.
    - Apple code exchange; delete and export.
  - **W6 — Quality, evals and release:**
    - promptfoo suites + gate, Maestro, EAS and CI workflows.
    - `store-check.ts`, store metadata and screenshots, `apps/web` (legal, MHMDA, crisis protocol, web deletion), and runbooks.
- **Session start order (to manage quota):** M0 → W2, W3, W4 → W1, W6 → W5 (after W2-S1).
- **Human review only for:** prompts and safety, migrations, paywall copy, the native-dependency list, and every asset batch.
- **Native-dependency freeze** around week 4; after that, changes ship by OTA, remote `.riv` files and config.
- **Timeline (one full-v1 launch):**

  | When | Milestone |
  |---|---|
  | Weeks 1–2 | Core chat + memory + onboarding; first closed-test build on Play and TestFlight; this starts Google's 12-tester × 14-day clock early |
  | Weeks 3–6 | Rituals, Errands, customization, billing, proactive, real art |
  | Weeks 7–9 | Evals at threshold, E2E green, hardening, store assets |
  | ~Week 10 | Submit both stores |
  | ~Weeks 11–12 | Public launch, US/English, iPhone + Android phones |

## What you need to do / install
1. **Google Play** personal account ($25). Recruit 20–25 testers (ideally GLP-1 users).
2. **Apple Developer** account ($99): Paid Apps agreement, banking/tax, Small Business Program.
3. **GitHub Pro** (~$4/mo).
4. **Service accounts:** Anthropic API (dev + prod workspaces with spend limits; you set the keys yourself), Supabase (dev + prod Pro), Expo (paid EAS), Firebase (FCM), RevenueCat, Sentry, PostHog.
5. **Domain and support email.**
6. **Windows prep:**
   - Docker Desktop on WSL2 (needs admin and a reboot).
   - Long paths and Developer Mode on.
   - iPhone Developer Mode on.
7. **Blender:** open it and click "Start MCP Server" after I update the add-on. Likely also MCP for Blender Premium or your own image/3D provider keys for `generate_image`/`generate_3d`.
8. **Rive:** install the desktop app and create an account (the plan needed for `.riv` export is confirmed by research).
9. **Figma (optional):** a Full/Dev seat if we want Figma writes; your current seat is View.
10. **MCP logins:** approve the OAuth prompts (`/mcp`) as the plugins ask.
11. **Name:** USPTO knockout search on "Slowglass" (alternates: Ringfold, Annulet) before spending on the brand.

**Claude installs (green-lit):** eas-cli, Deno, Supabase CLI (scoop), Maestro CLI, uv/uvx, plugins and MCPs.

## Verification
- **Local:** `pnpm verify`, `verify:db`, `verify:edge` and `evals:smoke` pass.
- **CI:** all required checks on GitHub are green.
- **E2E:** Maestro passes on the Android emulator; the EAS iOS cloud-simulator e2e passes.
- **Manual device pass:** Rive feel, VoiceOver/TalkBack, low-end Android performance.
- **Closed testing:** TestFlight and Play with real testers.
- **Purchases:** RevenueCat sandbox purchase, restore and cancel.
- **Push:** received on a production-profile build.
- **Launch gates:** crash-free ≥99.5%, chat success ≥99.5%, Haiku TTFT p95 <1.2s, cost alerts armed, backups/PITR decided, runbooks written.
