# Slowglass — agent guide

Read first: `docs/PLAN.md` (approved plan + amendments at its top). The amendments win where they conflict with the original plan body. Then the docs for your workstream:
- Architecture (normative): `docs/research/06-local-first-architecture.md` — §11 has workstream ownership, frozen interfaces and merge order. M0 brief: `docs/research/06-m0-brief.md`.
- Engineering: `docs/engineering/STANDARDS.md`, `docs/engineering/SPEC-PROCESS.md`, `docs/engineering/ALGORITHMS.md`, spec template `docs/specs/_TEMPLATE.md`.
- Specs: `docs/specs/*.md` (privacy and consent, guardrails and grounding, connectivity and errors, …).
- Gamification ("Keeping"): `docs/research/07-gamification-keeping.md`.
- Product/concept: `docs/research/02-concept-slowglass.md`; harness `04-test-harness.md`; launch/store `04-launch-readiness.md`; assets `05-asset-pipeline.md` (Rive replaced by the Skia rig, see 06 §9); skills `07-skills-shortlist.md`.

## Non-negotiable rules
- **Model:** Claude Opus 5.5 by default for sessions and subagents. Fable 5.2 is allowed for complex work (safety/medical content, persona and prompts, hard design or debugging, adversarial review), per the founder (2026-12-06).
- **Spec-driven:** no feature code without a spec in `docs/specs/` (EARS requirements, acceptance criteria, contracts, complexity budget). Spec → review → contracts/tests → code → evals → merge. State time/space complexity and the chosen data structure for every hot path (see ALGORITHMS.md).
- **Code quality (STANDARDS.md):** TypeScript strictest flags; `Result` types and the shared error taxonomy; try/catch only at boundaries; React error boundaries per route; zod at every trust boundary; structured, content-free logging (never log message text, health data or keys); feature modules with a public `index.ts`; boundaries enforced by ESLint + dependency-cruiser; DI through the composition root; no `any`.
- **Local-first privacy:** no accounts, no sign-up. User data lives in the encrypted on-device DB. The relay is stateless and stores no content. Cloud only where it keeps the app as smart as before, with disclosed consent.
- **Model-agnostic:** feature code talks to the `ModelProvider` port only. Never import a vendor SDK outside its adapter. Adding a model = one adapter folder + `adapter.json` + config; swaps are gated by evals.
- **Guardrails:** never let the companion invent user facts (ground in the local ledger, validate claims) or medical facts (wellness only, no dosing). Crisis support never depends on the network or the paywall.
- **Errors users see:** plain, kind language from the error-copy catalogue. No codes or jargon. Never lose typed text.
- **Humane gamification:** no streaks, decay, guilt, currency, loot or variable paid rewards; nothing keyed to weight or dose adherence.
- **Zero spend until the founder says "ready":** use free tiers only. Android emulator for device testing; Ollama local model (dev default) and fixture mode instead of paid LLM calls; `wrangler dev` for the relay. Do not create store builds, paid plans or paid API calls. Queue anything paid for the founder.
- **Secrets:** never read or write `.env*` files or handle API keys. The founder sets secrets via `wrangler secret put` / `eas env`.
- **Ownership:** work only inside the paths your workstream owns (06 §11.2). Frozen interfaces (06 §11.3: contracts, core ports/errors/result, root configs, lockfile and every package.json, app.config, eas.json, routes, composition root, relay core/config/wrangler, ci.yml, this file, constitution, ADRs 0001–0012) belong to the orchestrator — propose diffs, don't edit.
- **Git:** one branch per slice `ws/<id>-<slice>`, small PRs, `pnpm verify` green before asking to merge. Commit messages end with the attribution line given by the harness.
- **Sessions are bounded:** one slice, explicit done criteria, finish with a PR and a short report. Don't loop.
- **Vetted tools only:** Anthropic or known-vendor plugins/skills; no community App Store Connect MCPs or unvetted skills.
- Windows 11 dev machine, no Mac.
