# Claude Code skills and plugins for building Slowglass (checked 2026-12-06)

**About the evidence.** WebFetch was not used. Everything below comes from WebSearch summaries, plus a check of the local marketplace cache in `~/.claude/plugins/marketplaces/`. That cache was last synced on 2026-06-26, and every "official" entry below was confirmed in its `marketplace.json`. Star counts come from third-party directories and are approximate. This report builds on `docs/research/04-agent-skills.md` and does not repeat the vendor plugins already covered there (Expo, Supabase, RevenueCat, Sentry, PostHog, Maestro MCP, Rive editor MCP, Context7).

**Already in place:**
- **Enabled in `.claude/settings.json`:** expo, supabase, sentry, posthog, revenuecat and context7 (all `@claude-plugins-official`), plus Callstack's `building-react-native-apps` and `testing-react-native-apps`. These two include `react-native-best-practices`, `react-navigation`, `upgrading-react-native` and `github-actions`.
- **Already available in session:** `anthropic-skills:skill-creator`, `design:accessibility-review`, `design:ux-copy`, `design:design-system`, `engineering:testing-strategy`, `code-review`, `security-review`, `claude-api`, the Figma MCP and the Blender MCP (`mcp__blender__*`, the ahujasid MCP for Blender).
- **Installed but disabled:** superpowers.

## Trust rule (Snyk ToxicSkills)

- **What Snyk found (Feb 2026):** of 3,984 skills from ClawHub and skills.sh, 36.8% had a security flaw, 13.4% had a critical issue, and 76 were confirmed malicious. 91% of the malicious ones combined malware with prompt injection. skills.sh has no publisher verification and no automated scanning. The malicious skills clustered by author and had farmed stars.
- **Policy here:** install only from Anthropic, a known vendor, or a well-known security firm.
  - Run `uvx mcp-scan@latest --skills` after any install.
  - Read every `hooks.json` and script first.
  - Watch for impostors. A fake "security-guidance" signed "Anthropic" got more installs than the real one.

## Ranked shortlist (10)

| # | Skill / plugin | Publisher (trust) | What it does for Slowglass | Install (Claude Code) | Scripts/hooks risk | Workstreams |
|---|---|---|---|---|---|---|
| 1 | **skill-creator → write 4 project skills** (see below) | Anthropic (official) | The main lever for the gamification request. No trustworthy "gentle game design" skill exists, so we write our own and keep it in the repo. | Already available as `anthropic-skills:skill-creator`. For CLI or worktree sessions: `claude plugin install skill-creator@claude-plugins-official --scope project` | Contains Python eval and benchmark scripts. Low risk, first-party. | All, especially W1, W4, W5 |
| 2 | **security-guidance** | Anthropic (official, released 2026-05-27; latest hook update 2.0.22 on 2026-12-04) | Three layers: a pattern check on every edit, a diff review at the end of each turn, and an agentic review of each commit that catches IDOR, auth bypass and SSRF. Project rules go in `.claude/claude-security-guidance.md`: RLS on every table, no health data in logs or Sentry, MHMDA consent, webhook signature checks, Edge Function auth. | `claude plugin install security-guidance@claude-plugins-official --scope project` | **Hooks:** SessionStart, UserPromptSubmit, PostToolUse and Stop, all in Python. Needs Python 3.8+ on PATH. Sends diffs to a model (Opus by default), which costs quota. Install only the real `anthropics` copy. | W2, W3, W5, W6 |
| 3 | **superpowers** (enable it) | obra / Jesse Vincent (well-known; listed in claude-plugins-official; v7.0.2 on 2026-11-13) | TDD, systematic-debugging, verification-before-completion, writing-plans, subagent-driven-development, using-git-worktrees, requesting-code-review. These match the plan's rules: "every UI change has RNTL tests" and "smoke-test each change". | `claude plugin enable superpowers@claude-plugins-official` (or `/plugin` → enable), in workstream worktrees only | **SessionStart hook** (`hooks/run-hook.cmd`) injects "use a skill before answering" into every session. Its brainstorming step can auto-trigger and stall unattended workflow runs. Keep it off in the orchestrator session; turn it on in W2, W3 and W4. | W2, W3, W4, W6 |
| 4 | **typescript-lsp** | Anthropic (official) | Real go-to-definition, references and type errors across the monorepo (contracts, ports, `companion-brain`, app). This cuts down on broken shared types between parallel workstreams. | `npm i -g typescript-language-server typescript` then `claude plugin install typescript-lsp@claude-plugins-official --scope project` | Runs a local language-server binary. Low risk. | All |
| 5 | **anthropics/skills `example-skills`**: frontend-design, canvas-design, algorithmic-art, theme-factory, webapp-testing | Anthropic (official, roughly 192k stars, synced 2026) | **frontend-design:** pushes toward distinctive, premium UI and away from the generic "AI slop" look; translate its rules to React Native. **canvas-design:** style-guide boards and store-screenshot frames as PNG or PDF. **algorithmic-art:** p5.js prototypes of procedural shell-ring growth and condensation, before the Rive build. **webapp-testing:** Playwright for `apps/web` (legal pages, web deletion). | `claude plugin marketplace add anthropics/skills && claude plugin install example-skills@anthropic-agent-skills --scope project`. frontend-design alone: `claude plugin install frontend-design@claude-plugins-official` | Mostly markdown. webapp-testing ships a Python helper (`with_server.py`). Low risk. | W1, W4, W6 |
| 6 | **hookify** | Anthropic (official) | Turns compliance constraints into hook rules that warn or block. It enforces the gamification canon mechanically: in `apps/**` and `copy/**`, flag `streak`, `miss(ed)? you`, `don't lose`, `confetti`, `sparkle`, `lbs`/`kg`/`pounds` next to reward or ring logic, `loot`, `coins`/`gems`, and `random` inside reward code. | `claude plugin install hookify@claude-plugins-official --scope project`, then `/hookify` to create rules | **Hooks** (PreToolUse and others), with a Python rule engine. Rules live in `.claude/hookify.*.local.md`; commit project copies. | W1, W4, W5, W6 |
| 7 | **pr-review-toolkit** | Anthropic (official) | Specialist reviewers for the orchestrator's merges: silent-failure-hunter (outbox, webhooks, push scheduler), type-design-analyzer (frozen contracts), pr-test-analyzer, comment-analyzer. Adds to the built-in `code-review` skill. | `claude plugin install pr-review-toolkit@claude-plugins-official --scope project` | Agents and commands only, markdown. Low risk. | Orchestrator, W6 |
| 8 | **Trail of Bits skills**, selectively: `insecure-defaults`, `supply-chain-risk-auditor`, `differential-review`, `sharp-edges` | Trail of Bits (well-known security firm; about 8.4K stars, 47 plugins, updated 2026-11-25) | **insecure-defaults:** fallback secrets, fail-open auth in Edge Functions and RLS. **supply-chain-risk-auditor:** npm lockfile advisories and install scripts, useful before the native-dependency freeze in week 4. **differential-review:** security review of each workstream branch. | `claude plugin marketplace add trailofbits/skills`, then `/plugin` and install those four. Confirm the marketplace suffix (likely `@trailofbits`). | Mostly markdown. `static-analysis` and `testing-handbook-skills` call CodeQL and Semgrep; skip those. | W2, W3, W5, W6 |
| 9 | **Figma plugin** | Figma (vendor; `figma/mcp-server-guide`, listed in the official marketplace) | Ships the `/figma-use`, `/figma-generate-library` and `/figma-code-connect` skills that the connected Figma MCP says to prefer. Pushes design tokens and primitives to Figma and maps components with Code Connect. | `claude plugin install figma@claude-plugins-official --scope project` | Skills plus a hosted MCP (OAuth). Low risk. | W1 |
| 10 | **Vercel `vercel-react-native-skills` + `web-design-guidelines`** | Vercel Labs (vendor, MIT) | **vercel-react-native-skills:** RN and Expo rules for lists, Reanimated and monorepos; a second opinion next to Callstack's. **web-design-guidelines:** file:line UI and accessibility audit for `apps/web`. | `npx skills add vercel-labs/agent-skills --skill vercel-react-native-skills --skill web-design-guidelines -a claude-code` (needs Node 22.20+; run `--list` first) | Markdown only. Writes `skills-lock.json`. Low risk. | W4, W6 (web) |

**Runners-up (vendor, optional):**
- **Semgrep Guardian** (`semgrep@claude-plugins-official`): a PostToolUse hook scans every file written, using Semgrep's hosted service. $10 per seat per month after a 30-day trial, and code is sent to Semgrep. It overlaps #2, so pick one.
- **playwright** (Microsoft, in the official marketplace): an interactive browser MCP. Only needed if `webapp-testing` isn't enough.
- **rive-app/skills** (official, `/plugin marketplace add rive-app/skills` then `/plugin install rive@rive`): only a "discovery" skill (about 1 star). Harmless but adds almost nothing; the Rive editor MCP in the plan is what does the work.
- **claude-md-management** (Anthropic): keeps `CLAUDE.md` tidy.

## Project skills to write with skill-creator (#1)

These go in `.claude/skills/`, committed to the repo. This is how we answer "remember Tamagotchi" without breaking any constraint:

1. **`slowglass-gentle-play`**: the gamification rulebook, used to design and review mechanics.
   - **Banned:**
     - punishing streaks;
     - decay, wilting or death;
     - guilt or FOMO, including "I miss you";
     - loot boxes, virtual currency and variable-ratio paid rewards;
     - rewards based on weight;
     - confetti, sparkles and bouncing mascots;
     - care behind a paywall.
   - **Allowed, Tamagotchi-like but kind:**
     - **Brumation.** An absence becomes Hollis resting under straw. Nothing decays. On return he gives a dry "Ah. You're back. The ferns carried on." No counters and no catch-up chores.
     - **Shell rings.** One per Shot Day, so they count time lived.
     - **Specimens from rituals.** Deterministic and seasonal: a ritual always yields its plant, with no RNG.
     - **Field Notes milestones** and pressed-flower pages.
     - **Weather.** Condensation on rough days that clears with care, never as a penalty.
     - **Slow visitors.** A moth or a wren arrives on calendar time, not on engagement.
   - **Checklist:** each mechanic must be deterministic, numbers-free safe, survive a 30-day absence, and look the same on free and paid tiers.
2. **`hollis-voice`**: deadpan copy rules plus a banned-phrase list for `design:ux-copy` and the evals. The hookify rules in #6 enforce it.
3. **`gouache-pipeline`**: the Blender MCP recipe (look nodes up by type, the shared gouache shader, render specs) feeding the Rive rig. This replaces every third-party Blender skill.
4. **`memory-contracts`**: Field Notes schema, RLS and tombstone rules for W2 and W3.

## Skip list (anonymous or community, or conflicts with the constraints)

- **Gamification and game-design skills:** `ajitta/Game-Engagement-Retention-Skills`, firzus "gamification", `Xopoko/plug-n-skills`, omer-metin "gamification-loops", surfingalien "game-designer", Claude Game Studio. Some explicitly teach loss aversion and variable rewards, which the plan bans. Write our own (#1).
- **Blender:** `RobLe3/cc-blender-skill`, `vladmdgolam/agent-skills`, `akillness/jeo-skills` (ships doctor scripts), `sirdath/DS`, `arjun988`. The official Blender Lab MCP needs Blender 5.1+ and runs model-written code with no safeguards; Blender recommends a VM.
- **Rive:** `BowTiedSwan/rive-skills`, `uianimation/rive-skill`, TerminalSkills, freshtechbro, rivgames.
- **Maestro:** `tovimx/...` and `foreztgump/maestro-mobile-testing-skill`. There is no official Maestro skill; use the Maestro MCP plus Callstack's testing plugin.
- **Accessibility:** `rushatgabhane/react-native-accessibility-skill`, FutureAtoms, haberlah, mrKanoh, `wshobson/agents`. Use the built-in `design:accessibility-review` plus Callstack instead.
- **Marketing:** `coreyhaines31/marketingskills` (copywriting, aso, paywalls). The author is a known individual, not a vendor, and the cro, paywalls and popups skills push urgency and scarcity, which the plan bans. At most, copy `skills/aso/SKILL.md` into the repo by hand after reading it, for W6 store listings.
- **Also skip:** community App Store Connect MCPs, look-alike Expo repos, and any repackaged "security-guidance".

## Mapping by workstream

- **W1 (design, art):** skill-creator (gentle-play, hollis-voice, gouache-pipeline), example-skills (frontend-design, canvas-design, algorithmic-art), Figma plugin, hookify, plus the existing Blender MCP and Rive editor MCP.
- **W2 (data):** security-guidance, Trail of Bits (insecure-defaults), superpowers TDD, typescript-lsp, memory-contracts, plus the existing Supabase plugin.
- **W3 (AI):** security-guidance, superpowers (systematic-debugging), typescript-lsp, hollis-voice (prompt and eval rules), Trail of Bits differential-review, plus the existing claude-api skill.
- **W4 (mobile):** superpowers, typescript-lsp, frontend-design, Vercel RN skills, hookify, gentle-play, plus the existing Expo and Callstack plugins.
- **W5 (billing, notifications):** security-guidance (webhooks), hookify (paywall and notification copy: no FOMO, no "miss you"), gentle-play (care never paywalled), Trail of Bits insecure-defaults, plus the existing RevenueCat plugin.
- **W6 (QA, release):** pr-review-toolkit, Trail of Bits supply-chain-risk-auditor, webapp-testing, web-design-guidelines, plus the existing Callstack testing plugin, Maestro MCP and the Expo deployment skill. Run `mcp-scan` in CI.

## Sources

- **Anthropic:**
  - [anthropics/skills install guide](https://claudecn.com/en/blog/claude-official-skills-walkthrough/)
  - [frontend-design](https://claudemarketplaces.com/skills/anthropics/skills/frontend-design)
  - [Official plugins list](https://designrevision.com/blog/official-claude-code-plugins)
  - [Anthropic dev plugins](https://developertoolkit.ai/en/ecosystem/plugins/anthropic-dev-plugins/)
  - [security-guidance docs](https://code.claude.com/docs/en/security-guidance)
  - [security-guidance hooks (DeepWiki)](https://deepwiki.com/anthropics/claude-plugins-official/7.6.1-security-guidance-plugin)
  - [security-guidance overview](https://zench-aine.io/en/media/claude-code-security-guidance-plugin)
- **superpowers:**
  - [obra/superpowers](https://github.com/obra/superpowers)
  - [superpowers-marketplace](https://github.com/obra/superpowers-marketplace)
  - [SessionStart hook analysis](https://skills.pub/en/blog/what-obra-superpowers-actually-does)
- **Security tools:**
  - [trailofbits/skills](https://github.com/trailofbits/skills)
  - [Trail of Bits plugins list](https://claudemarketplaces.com/plugins/trailofbits-skills)
  - [Guardian: plugin risk](https://guardian.security/blog/trail-of-bits-skills-explained/)
  - [Semgrep Guardian docs](https://docs.semgrep.dev/semgrep-guardian/ide-setup/claude-code)
- **Supply-chain risk:**
  - [Snyk ToxicSkills summary](https://dev.to/ventureio/are-claude-skills-safe-in-2026-what-the-snyk-toxicskills-audit-actually-found-1315)
  - [CSA briefing](https://labs.cloudsecurityalliance.org/research/briefing-csa-research-note-skill-md-agent-context-poisoning/)
- **React Native skills:**
  - [Vercel agent-skills](https://mehadi.me/skills/vercel-agent-skills/)
  - [vercel-labs/skills CLI](https://github.com/vercel-labs/skills)
  - [Callstack agent-skills](https://github.com/callstackincubator/agent-skills)
- **Rive and Blender:**
  - [rive-app/skills](https://github.com/rive-app/skills)
  - [Blender MCP skills compared](https://agentcraft.dev/en/blog/claude-blender-skills-2026-11/)
  - [Official Blender Lab MCP](https://www.strayspark.studio/blog/official-blender-mcp-server-comparison-2026)
  - [RobLe3/cc-blender-skill](https://github.com/RobLe3/cc-blender-skill)
- **Skipped community skills:**
  - [Gamification skills (ajitta)](https://github.com/ajitta/Game-Engagement-Retention-Skills)
  - [firzus gamification](https://www.skillsdirectory.com/skills/firzus-gamification)
  - [RN accessibility skills](https://github.com/rushatgabhane/react-native-accessibility-skill)
  - [Maestro skill discussion](https://github.com/mobile-dev-inc/Maestro/discussions/2985)
  - [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills)

**Files referenced:**
- `C:\Users\jchri\Documents\slowglass\docs\PLAN.md`
- `C:\Users\jchri\Documents\slowglass\docs\research\04-agent-skills.md`
- `C:\Users\jchri\Documents\slowglass\.claude\settings.json`
- `C:\Users\jchri\.claude\plugins\marketplaces\claude-plugins-official\.claude-plugin\marketplace.json`