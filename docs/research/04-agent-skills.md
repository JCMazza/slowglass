# Claude Code skills, plugins and MCP servers for an Expo, Supabase and RevenueCat AI companion app (checked 2026-12-06)

**About the evidence:** WebFetch failed in this session (its backing model was unavailable), so everything here comes from WebSearch results that summarize official docs and READMEs. Install commands match vendor docs wherever they were found. Star counts and last-update dates come from third-party directories and are approximate. Before running anything, check each `marketplace.json` and README yourself.

---

## 1. Findings by tool

### Expo: official skills plugin and Expo MCP (vendor-built, high trust)
- **What it does:** Expo's agent skills cover Expo Router, native UI (`expo-native-ui`, `expo-ui`), `expo-data-fetching`, `expo-dev-client`, `expo-upgrade`, `expo-module` and project structure. Paid-service skills cover EAS Hosting, build, submit and workflows. skills.sh lists 47 skills with about 912K installs. Several older names (`building-native-ui`, `native-data-fetching`, `expo-deployment`) have been renamed or moved, so ignore guides that still use them.
- **Bundled MCP:** the plugin wires in the Expo MCP automatically. It is a hosted HTTP server at `https://mcp.expo.dev/mcp` with OAuth. It can search Expo docs (one source says this needs a paid plan), run and monitor EAS builds and workflows, submit to the stores, and read TestFlight and Play feedback.
- **Install (recommended):**
  `claude plugin install expo@claude-plugins-official` (or `/plugin install expo@claude-plugins-official` inside Claude Code)
- **Alternative:** `/plugin marketplace add expo/skills` then `/plugin install expo@expo-plugins`
- **MCP only:** `claude mcp add --transport http expo https://mcp.expo.dev/mcp`, then `/mcp` to log in.
- **Optional local tools** (screenshots and device actions against your dev server):
  `npx expo install expo-mcp --dev`, then `npx expo login`, then `EXPO_UNSTABLE_MCP_SERVER=1 npx expo start`, then reconnect with `/mcp`.
- **Credentials:** Expo account (OAuth).
- **Risk:** low. Avoid the look-alike repos `go-sphere/expo-skills` and `kingstinct/.github`, which repackage Expo's skills unofficially.
- Sources: [expo/skills](https://github.com/expo/skills), [docs.expo.dev/mcp](https://docs.expo.dev/mcp/), [expo.dev/expo-skills](https://expo.dev/expo-skills), [Expo connector changelog](https://expo.dev/changelog/connect-expo-in-claude)

### Callstack: React Native best-practices skills (well-known RN consultancy, high trust)
- **What it does:** `react-native-best-practices` turns Callstack's "Ultimate Guide to React Native Optimization" into agent rules: FPS, startup time, Hermes, JS-thread blocking, memory, bundle size, animations, native modules. The repo also has `react-navigation`, `upgrading-react-native` and a "Testing React Native Apps" plugin. A directory lists about 1.6k stars and 23k installs (unverified).
- **Install:**
  `/plugin marketplace add callstackincubator/agent-skills`, then `/plugin install react-native-best-practices@callstack-agent-skills`
- **Alternative:** `npx skills@latest add callstackincubator/agent-skills --skill react-native-best-practices`
- **Companion, `callstack/agent-device` (MIT):** CLI, MCP server and Node API that drives iOS and Android emulators and devices, inspects React components and profiles re-renders.
  `npm install -g agent-device@latest && agent-device doctor`, then `claude mcp add --transport stdio --scope user agent-device -- agent-device mcp`
- **Credentials:** none.
- Sources: [callstackincubator/agent-skills](https://github.com/callstackincubator/agent-skills), [Callstack announcement](https://www.callstack.com/blog/announcing-react-native-best-practices-for-ai-agents), [callstack/agent-device](https://github.com/callstack/agent-device)

### Supabase: official agent skills and MCP (vendor-built, high trust, real operational risk)
- **Skills:** `supabase` covers Database, Auth, Edge Functions, Storage and Realtime. `supabase-postgres-best-practices` has about 30 rules on schema design, indexing, connections and RLS patterns.
- **Plugin (MCP plus skills):** `claude plugin install supabase@claude-plugins-official`. Its source is `supabase-community/supabase-plugin`, which syncs automatically from `supabase/agent-skills`.
- **Skills only:**
  `claude plugin marketplace add supabase/agent-skills`, then `claude plugin install postgres-best-practices@supabase-agent-skills`
- **MCP, scoped (recommended):**
  `claude mcp add --scope project --transport http supabase "https://mcp.supabase.com/mcp?project_ref=${SUPABASE_PROJECT_REF}&read_only=true&features=database,docs,functions,development"`, then `/mcp` for OAuth.
  - `project_ref` limits the server to one project.
  - `read_only=true` makes every query run as a read-only Postgres role.
  - `features` limits which tool groups are exposed.
- **Credentials:** Supabase OAuth, no key stored.
- **Risk:** Supabase says to use the MCP for development and testing only. Never point it at the production project. Chat and memory rows are user-written text that the agent reads back, so a malicious row could inject instructions into the agent (prompt injection). Use a separate dev project and run migrations through the CLI and CI, not through MCP writes.
- Sources: [supabase/agent-skills](https://github.com/supabase/agent-skills), [Supabase plugin docs](https://supabase.com/docs/guides/ai-tools/plugins), [Postgres best practices blog](https://supabase.com/blog/postgres-best-practices-for-ai-agents), [read-only setup guide](https://dev.to/juholee/supabase-mcp-for-claude-code-a-read-only-one-project-setup-in-2-minutes-3ha), [what read-only mode does not stop](https://fastero.com/blog/supabase-mcp-server)

### RevenueCat: AI Toolkit plugin and hosted MCP (vendor-built, high trust)
- **What it does:** creates and manages projects, apps, products, entitlements, offerings and paywalls (about 26 tools), plus skills for common RevenueCat tasks.
- **Install:**
  `claude plugins marketplace add RevenueCat/ai-toolkit`, then `claude plugins install revenuecat`
  Optional: `claude plugins install revenuecat-play-billing`
- **Also listed** as `revenuecat` in `claude-plugins-official`.
- **MCP only:** `claude mcp add --transport http revenuecat https://mcp.revenuecat.ai/mcp`
- **Credentials:** OAuth (recommended), or a v2 secret key passed as `--header "Authorization: Bearer ..."`. Use OAuth or a read-only key, and never commit the header.
- Sources: [RevenueCat MCP setup](https://www.revenuecat.com/docs/tools/mcp/setup), [RevenueCat AI Toolkit codelab](https://revenuecat.github.io/codelabs/ai-toolkit.html), [announcement](https://www.revenuecat.com/blog/company/introducing-revenuecat-mcp)

### Sentry: official MCP and plugin (vendor-built, high trust)
- **Full plugin** (SDK setup skills, debugging workflows, MCP): `claude plugin install sentry@claude-plugins-official`
- **MCP only, scoped to one project:**
  `claude mcp add --transport http sentry https://mcp.sentry.dev/mcp/<org>/<project>`
- **Subagent variant:**
  `claude plugin marketplace add getsentry/sentry-mcp`, then `claude plugin install sentry-mcp@sentry-mcp`
- **Credentials:** OAuth. Works on the free tier.
- Sources: [Sentry cookbook](https://sentry.io/cookbook/debug-with-sentry-mcp-claude-code), [getsentry/sentry-mcp](https://mcpservers.org/servers/getsentry/sentry-mcp)

### PostHog: official MCP and plugin (vendor-built, high trust)
- **Plugin:** `claude plugin install posthog`, then `/mcp` and pick `plugin:posthog:posthog` to log in.
- **Manual, read-only:**
  `claude mcp add --transport http posthog "https://mcp.posthog.com/mcp?readonly=true" -s user`
- **Wizard:** `npx @posthog/wizard@latest mcp add`
- **Credentials:** OAuth, with automatic US or EU region routing.
- **Note:** the old `PostHog/mcp` repo is archived. The code now lives in the PostHog monorepo.
- Sources: [PostHog MCP for Claude Code](https://posthog.com/docs/model-context-protocol/claude-code), [posthog.com/mcp](https://posthog.com/mcp)

### Maestro MCP: E2E testing (vendor-built, high trust)
- **What it does:** ships inside the Maestro CLI. The agent inspects the screen, writes YAML flows, runs them on an emulator and fixes them until they pass.
- **Install:** install the Maestro CLI (needs Java 17+ and `JAVA_HOME`), then `claude mcp add maestro -- maestro mcp`.
- **Windows:** `curl -fsSL https://get.maestro.mobile.dev | bash` is the macOS/Linux installer. On Windows, use Maestro's Windows install path or WSL; check docs.maestro.dev. You can only test Android locally.
- **iOS E2E:** run it in the cloud with the EAS Workflows `type: maestro` job (alpha) using `.eas/workflows/e2e-*.yml` and `eas workflow:run`.
- **Avoid:** the `@luxurylabs/maestro-mcp` wrapper. It is unofficial and auto-installs Java and other tooling.
- Sources: [maestro.dev/mcp](https://maestro.dev/mcp), [maestro-docs MCP page](https://github.com/mobile-dev-inc/maestro-docs/blob/main/introduction/get-started/maestro-mcp.md), [Expo: E2E tests on Workflows with Maestro](https://docs.expo.dev/eas/workflows/examples/e2e-tests/), [EAS job syntax](https://docs.expo.dev/workflows/jobs)

### Rive (official editor MCP, plus community tools)
- **Official:** an MCP built into the Rive desktop editor (Windows and macOS). It works only while the app is open.
  `claude mcp add --transport http rive http://127.0.0.1:9791/mcp`
  It can build ViewModels, state machines, layouts and keyframes, and edit Luau scripts. This is useful for the character's emotion and lip-sync state machine. It does not generate React Native code.
- **Community, use with caution:**
  - `ODU33104/rive-mcp`: editor-less `.riv` editing, with a React Native compatibility check.
  - `astralisone/rive-mcp-server-core`: stale, about a year old.
  - `uianimation/rive-skill` and `freshtechbro/claudedesignskills`: mostly React examples.
- Sources: [Rive MCP docs](https://rive.app/docs/editor/ai/mcp), [community comparison](https://www.rivemasterclass.com/blog/rive-mcp-vs-rive-ai-agent)

### Anthropic skills and marketplaces
- **anthropics/skills** (about 192k stars, updated November 2026): document and example skills, including `skill-creator`, which helps you write project skills such as "memory schema rules" or "edge function proxy pattern".
  `/plugin marketplace add anthropics/skills`, then `/plugin install example-skills@anthropic-agent-skills`
- **claude-plugins-official:** added automatically, about 315 plugins. It includes expo, supabase, sentry, sentry-cli, posthog, stripe, and revenuecat/rc.
- **anthropics/claude-plugins-community:** installs with the `@claude-community` suffix. Treat it as community code.
- **Built-in `claude-api` skill:** already available in this session. Use it when writing the Deno Edge Function that proxies Claude (model IDs, streaming, prompt caching).
- Sources: [anthropics/skills](https://github.com/anthropics/skills), [claude-plugins-official marketplace.json](https://github.com/anthropics/claude-plugins-official/blob/main/.claude-plugin/marketplace.json)

### Other options
- **Vercel `vercel-react-native-skills`:** MIT, covers RN and Expo performance (lists, Reanimated, monorepos). It mostly overlaps with Callstack's skill.
  `npx skills add vercel-labs/agent-skills --skill vercel-react-native-skills`
  Source: [skills directory listing](https://www.ui-skills.com/skills/vercel-labs/react-native-skills)
- **Context7** (Upstash, current library docs, OAuth):
  `claude plugin marketplace add upstash/context7`, then `claude plugin install context7@context7-marketplace`
  Source: [context7.com Claude Code docs](https://context7.com/docs/clients/claude-code)
- **App Store Connect MCPs:** all community-built (abd3lraouf, zelentsov-dev, devinwang, ryaker, octopusthink and others). There is no official Apple or fastlane MCP. **Skip them.** They need your `.p8` App Store Connect API key and can write to App Store Connect. Use **EAS Submit** instead: `eas submit -p ios` and `eas submit -p android`, driven through the Expo MCP and Expo skills. EAS manages the ASC API key and builds iOS in the cloud, so you don't need a Mac. Google Play usually requires the first AAB to be uploaded by hand in the Play Console; confirm this in the EAS Submit docs. Fastlane isn't needed with EAS.
  Source: [App Store Connect MCP search results](https://github.com/abd3lraouf-studios/app-store-connect-mcp) (example only)

---

## 2. Recommended shortlist (8)

| # | Tool | Why | Command |
|---|---|---|---|
| 1 | **Expo plugin** (skills plus Expo MCP) | Router, native UI, EAS build, submit, update and workflows; no Mac needed | `claude plugin install expo@claude-plugins-official` |
| 2 | **Supabase plugin** plus scoped, read-only MCP on a **dev** project | pgvector, RLS, Edge Functions, Postgres rules | `claude plugin install supabase@claude-plugins-official` (then tighten the MCP URL with `project_ref` and `read_only=true`) |
| 3 | **Callstack react-native-best-practices** | Performance for chat lists, animations, Hermes | `/plugin marketplace add callstackincubator/agent-skills` then `/plugin install react-native-best-practices@callstack-agent-skills` |
| 4 | **RevenueCat AI Toolkit** | Entitlements, offerings, paywall setup | `claude plugins marketplace add RevenueCat/ai-toolkit` then `claude plugins install revenuecat` |
| 5 | **Sentry plugin** | SDK setup and fixing production errors | `claude plugin install sentry@claude-plugins-official` |
| 6 | **PostHog plugin** (read-only to start) | Events, feature flags, paywall experiments | `claude plugin install posthog` |
| 7 | **Maestro MCP** (plus EAS Workflows maestro job for iOS) | E2E testing on Android locally and iOS in the cloud | `claude mcp add maestro -- maestro mcp` |
| 8 | **Rive editor MCP** | Character state machines and ViewModels | `claude mcp add --transport http rive http://127.0.0.1:9791/mcp` |

Optional extras: Context7 for current docs, `callstack/agent-device` for device automation and re-render profiling, and `anthropics/skills` for `skill-creator`.

---

## 3. Risk flags

1. **Supabase MCP against production.** User chat and memory text reaches the agent as data, so a malicious row can inject instructions. Point it only at a dev project, with `read_only=true` and a `features` allow-list.
2. **Community App Store Connect MCPs.** They hold your `.p8` key and can write to App Store Connect. Use EAS Submit.
3. **skills.sh and ClawHub generic installs.** In Snyk's ToxicSkills audit (February 2026, 3,984 skills), 36.8% had security flaws and 76 were confirmed malicious. A follow-up in October 2026 found 743 high-severity issues on skills.sh. Install only from vendor repos and read each `SKILL.md` and any scripts first. Sources: [Snyk ToxicSkills](https://snyk.io/blog/toxicskills-malicious-ai-agent-skills-clawhub/), [Snyk re-assessment](https://research.snyk.io/blog/skill-analysis/)
4. **Look-alike repos.** Expo skill repackages (`go-sphere`, `kingstinct`), unofficial Rive MCPs, and the `@luxurylabs/maestro-mcp` wrapper.
5. **Write-capable tokens.** RevenueCat v2 secret keys, PostHog write access, and Context7 or Sentry tokens passed as headers. Prefer OAuth. Keep `.mcp.json` to environment-variable references like `${VAR}` and never commit secrets.
6. **Plugin hooks.** Plugins can run hooks and MCP servers. Review `/plugin` details before installing, and keep the project shortlist small: every MCP's tool definitions use up context tokens.
