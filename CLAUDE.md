# Slowglass — agent guide (bootstrap; M0 expands this)

Read first: `docs/PLAN.md` (approved plan), then the research doc for your workstream in `docs/research/`:
- Product/concept: `02-concept-slowglass.md`
- Architecture amendments + workstream ownership + merge order: `03-plan-review-and-workstreams.md`
- Test/CI harness: `04-test-harness.md`; launch/store rules: `04-launch-readiness.md`; vetted plugins/MCPs: `04-agent-skills.md`
- Asset pipeline (Blender/Rive/Skia, "no AI pixels ship"): `05-asset-pipeline.md`
- Market/compliance background: `01-*.md`

Rules:
- Use Claude Opus 5.5 for all sessions and subagents. Do not use Fable.
- Work only inside the paths your workstream owns (see `03-plan-review-and-workstreams.md`). Frozen interfaces (contracts, ports, root configs, lockfile, app config, eas.json, routes, composition root, supabase/config.toml, edge `_shared/core`, ci.yml, this file) are owned by the orchestrator — propose changes, don't edit.
- Never read or write `.env*` files or handle API keys; the founder sets secrets via `supabase secrets set` / `eas env`.
- Supabase MCP: dev project only, read-only. Never point tools at production.
- Branch per slice `ws/<id>-<slice>`, small PRs, CI must be green. Commit messages end with the attribution line given by the harness.
- Windows 11 dev machine (no Mac): iOS via EAS cloud builds/TestFlight; Android emulator locally.
