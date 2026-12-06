# 06 (raw) — Free-first stack: verified free tiers, the Rive replacement, and every remaining cost

Date: 2026-12-06. Workstream input for the founder's new requirements (local-first, free-first, model-agnostic, abuse-safe).
Status keys: **[V]** I checked this myself on the vendor's own page or docs today (the URL is in §10). **[V3]** It comes from a third-party summary of vendor pages, so check it before relying on it. **[U]** UNVERIFIED (inference, conflicting sources, or nothing found).

Method: vendor pricing pages and docs were pulled as raw text with `curl`/`urllib`, because the WebFetch tool was failing. Library APIs (React Native Skia) were checked through Context7. Web search filled the gaps and is marked [V3] or [U].

---

## 0. Verdict (TL;DR)

1. **A $0/month stack is feasible up to roughly 4,000–5,000 daily active users.** Beyond that, the first bills are Cloudflare Workers Paid ($5/mo) and the LLM itself, which dominates everything else by about 50 times.
2. **Fixed costs we can't avoid:** Apple $99/yr and Google $25 once. Everything else is either pay-per-use (the LLM) or only applies once there is revenue (RevenueCat takes 1% of revenue, but only in months with ≥ $2.5k MTR).
3. **Replace Rive with a home-grown 2D cutout rig.** The art is the existing layered Blender renders. Blender (free) is the rig authoring tool, and a small exporter script writes `hollis.rig.json`. React Native Skia + Reanimated play it back:
   - an `Atlas` for rigid parts;
   - textured `Vertices` meshes for deformation, with linear-blend skinning in a worklet;
   - an SkSL runtime shader for the 13 scute colours.
   This costs $0, has no splash screen, and leaves one rendering stack instead of two. Lottie is rejected for Hollis because it has no mesh deformation, weak data binding and a big raster payload.
4. **Plan items that break on free tiers and must change:**
   - EAS Workflows Maestro jobs aren't on Free. Neither are `linux-large` workers or Expo Simulators. The 04-test-harness plan relies on all three.
   - GitHub rulesets and branch protection don't work on private repos without Pro.
   - GitHub Pages needs Pro for private repos.
   - EAS Update Free has a hard cap of 1,000 updating MAU with no overage.
   - Supabase Free pauses after 1 week of inactivity and has no backups, so it isn't production-grade. It also isn't needed once the app is local-first.
5. **Load balancing isn't needed.** Workers run on Cloudflare's anycast edge, and requests per second aren't limited. The only contention point is a single global Durable Object. The design avoids it by sharding per install and caching breaker state in each isolate (§5.6).

---

## 1. Verified free-tier table (as of 2026-12-06)

| Service | Free tier (key limits) | Status | What it means for Slowglass |
|---|---|---|---|
| **Expo (EAS) Build** | 15 Android + 15 iOS builds/mo. Low-priority queue (90+ min waits possible at peak). 45-min build timeout. 5 concurrencies, max 1 on macOS. No overage on Free: once the builds are used up, building stops until the 1st of next month. | [V] expo.dev/pricing.md, docs.expo.dev/billing/faq | Enough. Android can be built locally for free (Gradle on Windows, or `eas build --local` in WSL, which Expo doesn't support on Windows). iOS cloud builds are the only way to build iOS without a Mac. |
| **Expo Submit** | Included on Free | [V] | Use it for TestFlight and Play uploads. |
| **Expo Update (OTA)** | **1,000 MAU** (users who download ≥ 1 update), 100 GiB bandwidth, 20 GiB storage. **"The Free plan has no update overage pricing; it is limited to its included monthly active users."** End-to-end code signing: Production plan only. | [V] text. **What users actually see past the cap: [U]** | We can't depend on it past about 1k updating users. See §2.2: self-host the Expo Updates protocol on Cloudflare. |
| **Expo CI/CD Workflows** | 60 min/mo. Build jobs draw on the build quota. **Maestro E2E jobs: "—" on Free** (from $0.05 per job + minutes on paid plans). Large workers (including nested-virtualisation Linux for Android emulators) are paid only. | [V] | **Breaks 04-test-harness §E2E**, which uses `type: maestro` and `linux-large-nested-virtualization`. Move orchestration to GitHub Actions + Codemagic (§3). |
| **Expo Simulators (cloud)** | Free: "Coming soon". Starter and above: usage-based. | [V] | Not available. |
| **Expo Observe** | 100K events/mo, 90 days. The errors dashboard is Starter+. | [V] | Optional. Not needed. |
| **Expo Hosting** | 100k requests/mo, 10 CPU-ms per request, no custom domain on Free | [V] | Not needed; Cloudflare covers this. |
| **GitHub Actions (private repo, GitHub Free)** | Included compute is **$12/mo** (≈ 2,000 min of Linux 2-core at $0.006). `ubuntu-slim` (1 vCPU, $0.002/min, 15-min job cap, no Docker) ≈ 6,000 min. Windows $0.010/min. **macOS $0.062/min (≈ 190 min/mo)**. Artifact storage 500 MB. Cache 10 GB per repo. **Self-hosted runners are free** (the $0.002/min platform fee announced in Dec 2025 was postponed). Public repos: standard runners are free. | [V] docs.github.com billing and runner pricing; [V3] ubuntu-slim GA on 2026-01-22; [V3] fee postponed | Tight but workable (§3.2). Don't run iOS on GitHub macOS runners. |
| **GitHub rulesets / branch protection** | "Available in **public** repositories with GitHub Free … and in public and private repositories with GitHub Pro, Team, Enterprise" | [V] | Can't be enforced on a private repo without Pro. Use the substitute in §3.3. |
| **GitHub Pages** | Same rule: private repos need Pro | [V] | Host legal pages on Cloudflare instead. |
| **GitHub code scanning (CodeQL)** | Private repos need a GitHub Code Security licence | [V] | Use semgrep CE, osv-scanner and gitleaks in Actions; they are free tools. |
| **Dependabot alerts on private repos** | Believed free on all plans | [U] | Enable it. If it's unavailable, osv-scanner covers the same ground. |
| **Cloudflare Workers Free** | 100,000 requests/day (reset 00:00 UTC; over the limit you get Error 1027). **10 ms CPU per request**, and waiting on network I/O doesn't count. No duration limit while the client stays connected, so streaming is fine. 128 MB memory. 50 subrequests per request. 6 simultaneous connections waiting for headers. 64 MiB Worker size. 100 Workers. 5 cron triggers. Static-asset requests are free and unlimited. | [V] developers.cloudflare.com/workers/platform/limits (updated 2026-11-25) | The relay fits if the stream body is piped through rather than re-parsed in JS (§5.2). |
| **Cloudflare Workers Paid** | $5/mo minimum. 10M requests/mo then $0.30/M. 30M CPU-ms/mo then $0.02/M CPU-ms. CPU up to 5 min per request. | [V] | The first scale-triggered cost (§7). |
| **Durable Objects (Free)** | SQLite-backed only. 100,000 requests/day. 13,000 GB-s/day. Rows written 100,000/day. Over the free limits, "further operations of that type will fail". Soft limit of about 1,000 requests/s per object, with unlimited objects. | [V] DO pricing and limits pages | Use them for per-install token buckets (one object per install) and the spend ledger. |
| **Workers KV (Free)** | 100,000 reads/day but only **1,000 writes/day** | [V] | **Don't** use KV for rate-limit counters. Use it only for read-mostly config. |
| **Workers Rate Limiting binding** | Per-location, approximate. Period 10 s or 60 s only. | [V] (free-plan availability **[U]**) | Use it only as a cheap first-line flood guard per IP or install. Buckets live in DOs. |
| **Cloudflare R2 (Free)** | 10 GB-month, 1M Class A + 10M Class B operations/mo, **egress free** | [V] | Self-hosted OTA bundles and model-weight downloads for on-device models. |
| **Supabase Free** | 500 MB DB, 50k MAU, 5 GB egress, 1 GB storage, 500k Edge Function invocations, **paused after 1 week of inactivity**, **no automatic backups**, max 2 active projects | [V] supabase.com/pricing | **Drop it** for v1 (§5.7). |
| **Sentry Developer** | $0, **1 user**, 5k errors, 5 GB logs, 5M spans, **50 replays**, 1 cron monitor, 1 uptime monitor, 1 GB attachments, 30-day lookback, email alerts only (third-party integrations are Team+) | [V] sentry.io/pricing | Fine for opt-in crash reporting. |
| **PostHog Free** | 1M analytics events, 1M feature-flag requests, 100k exceptions, 5k web / 2.5k mobile replays, 1,500 survey responses, 1 project, 1-year retention, no card needed | [V] posthog.com/pricing | Optional and opt-in only. Kill switches move to our own Worker (§5.8). |
| **RevenueCat** | Free below $2.5k MTR. In any month at ≥ $2.5k, 1% of MTR. A card is optional, but without one, "parts of the product will become unavailable" at $2.5k. | [V] revenuecat.com/pricing | Keep it behind an `EntitlementsPort` (§5.9). |
| **Maestro** | CLI, Studio, MCP and Viewer: free and open source, run locally. **Maestro Cloud: $250 per device per month.** | [V] maestro.dev/pricing | Run locally on the Android emulator, plus GitHub Actions with KVM, plus Codemagic for iOS. |
| **Codemagic (personal)** | **500 free macOS M2 minutes/mo**, 1 concurrent build, 120-min builds, 30-day artefact retention. No free Linux or Windows minutes. Teams get no free minutes. | [V] codemagic.io/pricing; [V3] signing up may not need a card | Our **free iOS E2E runner and iOS build overflow**. |
| **Codemagic Patch (OTA)** | Hosted: free up to 100K MAU, then $99/mo per 100K. Self-hosting is free under 1M MAU (source-available). Uses its own SDK, not expo-updates. | [V3] | Fallback OTA option (§2.2). |
| **Rive** | Free plan exports **play a Rive splash screen**. Cadet costs $108/seat/yr ($17/mo). 3 collaborative files on Free. | [V3] (this matches the 05 doc, which checked rive.app/pricing) | **Replace it** (§4). |
| **LottieFiles Lottie Creator** | Free accounts can **export 5 animations** (another page on the same site says 50). Paid plans from $19.99/mo. | [V3] | Not used. |
| **Glaxnimate** (KDE) | Free, GPL-3+, exports Lottie / animated WebP / SVG. v0.6.0 released March 2026. | [V3] | Free way to author Lottie if we ever need it. |
| **Apple App Attest** | No fee. Attest only once per install, and keep attestation below about 100 requests/s across all installs (Apple doesn't publish quotas). Assertions are verified on our own server, with no call to Apple. | [V3] Apple docs and forums, quoted | Free abuse control (§5.4). |
| **Google Play Integrity** | Default **10,000 requests/day** per Cloud project, both for token requests and for decryptions. Free. Increases are possible once the app is on Play. | [V3] developer.android.com setup page, quoted | Cache verdicts and issue our own session tokens (§5.4). |
| **Google Play new personal account** | A closed test with **12 testers opted in for 14 consecutive days** is required before production. Organisation accounts are exempt but need a D-U-N-S number. | [V3] Play Console Help 14151465 | Not a money cost, but a **schedule cost**: start the closed test ≥ 3 weeks before launch. |

---

## 2. Expo services (formerly "EAS")

Expo renamed its services: "EAS Build" is now "Expo Build", and so on. The CLI, `eas.json` and the docs URLs keep the `eas` name [V].

### 2.1 Builds
- **iOS: 15 cloud builds a month** is enough if we're disciplined:
  1. One `development` build per native-dependency change. After that, JS iterates over Metro or OTA.
  2. `preview` builds only for testers.
  3. `production` builds only for release candidates.

  Simulator builds (`ios.simulator: true`) also count. One simulator build per week feeds the iOS E2E runs on Codemagic (§3.4).
- **Android:** build locally for free and without limit (Android Studio/Gradle on Windows, or `eas build --local` under WSL, which Expo doesn't officially support on Windows [V]). Save the cloud Android builds for release AABs, which keeps signing consistent.
- **Overflow:** Codemagic's 500 M2 minutes cover about 15–20 iOS builds of 25–30 minutes each [U: our build length]. EAS stays the primary path because it manages credentials.
- **Queue:** the low-priority queue can wait 90+ minutes at peak [V]. Trigger builds with `--no-wait` and don't block PRs on them.
- **Triggering builds:** trigger EAS builds from GitHub Actions with `eas build --no-wait` and an `EXPO_TOKEN` secret. They use the build quota, not the 60 free Workflow minutes. Keep Expo Workflows only for update, submit and fingerprint jobs, which run within the 60 minutes.

### 2.2 Over-the-air updates: decide before the first store binary
`updates.url` is compiled into the binary [V: it's a native config key], so the OTA host has to be chosen **before v1 ships**.

| Option | Cost | Notes |
|---|---|---|
| EAS Update Free | $0 up to 1k updating MAU, then a **hard cap** (what happens after it is [U]) | Fine for preview and test channels. Risky for production after launch. |
| EAS Update Starter | $19/mo + $0.005 per MAU over 3k | Violates the free-first rule. |
| **Self-hosted Expo Updates protocol on Cloudflare (Worker + R2)** | $0 (R2 egress is free; Worker requests count toward the 100k/day) | expo-updates officially supports custom servers that implement the open protocol, plus self-managed `codeSigningCertificate` [V]. Ready-made MIT options: **Open OTA** (focux/open-ota, which runs on Workers + D1 + R2 + Analytics Engine + Access [V3]; **whether it fits Workers Free is [U]**) or **xprem** (formerly expo-open-ota; a Go server plus S3/R2, which would need hosting) [V3]. |
| Codemagic Patch | $0 up to 100K MAU hosted | Third-party SDK instead of expo-updates, plus a new binary [V3]. A fallback. |

**Recommendation:**
- Spike a minimal **self-hosted Expo Updates server on Workers + R2** in week 1, with code signing on. Start from Open OTA or Expo's `custom-expo-updates-server` example.
- Point `production` at it. Keep EAS Update only for the `preview` channel (testers, well under 1k MAU).
- To keep the 100k/day budget safe, only check for updates on cold start, at most once every 24 hours.
- Privacy: the update request reveals only the runtime version, platform and a random client ID. Document this in the privacy policy.

---

## 3. CI/CD without paid tiers

### 3.1 What runs where (all free)

| Job | Where | Cost |
|---|---|---|
| typecheck / lint / format / knip / unit (Vitest) / contracts | GitHub Actions `ubuntu-slim` (≤ 15 min, no Docker) | $0.002/min |
| Jest (app), relay tests (Miniflare / `wrangler dev`), evals-smoke (fixture mode) | `ubuntu-latest` | $0.006/min |
| Android Maestro E2E | **Locally** on the Windows Android emulator (pre-push, founder or agents). In CI: `ubuntu-latest` with KVM enabled through udev + `reactivecircus/android-emulator-runner` (x86_64; the ARM runners have no `/dev/kvm`) [V3] | about $0.10–0.15 per run [U: duration] |
| iOS Maestro E2E | **Codemagic personal free M2 minutes.** Download the EAS simulator `.app` and run `maestro test` on the Xcode simulator | $0 within 500 min. **Whether Maestro runs on the Codemagic image is [U]**; spike it in week 1 |
| iOS builds and TestFlight | EAS Build + Submit (Free) | $0, 15/mo |
| Heavy or occasional jobs (full evals, asset pipeline) | **Self-hosted runner** on the founder's Windows PC (free [V]), restricted to `workflow_dispatch` and a nightly schedule | $0 |

Removing Supabase also removes the Docker-heavy `db` and `edge` jobs (pgTAP, Supabase local), which were the most expensive CI jobs.

### 3.2 Monthly Actions budget (≈ $12)
Assume 120 PRs a month:
- 3 slim jobs × 4 min = $0.024 per PR;
- 2 standard jobs × 6 min = $0.072 per PR;
- so about $11.5 for the PRs alone.

That is too tight, so:
- path-filter jobs (Turborepo `--filter=...[origin/main]` and `dorny/paths-filter`);
- cache the pnpm store and `.turbo` with `actions/cache` (10 GB of free cache);
- run Android E2E only on merges to `main` and nightly (about 40 runs × $0.12 ≈ $5), or locally;
- set `retention-days: 3` for artefacts, to stay under the 500 MB storage limit.

If we go over: GitHub Free accounts without a payment method can't spend past the included usage, so jobs stop until the reset [U: exact behaviour]. The fallback is to move more jobs to the self-hosted runner.

### 3.3 Enforcing "PR + green CI" without GitHub Pro
Rulesets and branch protection are unavailable on a private repo under GitHub Free [V]. Making the repo public would unlock them, along with free unlimited runners and CodeQL. It is **rejected** because it would publish the persona prompts, the crisis lexicon (an attacker could study how to evade it), the eval sets, and the business itself.

The substitute has three layers. It is defence in depth, because only the founder and agents ever push to the repo:
1. **Prevent at the agent:** a Claude Code `PreToolUse` hook in the orchestrator-owned `.claude/settings.json` that:
   - denies `git push` to `main`/`master` and any `--force`;
   - denies `gh pr merge` unless `gh pr checks <n> --required` (or all checks) reports success.

   Agents merge only through `pnpm ship <pr>`, a script that runs `gh pr checks --watch --fail-fast` and then `gh pr merge --squash --delete-branch`.
2. **Prevent locally:** a lefthook `pre-push` hook rejects pushes to `main` (the founder can override it consciously with `--no-verify`).
3. **Detect on the server:** an `on: push: branches: [main]` workflow on `ubuntu-slim` checks:
   - that `gh api repos/{o}/{r}/commits/{sha}/pulls` returns a merged PR;
   - that the PR head's check-suite conclusion was `success`.

   If either fails, the workflow fails, opens an issue labelled `policy-violation`, and opens a revert PR. This detects violations within minutes rather than preventing them. That's acceptable for a solo founder plus agents.

This file and `.claude/settings.json` are orchestrator-owned. This section is a proposal for them.

### 3.4 Security scanning (free)
- gitleaks: in a lefthook pre-commit hook and in CI.
- semgrep CE with custom rules, osv-scanner, zizmor, and Actions pinned by SHA: all free tools running on the free minutes.
- CodeQL isn't available on private repos without a licence [V].

---

## 4. Replacing Rive (free animation stack for Hollis)

### 4.1 Options evaluated

| Option | Cost | Mesh deform | Live params (gaze, blink, mood, 13 scute colours, accessories, rings) | Authoring | RN runtime | Verdict |
|---|---|---|---|---|---|---|
| Rive Free | $0, **with a splash screen** | Yes | Yes (data binding) | Rive editor plus the Rive MCP | `@rive-app/react-native` (MIT). The 05 doc notes Nitro API churn and an iOS remount crash (#449) | ✗ Splash screen is unacceptable for a premium app |
| Rive Cadet | $108/yr | Yes | Yes | Same | Same | ✗ Paid |
| **Skia + Reanimated cutout rig (custom)** | **$0** | **Yes:** textured `Vertices` + skinning in a worklet [V Context7] | **Yes:** shared values drive everything; the scutes use a SkSL ID-map shader | **Blender** (free; Claude drives it through MCP) + an exporter script + a dev-only "Rig Lab" screen | `@shopify/react-native-skia` (now in the `wcandillon/react-native-skia` docs), already in the stack for the glasshouse | ✓ **Recommended** |
| Lottie (`lottie-react-native`) | $0 runtime. Free authoring via Glaxnimate (GPL), lottiecreator.app, Synfig; LottieFiles Creator allows 5 free exports | **No** (Bodymovin doesn't export puppet/mesh deformation [U]) | Limited: colour/keypath overrides; no continuous procedural gaze | Glaxnimate is vector-first, not a cutout-raster rig | Mature | ✗ for Hollis. Acceptable for tiny UI flourishes, but Skia/Reanimated covers those too, so **don't add it** |
| Blender-rendered sprite-sheet flipbooks | $0 | n/a (pre-rendered frames) | No continuous params; memory-heavy (each 512² RGBA frame is 1 MB of GPU memory) | Blender | Skia `Atlas` | ✓ **Only as a supplement** for rare complex actions (retreating into the shell, the errand departure) |
| Spine | Paid licence [U price] | Yes | Yes | Spine editor | Community RN ports [U] | ✗ Paid |
| Live2D Cubism | Free only under a revenue threshold [U] | Yes | Yes | Cubism editor | No official RN runtime [U] | ✗ Licence risk plus runtime gap |
| Inochi2D (BSD-2) | $0 | Yes | Yes | Inochi Creator | No RN runtime [U] | ✗ We'd have to port the runtime |
| DragonBones | $0 | Yes | Partial | Editor appears unmaintained [U] | Old community ports [U] | ✗ |

### 4.2 Recommended design: "Hollis Rig v1" on Skia
**Pipeline (free; most of it scripted through the Blender MCP):**
1. Blender renders the layered parts with the gouache NPR shader at the canonical camera, as in the 05 doc. Parts: head, upper and lower lids, pupils, neck segments, shell base, the shell **ID map**, legs and accessories.
2. In the same .blend, a **2D cutout rig**:
   - one subdivided textured plane per deformable part (neck, lids, cheeks, about 150 vertices in total);
   - an Armature with ≤ 20 bones and automatic weights;
   - a pruning step that keeps at most 2 influences per vertex.

   Key poses (blink, gaze extremes, moods, neck extension) are Blender Actions.
3. `export_rig.py` writes `hollis.rig.json`. It contains:
   - bones in topological order (`parent < index`) with rest TRS;
   - parts with their atlas rect, bone, z, and an optional mesh (rest vertices, UVs, Uint16 indices, packed `(boneIdx, weight)×2`);
   - pose clips as per-bone TRS deltas.

   It also packs `hollis.atlas.webp`, sized for an atlas of at most 2048² (about 16 MB GPU) [U: final size].
4. Zod 4 validates the rig at build time. A CI size budget applies: rig.json ≤ 200 KB, atlas ≤ 3 MB on disk.

**Runtime (package `packages/character`, replacing the Rive wrapper):**
- **Data structures:** everything is preallocated, so there is no allocation per frame and no GC.
  - `Float32Array local[B*5]`, `world[B*6]` (2D affine), `skinned[V*2]`;
  - `Uint8Array parent[B]`;
  - `Uint16Array indices`;
  - pose clips as `Float32Array[B*5]`;
  - parameters in Reanimated shared values.
- **Per-frame algorithm,** on the UI thread in one `useFrameCallback` worklet:
  1. **Parameter → pose blend:** weighted sum of K active layers (base idle, mood, gaze 2D blend, blink, neck). O(B·K), with B ≤ 20 and K ≤ 5.
  2. **Forward kinematics:** one pass in index order, `world[i] = world[parent[i]] ∘ local[i]`. O(B). Topological order makes recursion and a stack unnecessary.
  3. **Linear-blend skinning:** O(V·k), with V ≤ 150 and k ≤ 2. Written in place, then `skinned.modify()`. Skia's docs recommend Float32Array plus `modify` for meshes updated every frame [V].
  4. **Rigid parts:** `useRSXformBuffer` drives one `Atlas` draw per z-band. Skia turns an atlas into a single `drawVertices` call [V]. RSXform allows rotation, uniform scale and translation only; anything that needs non-uniform scale becomes a mesh.

  Total per frame is about 600 multiply-adds, well under 0.5 ms [U until profiled on a low-end Android device].
- **Draw order:** about 4–6 draw calls (back legs → shell → neck mesh → head atlas → lids mesh → accessories).
- **Scutes:** a `RuntimeEffect` SkSL shader samples the shell base and the ID map, then looks up `uniform half3 palette[13]`. It is O(1) per pixel on the GPU, and a colour change only updates a uniform. This replaces the potrace → 13 Rive paths step from the 05 doc. It also avoids the open question about Rive's multiply blend.
- **Rings:** `ringCount` sets a procedural ring overlay (Skia paths) on the shell, a function of ringCount only.
- **Behaviour:**
  - Blink: a Poisson scheduler (exponential inter-arrival, mean about 4 s, with a 15% chance of a double blink).
  - Gaze: a critically damped spring toward a target (touch point, idle saccade or text caret).
  - Breathing: a sine wave whose rate and amplitude are set per mood.
  - Mood changes: eased crossfades of 300–600 ms.
  - All of these are O(1) per frame.
- **State machine:** a pure TypeScript reducer over a discriminated union (`idle | listening | thinking | writing | away_on_errand | returning | resting`, plus an extension slot for the gamification spec's brumation). Transitions are O(1) and unit-tested in Vitest with a fake clock. It replaces Rive's state machine and is easier to review and test.
- **Accessibility:** under Reduce Motion, idle saccades, breathing amplitude and flipbooks are turned off. Hollis then holds still poses with lid blinks only.
- **Testing:** deterministic pose snapshots (rig JSON + parameters + time → `world[]` arrays) in Vitest, plus a dev-only **Rig Lab** screen with sliders for founder approval. Visual goldens through offscreen Skia rendering [U: headless Skia in Node/CI].

**Trade-offs versus Rive:**
- We lose Rive's visual state-machine editor and timeline, and its MCP.
- We gain:
  - $0 and no splash screen;
  - **one renderer instead of two**, which removes the "transparent RiveView over the Skia canvas" spike and the Rive Nitro churn and iOS remount risks noted in 05;
  - a smaller binary, with no Rive native runtime;
  - full testability.
- The cost is about 1.5–2.5 engineer-weeks for the exporter, runtime and Rig Lab [U: estimate]. Most of it is in W1's lane.
- **Week-1 spike:** draw a 150-vertex skinned mesh, an atlas of 20 parts and the scute shader at 60 fps on a low-end Android device and an iPhone, with Reduce Motion handled.

---

## 5. Backend and services under local-first + free-first

### 5.1 Shape
- **Mobile app:** owns all user data in an encrypted on-device DB. Uses local notifications through `expo-notifications`, which needs no push server or token. Handles user-owned E2E backups to iCloud Drive or Google Drive files through the OS pickers. None of this costs anything or needs a server.
- **Cloudflare Worker "relay":** stateless. It:
  - checks the install token;
  - applies token buckets and the cost breaker;
  - injects the provider key and the frozen persona prefix (by ID);
  - holds a model allowlist and a `max_tokens` cap;
  - retries upstream 429/529 with jittered backoff before the first byte;
  - falls back to another model;
  - pipes the stream through.
- **Durable Objects:** a `InstallBucket` per install (`idFromName(installId)`) and a sharded `SpendLedger`.
- **Static assets on the same Worker:** privacy policy, terms, data-deletion info and OTA manifests. Static requests are free and unlimited [V].

### 5.2 Keeping the relay under 10 ms of CPU (Workers Free)
- Waiting on network I/O doesn't count as CPU [V], so a 30-second stream costs almost no CPU **if JS doesn't touch every chunk**.
- **Rule:** `return new Response(upstream.body, …)` passes the stream through. **Normalising each provider's events happens in the ModelProvider adapter on the device** (or in a thin edge adapter only where a provider needs it). That keeps the relay provider-agnostic and cheap, and puts the normalisation in the adapter, as requirement 4 asks.
- **Cost accounting without parsing the whole stream:**
  1. **Reserve** pessimistically at turn start (input-token estimate + `max_tokens`) in the InstallBucket.
  2. **Reconcile** asynchronously with `body.tee()` + `ctx.waitUntil`, scanning only for the final `usage` event using native `TextDecoder`/`indexOf` [U: CPU cost, so measure it with Workers Logs `cpuTime`].
  3. **Hourly cron:** cross-check spend against the provider's usage/cost reporting API [U: exact Anthropic Admin API endpoint; W3 should verify it].
- CPU risks to measure in the week-1 spike:
  - **App Attest attestation verification** (CBOR + X.509 chain + ECDSA in JS) **may exceed 10 ms** [U]. It happens only once per install. If it does exceed the limit, either move to Workers Paid or use the Rust/WASM verifier.
  - Per-request verification of our own HMAC session token is much less than 1 ms (WebCrypto).

### 5.3 Capacity of the free tier (back-of-envelope)
- Per active user per day: about 15 chat turns, about 5 background LLM calls (extraction, letters), about 2 config/OTA/token-refresh calls. That's about 22 Worker requests and about 20 DO requests.
- 100,000 / 22 ≈ **4,500 DAU** before the daily cap. The DO request cap (100k/day) gives the same ceiling.
- At that point the LLM bill is roughly 4,500 × 20 calls × ~$0.002–0.004 ≈ **$180–360/day** [U: depends on models and caching]. So the **$5/mo Workers Paid plan is under 0.1% of costs**.
- Recommendation: switch on Workers Paid at public launch, or at the latest when sustained traffic passes 60k requests/day. Then the free plan's hard 1027 / 1102 walls never interrupt Hollis mid-thought, which serves the "no hard walls" requirement.
- Until then, the client treats 1027/1102/429 from the relay as `ProviderUnavailable` and shows a calm, in-character "the glass is fogged; I'll write when it clears" with an automatic retry. **The crisis card is fully local and never depends on the relay.**

### 5.4 Abuse controls (all free)
- **iOS:** App Attest. Attest once per install (Apple expects one `attestKey` per install and less than about 100 requests/s globally [V3]). Roll it out in stages. Verify assertions locally on the relay.
- **Android:** Play Integrity standard requests, with a default of 10k/day [V3]. Call it at install, then at most once every 24–72 hours, and issue our own short-lived signed session token in between. 10k/day then covers well over 10k DAU. Request a quota increase once the app is on Play.
- **Per-install token buckets** live in the per-install DO, so the throughput limit is per object (soft limit ~1k req/s [V]) and installs never share a hot object. The token bucket is O(1) time and O(1) space per install: `{tokens, lastRefillMs}`, refilled lazily.
- **Global cost breaker:**
  - a `SpendLedger` sharded N ways (for example 16, chosen by `hash(installId) % 16`), aggregated by a cron every 1–5 minutes into a single `BreakerState`;
  - each isolate caches `BreakerState` for 15 s, so no single object sits on the hot path;
  - states are `normal` → `degrade` (route to the cheaper model) → `protect` (new sessions are queued politely). **A turn already streaming always completes.**
- **Cloudflare Rate Limiting binding:** an approximate per-location flood guard per IP or install, with 10 s or 60 s windows [V]. It is not the fairness mechanism.

### 5.5 KV trap
KV Free allows only 1,000 writes a day [V]. Use KV only for read-mostly config (model registry, persona prefix IDs, kill switches). Never use it for counters.

### 5.6 Is load balancing needed?
**No.**
- Workers are anycast across Cloudflare's network, with "no general limit on requests per second" [V].
- Upstream LLM providers do their own balancing.
- The only single-object risks are a global DO or a shared provider key's rate limit. The first is handled by sharding plus per-isolate caching. The second is handled by multi-key or multi-provider fallback in the model registry (the ModelProvider port), with retries using jittered exponential backoff that honours `retry-after`.

### 5.7 Supabase verdict
- **Drop it from v1.** Under local-first with no accounts, there's no server-side user data to store.
- The free tier pauses after 7 days of inactivity and has no backups [V], so it couldn't hold production data anyway.
- Relay state lives in DO SQLite instead (free).
- This removes the pgTAP, Supabase-local and Docker CI jobs, plus the `supabase/` folder ownership, from the plan. The orchestrator must update 03-plan-review and CLAUDE.md, which mention `supabase/config.toml` and edge `_shared/core`.
- Revisit only if a future feature truly needs a server database, such as an opt-in multi-device sync relay. Even then, D1 or DO with E2E-encrypted blobs is the free-first default.

### 5.8 Telemetry (privacy-safe, free)
- **Crashes:**
  - Sentry Developer ($0, 1 user, 5k errors/mo, 30 days) [V], **opt-in at the consent screen** (off by default);
  - `sendDefaultPii: false`, a scrubbing `beforeSend`, no console or text breadcrumbs, and the existing canary test that no message content leaks;
  - past 5k errors a month, events are dropped; there's no bill.
- **Product analytics:** PostHog Free is optional and opt-in only, with anonymous events and no person profiles [U: exact RN option name]. Consider skipping it entirely for v1. Expo Observe Free (100k events) can supply launch metrics without a third SDK [V].
- **Feature flags and kill switches:** serve them from our own Worker as a signed static JSON (free and unlimited as a static asset [V]). Cache on device with a TTL. Fail safe to the cached value. Zero third-party calls, nothing for consent to cover, and no need for PostHog's flag product.

### 5.9 Purchases
- **RevenueCat:** free below $2.5k MTR, then 1% [V]. It works with anonymous app-user IDs, so no accounts are needed. Wrap it in an `EntitlementsPort`.
- **Zero-revenue-share alternative,** if the founder wants to avoid that 1%: `expo-iap`/`react-native-iap`, with the Worker verifying StoreKit 2 signed JWS transactions (Apple x5c chain) and calling the Google Play Developer API `purchases.subscriptionsv2` with a service-account JWT [U: library choice, Workers CPU for verifying the chain].
- **Recommendation:** ship v1 on RevenueCat. Billing bugs are the costliest bugs, and it is $0 until the app earns $2.5k a month. Revisit at that threshold.
- Disclose RevenueCat as a processor in the privacy policy.

---

## 6. Asset-pipeline cost items (from 05) and free replacements

| 05 item | Cost | Free replacement |
|---|---|---|
| Rive Cadet | $108/yr | §4 Skia rig ($0) |
| fal.ai style frames (Nano Banana Pro) | about $10–20 once | Optional. Use Blender MCP `look` renders of shader tests as the style bible. The Blender MCP `generate_image`/`generate_3d` tools **may consume the founder's credits** (per the MCP's own description), so use them only if the founder already has credits. |
| ElevenLabs Starter (sound effects) | $6/mo, only for Plan B | Plan A, the founder recording with a phone (already preferred), plus Kenney/Freesound **CC0** files, finished with ffmpeg |
| Fonts | $0 | Instrument Serif, Newsreader and Instrument Sans (OFL) |
| ImageMagick / libvips / ffmpeg / GIMP / Krita / Blender | $0 | — |

---

## 7. Recommended zero-cost stack

| Concern | Choice | Monthly cost |
|---|---|---|
| App | Expo SDK 58 / RN 0.88 (MIT) | $0 |
| Character / animation | **Skia + Reanimated cutout rig**, Blender-authored | $0 |
| Builds | Expo Build Free (15 iOS + 15 Android) + local Android + Codemagic overflow | $0 |
| Store submission | Expo Submit | $0 |
| OTA | Self-hosted Expo Updates protocol on Workers + R2 (EAS Update Free for preview only) | $0 |
| CI | GitHub Actions Free ($12 included; ubuntu-slim first) + self-hosted Windows runner + Codemagic iOS E2E | $0 |
| Merge policy | Agent hook + lefthook + post-push audit workflow (§3.3) | $0 |
| E2E | Maestro CLI/Studio locally; Android in Actions with KVM; iOS on Codemagic | $0 |
| LLM relay / rate limits | Cloudflare Workers Free + SQLite Durable Objects | $0 (until ~4.5k DAU) |
| Legal pages / deletion info / flags | Static assets on the same Worker (`*.workers.dev` or a custom domain) | $0 |
| Server DB | None (local-first); DO SQLite for relay state | $0 |
| Crashes | Sentry Developer, opt-in | $0 |
| Analytics | None at v1, or PostHog Free opt-in | $0 |
| Purchases | RevenueCat (behind a port) | $0 below $2.5k MTR |
| Abuse | App Attest + Play Integrity + DO buckets | $0 |
| Notifications | Local only (`expo-notifications`) | $0 |
| Backup | User-owned E2E file to iCloud Drive / Google Drive | $0 |
| Security scanning | gitleaks, semgrep CE, osv-scanner, zizmor | $0 |

---

## 8. Every remaining cost

**Unavoidable**
| Item | Cost | Status |
|---|---|---|
| Apple Developer Program | $99/yr | founder-stated; not re-checked [U] |
| Google Play developer registration | $25 once | founder-stated; not re-checked [U] |
| LLM / VLM API usage | pay per token; by far the dominant cost | design-dependent |

**Conditional (only at scale or once revenue exists)**
| Item | Trigger | Cost |
|---|---|---|
| Cloudflare Workers Paid | above ~60k requests/day sustained, attestation CPU over 10 ms, or simply at public launch (recommended) | $5/mo minimum + $0.30/M requests above 10M [V] |
| RevenueCat | any month with MTR ≥ $2.5k | 1% of MTR [V] |
| Play Integrity quota increase | above 10k/day | free to request [V3] |
| R2 above 10 GB, or above 1M Class A operations a month | unlikely | $0.015/GB-mo [U: exact Standard rate] |

**Optional / recommended**
| Item | Cost | Why |
|---|---|---|
| Custom domain (Cloudflare Registrar sells at cost) | about $10–11/yr for a .com [U] | Gives a professional privacy-policy/support URL and support email via free Cloudflare Email Routing. `*.workers.dev` works at $0 but looks less premium. |
| fal.ai style frames | about $10–20 once | Can be skipped. |
| A low-end Android test phone | one-off hardware, if the founder doesn't own one | Needed for the performance spike. |

**Explicitly avoided:**
- GitHub Pro ($4/mo).
- Rive Cadet ($108/yr).
- Expo Starter ($19/mo).
- Maestro Cloud ($250 per device per month).
- Sentry Team ($26/mo).
- Supabase Pro ($25/mo) [U: not re-checked today].
- ElevenLabs ($6/mo).

**Schedule costs (not money):**
- Google Play's 12-tester × 14-day closed test for personal accounts [V3]: start ≥ 3 weeks before launch.
- The low-priority EAS queue.

---

## 9. Required changes to existing docs (proposals to the orchestrator)
1. **PLAN.md / 05-asset-pipeline:**
   - Replace "Rive rig" with "Skia cutout rig (`packages/character`)".
   - Remove the Rive MCP, Rive Cadet and the scute potrace → Rive-paths steps.
   - Add `export_rig.py`, `hollis.rig.json`, the atlas, the ID-map shader and the Rig Lab screen.
2. **04-test-harness:**
   - Remove EAS Workflows `type: maestro` and `linux-large-nested-virtualization`, which aren't on Free.
   - Remove the pgTAP and Supabase-local jobs.
   - Add GitHub Actions with KVM for Android, Codemagic for iOS, ubuntu-slim for light jobs, and the self-hosted runner.
3. **03-plan-review:**
   - Drop "GitHub Pro" (items 19 and 496). Add the §3.3 enforcement.
   - Replace the Supabase edge functions with the Cloudflare relay plus DOs.
4. **CLAUDE.md** (orchestrator-owned): update the frozen-interfaces list (`supabase/config.toml` and edge `_shared/core` become `relay/wrangler.jsonc` and `relay/src/core`) and the Supabase MCP rule.
5. **04-launch-readiness:**
   - Host the privacy policy and data-deletion info on Cloudflare static assets, not GitHub Pages, which would need Pro for a private repo.
   - Add the closed-test calendar.

### Open questions / week-1 spikes
1. The Skia rig at 60 fps on a low-end Android device and an iPhone (§4.2).
2. A self-hosted OTA server on Workers Free + R2, with code signing (§2.2). Check whether Open OTA runs on Workers Free.
3. Maestro on Codemagic's free M2 machine with an EAS simulator build (§3.1).
4. Relay CPU time: stream passthrough plus usage scan, and App Attest attestation verification (§5.2).
5. What EAS Update Free users actually see past 1k MAU [U].
6. Whether the Workers Rate Limiting binding is on the Free plan [U].

---

## 10. Sources
Fetched raw today (2026-12-06) unless marked as search-derived.
- Expo pricing (plain text): https://expo.dev/pricing.md and https://expo.dev/pricing
- Expo billing plans: https://docs.expo.dev/billing/plans/ ; FAQ on free quota: https://docs.expo.dev/billing/faq/ ; usage-based pricing: https://docs.expo.dev/billing/usage-based-pricing/
- Expo local builds (Windows/WSL note): https://docs.expo.dev/build-reference/local-builds/
- expo-updates custom server and code signing: https://docs.expo.dev/versions/latest/sdk/updates/ (also the redirect from https://docs.expo.dev/distribution/custom-updates-server/), https://github.com/expo/custom-expo-updates-server
- Open OTA: https://github.com/focux/open-ota , https://openota.dev/ (search-derived) ; xprem / expo-open-ota: https://github.com/axelmarciano/expo-open-ota , https://www.xprem.dev/ (search-derived)
- Codemagic pricing: https://codemagic.io/pricing/ ; docs: https://docs.codemagic.io/billing/pricing/ ; Patch FAQ: https://patch.codemagic.io/docs/faq (search-derived)
- GitHub Actions billing: https://docs.github.com/en/billing/concepts/product-billing/github-actions ; runner pricing: https://docs.github.com/en/billing/reference/actions-runner-pricing
- GitHub rulesets: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets ; protected branches: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
- GitHub Pages availability: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- GitHub code scanning licence: https://docs.github.com/en/code-security/code-scanning/introduction-to-code-scanning/about-code-scanning
- Self-hosted runner fee postponement (search-derived): https://github.blog/changelog/2025-12-16-coming-soon-simpler-pricing-and-a-better-experience-for-github-actions/ , https://bex.co/blog/2026/07/08/github-actions-runner-metering-backoff
- ubuntu-slim GA (search-derived): https://github.com/orgs/community/discussions/186166 , https://progosling.com/en/dev-digest/2026-01/github-actions-1vcpu-runner-ga
- Android emulator with KVM on Actions: https://github.com/ReactiveCircus/android-emulator-runner
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/ ; pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/ ; limits: https://developers.cloudflare.com/durable-objects/platform/limits/
- KV limits: https://developers.cloudflare.com/kv/platform/limits/ ; Rate Limiting binding: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ ; R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Supabase pricing: https://supabase.com/pricing
- Sentry pricing: https://sentry.io/pricing/
- PostHog pricing: https://posthog.com/pricing
- RevenueCat pricing: https://www.revenuecat.com/pricing/
- Maestro pricing: https://maestro.dev/pricing
- Rive pricing (search-derived; consistent with the 05 doc): https://rive.app/docs/account-admin/pricing
- Lottie Creator: https://lottiefiles.com/lottie-creator (search-derived) ; Glaxnimate: https://deepwiki.com/mbasaglia/glaxnimate (search-derived)
- React Native Skia Vertices / Atlas / useRSXformBuffer (Context7 `/wcandillon/react-native-skia`): https://github.com/wcandillon/react-native-skia/blob/main/apps/docs/docs/shapes/vertices.md , https://github.com/wcandillon/react-native-skia/blob/main/apps/docs/docs/shapes/atlas.md , https://github.com/wcandillon/react-native-skia/blob/main/apps/docs/docs/animations/hooks.md
- App Attest (search-derived): https://developer.apple.com/documentation/devicecheck/preparing-to-use-the-app-attest-service , https://developer.apple.com/forums/thread/759285
- Play Integrity quota (search-derived): https://developer.android.com/google/play/integrity/setup , https://developer.android.com/google/play/integrity/overview
- Play closed-testing rule (search-derived): https://support.google.com/googleplay/android-developer/answer/14151465
