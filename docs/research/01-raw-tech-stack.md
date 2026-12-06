# 2026 build stack for a cross-platform AI companion app (a Tolan-style clone)

*Researched 2026-12-06. Model prices come from Anthropic's live pricing page. Other vendor prices come mostly from third-party write-ups dated Sept–Nov 2026, so check each vendor's own pricing page before committing.*

## TL;DR: recommended stack

| Layer | Pick | Why (short) |
|---|---|---|
| App framework | **Expo SDK 58** (RN 0.88, React 19.3, New Architecture is mandatory) + **Expo Router** | One TypeScript codebase across app, edge functions and the Anthropic SDK. Over-the-air (OTA) updates. First-party plugins for every vendor below. |
| Character | **Rive** (`@rive-app/react-native` v0.5, built on Nitro) with state machines and data binding | A reactive character (idle, listening, talking, happy, sleepy), outfit swaps and lip-sync. Lottie only plays fixed timelines. |
| Subscriptions | **RevenueCat** + Paywalls v2 (`react-native-purchases-ui`) | Both app stores, remote paywalls, A/B tests. Free up to $2.5K monthly tracked revenue (MTR), then 1%. |
| Backend | **Supabase**: Auth, Postgres + pgvector, Edge Functions, Cron, Queues, Storage | SQL suits a relational memory model. Row-level security. pg_cron + pgmq handle proactive messages. Pro is $25/mo. |
| LLM | **Claude Haiku 5.5** by default, a router escalates to **Sonnet 5.5**, **Opus 5.5** only for rare offline jobs | Haiku costs about $0.0005 per chat turn, Sonnet about $0.01 (math below). |
| Voice | Cascaded pipeline: **LiveKit Agents** + **Deepgram Flux** STT + **ElevenLabs Flash / Cartesia Sonic** TTS + Claude | About $0.02–0.055 per minute, and Claude stays the brain. |
| Proactive pushes | `expo-notifications` → Expo Push Service (FCM/APNs). pg_cron → Edge Function → queue | 600 notifications/s per project, 100 per request. |
| Observability | **PostHog** (product + LLM analytics, flags) + **Sentry** | PostHog is built into SDK 58. Free tiers cover launch. |
| CI/CD and tests | EAS (now "Expo Build/Update") + Expo Workflows; Jest/jest-expo + React Native Testing Library; **Maestro**; LLM memory evals | Tolan's memory regressions followed app updates, so eval-gate every prompt or model change. |

---

## 1. Framework: Expo vs Flutter vs KMP

**State of play, late 2026**
- **Expo SDK 55** (released 2026-02-25) removed the Legacy Architecture entirely. It shipped RN 0.83, React 19.2, Expo Router v7, Hermes bytecode diffing ("75% smaller update downloads"), and MCP plus agent skills for Claude Code. ([Expo on X](https://x.com/expo/status/2026811977990025364), [byteiota](https://byteiota.com/expo-sdk-55-legacy-architecture-is-gone-migrate-now/))
- **Expo SDK 58** (2026-10-15) ships RN 0.88 and React 19.3, and builds against the iOS 27 SDK. Other changes: Expo Modules 2.0 beta, stable data loaders and native tabs in Expo Router, **a PostHog integration**, an experimental Rust transformer with 2× faster cold bundling, and a fingerprint default that triggers fewer native rebuilds. ([expo.dev/changelog/sdk-58](https://expo.dev/changelog/sdk-58), [paddyb](https://paddyb.com/tech/expo-sdk-58-new-features/))
- **Release cadence in 2026:** SDK 55 in Feb, 56 in May, 57 in Jun, 58 in Oct ([mringal](https://mringal.com/topics/expo/expo-sdk-versions)). Plan one SDK upgrade per quarter.
- **Gotchas since SDK 55:** `expo-av` was removed, so use `expo-audio` and `expo-video`. Android push no longer works in Expo Go, so you need dev builds. `eas update` now requires `--environment`. ([storyie](https://storyie.com/blog/expo-sdk-55-upgrade-practice))
- **Flutter** is at 3.47 and is often cited at about 46% share of cross-platform usage. **Compose Multiplatform** has been stable on iOS since May 2025 and is at 1.12.2. ([tech-insider](https://tech-insider.org/kotlin-multiplatform-vs-flutter-vs-react-native-2026/), [Kanopy](https://kanopylabs.com/blog/kotlin-multiplatform-vs-flutter-vs-react-native))

**Recommendation: Expo.**
1. **One language end to end.** The Supabase Edge Functions (Deno/TS), the Anthropic TS SDK, the LiveKit agent worker (Node) and the app all share types, including zod schemas for memory objects and structured outputs.
2. **OTA updates.** Copy, onboarding and paywall-adjacent UI ship without store review. Prompts belong server-side anyway.
3. **Vendor plugins exist for everything in this stack:** RevenueCat (no config plugin needed), LiveKit (`@livekit/react-native-expo-plugin`), Rive (Nitro), Sentry, PostHog.
4. **AI-assisted development.** Expo ships MCP and agent skills for Claude Code.

**When to pick something else:**
- **Flutter** if the team already knows Dart and the planet or wardrobe will be very game-like. Rive's Flutter runtime is first-class too.
- **KMP/CMP** only for a native-heavy Android team.

## 2. Character animation: Rive vs Lottie vs Reanimated sprites

- **Rive** has built-in state machines that react to inputs at runtime. Lottie plays a fixed timeline, and LottieInteractivity is a layer on top rather than a real state machine. ([unicornicons](https://unicornicons.com/learn/rive-vs-lottie), [yokaify](https://yokaify.com/blog/rive-vs-lottie))
- **File size is roughly a wash** for simple mascots: 40–80 KB for Rive vs 30–60 KB for Lottie ([yokaify](https://yokaify.com/blog/rive-vs-lottie)).
- **Rive RN runtime v0.5** (out of beta 2026-10-01) rebuilds the library on Nitro and Rive's new native runtimes ([Rive Oct 1](https://community.rive.app/c/announcements/rive-runtime-updates-october-1-2026), [Aug 3](https://community.rive.app/c/announcements/rive-runtime-updates-aug-3-2026), [GitHub](https://github.com/rive-app/rive-nitro-react-native)):
  - A worker-based command queue keeps Rive work off the main thread.
  - Margelo reports 94× faster multi-view loads and 4.7× lower memory use.
  - `rive-gen-types` generates type-safe `.riv` schemas.
  - A state machine is now **required**, and state machine inputs are **deprecated in favour of data binding** ([migration guide](https://rive.app/docs/runtimes/react-native/migration-guide)). Design the character around view-model properties from day one.

**How to wire it**
- **One `.riv` file, one main state machine,** with these data-bound properties:
  - `mood` (enum)
  - `isListening` / `isSpeaking` (bool)
  - `mouthOpen` or `viseme` (number, driven by TTS alignment timestamps)
  - `outfitId` / `hatId` (number) for the wardrobe
  - `energy` (number) for time of day
- **Lottie** only for marketing and confetti. **Reanimated or Skia** for the chat UI and the planet parallax.

## 3. Subscriptions: RevenueCat

- **Pricing:** free until $2,500 MTR, then 1% of MTR. No tiers, and RevenueCat's fee comes on top of the store cut. That is about 1.18% of proceeds at a 15% store fee. ([superapp.dev](https://superapp.dev/blog/revenuecat-pricing))
- **Paywalls v2** has been GA since June 2025 and can be changed remotely. An AI paywall editor and Paywall Rules arrived in June 2026. Show it with `RevenueCatUI.presentPaywallIfNeeded`. Expo Go only shows mock paywalls, so test real purchases in dev builds. ([shipnative](https://www.shipnative.dev/blog/in-app-purchases-expo-revenuecat))
- **Setup:**
  - Two entitlements, `lite` and `plus`, in one Offering with a monthly and an annual package each.
  - Place the paywall in Tolan's slot: after naming and voice, right before "meeting" the character.
  - **Sync entitlements to Postgres with RevenueCat webhooks** sent to an Edge Function. The server enforces voice-minute and message quotas and never trusts the client.

## 4. Backend: Supabase vs Firebase vs Convex

| | Supabase | Convex | Firebase |
|---|---|---|---|
| Data model | Postgres + **pgvector**, SQL, row-level security | Reactive TS document DB with built-in vectors | Firestore NoSQL |
| Price at entry | $25/org Pro, with 2M Edge invocations included, then $2/M ([docs](https://supabase.com/docs/guides/functions/pricing)) | $25 **per developer**; 25M function calls per developer ([jetadmin](https://www.jetadmin.io/blog/convex-vs-supabase/)) | Pay as you go |
| Estimated cost at 100K MAU | ~$100–300/mo ([Kanopy](https://kanopylabs.com/blog/supabase-vs-convex-vs-firebase-backend-for-ai-apps)) | ~$150–400/mo | varies |
| Memory and retrieval | Hybrid pgvector + full-text, joins, temporal fields | Vector search is newer and less flexible ([Developers Digest](https://www.developersdigest.tech/blog/convex-vs-supabase-ai-apps)) | Weak relational fit |

**Pick Supabase.** It provides:
- **Auth:** Sign in with Apple and Google, plus anonymous auth so the "personality reading" works before signup.
- **Edge Functions** as the LLM proxy.
- **Cron** (pg_cron + pg_net) and **Queues** (pgmq) ([schedule docs](https://supabase.com/docs/guides/functions/schedule-functions), [queues docs](https://supabase.com/docs/guides/queues/consuming-messages-with-edge-functions)). The automatic-embeddings guide runs pg_cron every 10 s ([docs](https://supabase.com/docs/guides/ai/automatic-embeddings)).

**Edge Function limits matter** ([limits](https://supabase.com/docs/guides/functions/limits)):
- 2 s of CPU per worker
- 400 s wall clock on Pro
- 150 s request idle timeout, so start the SSE stream immediately
- 256 MB memory

These limits are fine for streaming chat. They are **not** fine for realtime voice, which needs a long-lived worker (LiveKit agent on Fly, Railway or Render, or LiveKit Cloud).

**LLM proxy rules (never ship API keys in the app):**
- The Edge Function verifies the Supabase JWT.
- It checks the entitlement and quota rows.
- It runs memory retrieval (under 50 ms target).
- It calls Anthropic with streaming and relays SSE.
- The client reads the stream with `import { fetch } from 'expo/fetch'` and `res.body.getReader()`. Stock RN `fetch` can't stream, and `EventSource` can't send auth headers. Batch UI updates on a timer. ([majidalee](https://majidalee.dev/blog/stream-llm-responses-react-native-sse/), [DZone](https://dzone.com/articles/streaming-llm-tokens-into-react-native))
- Mint LiveKit, ElevenLabs and Deepgram tokens server-side too. Add App Attest / Play Integrity checks and per-user rate limits.

## 5. LLM layer: Claude models, streaming, caching

**Prices per MTok** ([Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)):

| Model | Input | 5-min cache write | Cache read | Output | Batch |
|---|---|---|---|---|---|
| `claude-haiku-5-5` (prompts ≤100K) | $0.10 | $0.125 | **$0.01** | $0.50 | −50% |
| `claude-haiku-5-5` (prompts >100K) | $0.50 | $0.625 | $0.05 | $2.50 | |
| `claude-sonnet-5-5` | $2 | $2.50 | **$0.10** (0.05×) | $10 | −50% |
| `claude-opus-5-5` | $4 | $5 | $0.20 | $20 | −50% |

**Routing**
- Follow Tolan's "tone router" ([summary of Paula Dozsa's talk](https://www.sean-weldon.com/blog/2026-09-17-tolan-voice-first-ai-companion-paula-dozsa-tolan)).
- **Haiku 5.5 at `effort: "low"`** handles casual turns, all voice turns, push copy, and memory extraction.
- **Sonnet 5.5** handles emotionally high-stakes turns (breakup, crisis-adjacent, milestones), the weekly memory "biographer" pass, and onboarding personality synthesis.
- **Opus 5.5** only offline, such as persona authoring and eval grading.

**API specifics that matter here** (from Anthropic's model notes)
- **Thinking and effort:**
  - Haiku 5.5 defaults to `medium` effort, so set `low` for chat.
  - On Sonnet 5.5, `thinking: {type:"disabled"}` returns a 400. Use `{type:"between_tools"}` or low effort.
  - Neither model accepts forced `tool_choice`. Use `auto` + `strict: true`, or structured outputs, for memory extraction JSON.
- **Keep prompts under 100K tokens on Haiku 5.5,** because prices jump 5× above that. Trim history and lean on summaries.
- **Prompt caching:**
  - The minimum cacheable prefix is 512 tokens on these models.
  - Order the prompt as: frozen persona + rules → core-profile notebook (rebuilt only at session start) → conversation history.
  - Inject per-turn retrieved memories as a **mid-conversation `role:"system"` message**, which keeps the cached prefix intact. Never put timestamps in the system prompt.
  - Verify hits with `usage.cache_read_input_tokens`.
- **Refusals:** check `stop_reason == "refusal"`. On Sonnet 5.5 send `fallbacks: "default"` with the `server-side-fallback-2026-07-01` beta. Haiku 5.5 has no server-side fallback, so retry on Sonnet yourself.
- **Batch API** (−50%) for nightly memory consolidation and for pre-generating tomorrow's proactive messages.

## 6. Long-term memory that fixes "forgetful and repetitive"

**Evidence that this is the wedge**
- Recent App Store review: "my Tolan is more forgetful and repetitive and that's not cool" ([App Store](https://apps.apple.com/us/app/tolan-your-friendly-guide/id6477549878?see-all=reviews&platform=iphone)).
- An October 2026 review says it keeps mixing things up and doesn't "keep facts straight" ([justuseapp](https://justuseapp.com/en/app/6477549878/tolan-alien-best-friend/reviews)).
- Another: "Since one of the last updates it sound like a computer talking."
- Tolan's own 9/29 known-issues thread lists memory lapses, repetitive questions, and Tolans leaking internal reasoning. The CEO admits **mistranscriptions become persistent memory errors** ([RoboRhythms](https://www.roborhythms.com/tolan-app-review/), [Airframe](https://www.airframe.ai/product/tolans-com/analysis)).

**What Tolan does** ([OpenAI case study](https://openai.com/index/tolan/))
- Memory is built "as a retrieval system, not a transcript."
- It stores facts, preferences and emotional "vibe" signals.
- A nightly compression job removes low-value or redundant entries.
- It queries memory with both the user message **and synthesized questions** (for example, "Who is the user married to?").
- Context is rebuilt every turn.
- Reported results: −30% recall errors and +20% next-day retention.

**Recommended architecture: Postgres-native, which you own**

| Tier | Storage | Written by | Read path |
|---|---|---|---|
| **Working** | last ~30 turns + rolling session summary | each turn | always in prompt (cached) |
| **Semantic "Notebook"** | `facts(id, subject, predicate, object, category, confidence, source_msg_id, valid_from, valid_to, last_confirmed_at, pinned, user_edited)` | Haiku extraction (structured output) after each session; merge/contradiction step closes `valid_to` instead of overwriting | top ~40 facts rendered into the cached prefix at session start (~1–2K tokens) |
| **Episodic** | `episodes(summary, emotion_valence, importance, occurred_at, embedding vector(384/1024))` with an HNSW index + `tsvector` | per-session summarizer; nightly consolidation (Batch) | hybrid score = cosine + full-text + recency decay + importance, top 5–8 |
| **Open loops** | `followups(topic, due_at, status)`, e.g. "interview Thursday" | extraction | injected as "ask about"; **drives proactive pushes** |
| **Anti-repetition ledger** | embeddings of the companion's last ~200 questions, jokes and stories | each assistant turn | inject "already asked/said, don't repeat"; reject near-duplicates (cosine > 0.9) and regenerate |

**Rules that directly target the complaint**
1. **User-editable Notebook screen:** view, edit, pin and delete facts, plus a "Forget that" chat command. This builds trust and supports deletion requests.
2. **Confidence-gate voice-derived facts.** Use low STT word confidence, or ask "wait, your sister's name is Mara?" before committing.
3. **Temporal validity, not overwrites.** "Moved to Austin" closes the old city fact.
4. **Retrieval uses the user message plus 2–3 Haiku-synthesized queries.**
5. **Memory regression evals in CI** (section 9). Every Tolan regression complaint is tied to "recent updates".

**Buy vs build**
- Mem0, Zep and Letta all claim LoCoMo leadership with conflicting, vendor-run numbers. Mem0 reports 92.5 LoCoMo and keeps graph memory on a $249/mo Pro tier. ([Mem0 2026](https://mem0.ai/blog/state-of-ai-agent-memory-2026), [comparison](https://theaiengineer.substack.com/p/cognee-vs-zep-vs-mem0-vs-letta))
- **Build on pgvector.** The memory model is the product's moat. Embeddings can run free in-function (Supabase gte-small) or at about $0.02–0.06/MTok (Voyage).

## 7. Voice (and video and screen share)

**Latency budget:** Tolan targets under about 2 s from end of speech to playback. +0.5 s measurably hurt retention. Smarter turn-taking cut early cutoffs by more than 50% for +60 ms. ([talk summary](https://www.sean-weldon.com/blog/2026-09-17-tolan-voice-first-ai-companion-paula-dozsa-tolan))

| Component | Option | Price |
|---|---|---|
| Transport and agent runtime | **LiveKit Agents** (Expo plugin + `agent-starter-react-native`) ([docs](https://docs.livekit.io/transport/sdk-platforms/expo/)) | Cloud: $0.01/agent-min after included minutes (Ship $50 = 5K min); or self-host the worker ([superdupr](https://superdupr.com/blog/livekit-pricing)) |
| STT | **Deepgram Flux**, conversational with built-in end-of-turn detection | $0.0077/min PAYG ($0.0065 on Growth) ([dograh](https://www.dograh.com/hub/blogs/deepgram-pricing)) |
| STT, free | Apple SpeechAnalyzer (iOS 26+) via `expo-speech-transcriber` / `@react-native-ai/apple`; Android SpeechRecognizer ([Callstack](https://www.callstack.com/blog/on-device-speech-transcription-with-apple-speechanalyzer)) | $0, but quality and VAD tradeoffs and asset downloads. Good for the free tier. |
| TTS, premium | **ElevenLabs Flash v2.5**, $40/M chars ≈ $0.04 per spoken minute; **Cartesia Sonic 3**, $37–50/M chars ([micdrop](https://micdrop.dev/blog/elevenlabs-api-pricing-voice-agent), [nineninesix](https://www.nineninesix.ai/blog/tts-api-pricing-comparison-2026)) | ~$0.02/session-min at 50% talk time |
| TTS, lean | Deepgram Aura-1 at $0.015/1K chars; Inworld TTS mini at about $0.009/min via LiveKit | ~$0.005–0.009/session-min |
| All-in alternatives (not Claude-native) | ElevenAgents at $0.08/min + LLM ([getmacha](https://www.getmacha.com/blog/elevenlabs-agents-pricing-explained)); OpenAI gpt-realtime-2.1-mini at about $0.02–0.05/min ([forasoft](https://www.forasoft.com/blog/article/openai-realtime-api-pricing)) | Use only if you drop Claude for voice |

**Cascaded cost per session-minute** (about 6 turns/min, mostly Haiku):

| Stack | Cost/min |
|---|---|
| **Premium** (LiveKit Cloud + Flux + ElevenLabs/Cartesia + Claude) | ~$0.045–0.055 |
| **Lean** (self-hosted worker + Flux + Aura-1/Inworld + Haiku) | ~$0.02 |

**Implementation details**
- Stream TTS from the first sentence.
- Drive Rive `mouthOpen` from TTS alignment timestamps.
- **Video:** a LiveKit camera track. Sample one frame every 3–5 s at 512 px into Claude vision, which is a few hundred tokens per frame.
- **Screen share:** an Android foreground service (plugin flag `enableScreenShareService`). iOS needs a ReplayKit broadcast extension. Ship screen share last.

## 8. Proactive "texts you first"

**Expo Push Service limits** ([docs](https://docs.expo.dev/push-notifications/sending-notifications/)):
- 600 notifications/s per project
- 100 messages per request
- Check receipts later. Delivery is at-least-once.

**Design:**
- A `proactive_jobs` table, filled from open loops, time-of-day rituals and inactivity triggers.
- **pg_cron every minute** → Edge Function, which:
  1. selects users who are due in their local-time window, outside quiet hours, and under the frequency cap (for example ≤2/day, backing off when ignored);
  2. writes the message into the chat thread;
  3. sends the push **with the actual message text**, matching Tolan's sample-message permission prompt;
  4. batches sends in 100s, throttled under 600/s with backoff;
  5. stores tickets and checks receipts.
- Use the Batch API at night to pre-generate tomorrow's messages at −50%. The cron then only sends.
- The single-call send-all pattern fails at scale. Queue it. ([UT-Dining issue](https://github.com/EthanL06/UT-Dining/issues/384))

## 9. Analytics, crashes, CI/CD, testing

- **PostHog** ([pricing](https://rybbit.com/blog/posthog-pricing)):
  - Free tier: 1M events, 2,500 **mobile** replays, 1M flag requests, 100K LLM-observability events. Mobile replays then cost $0.01 each.
  - Log per-user token and voice cost as events, plus margin-by-cohort dashboards.
  - Use feature flags for prompt and model A/B tests.
- **Sentry** ([costiq](https://getcostiq.com/pricing/sentry/)):
  - Team plan: $26/mo annual, with 50K errors and 50 replays.
  - `@sentry/react-native` config plugin uploads source maps. Replay needs dev or native builds.
- **EAS / Expo Build, Update and Workflows** ([pricing summary](https://superapp.dev/blog/expo-pricing)):
  - Starter: $19/mo (3K update MAU). Production: $199/mo (50K update MAU), then $0.005 per MAU.
  - Builds: $1–4 each.
  - Use fingerprint runtime versions and staged OTA rollouts.
- **Testing:**
  - Jest + `jest-expo` + React Native Testing Library for components and hooks.
  - Deno tests for Edge Functions.
  - `supabase start` locally + pgTAP for row-level-security policies.
  - **Maestro** flows (onboarding → paywall → first chat → push opt-in) run in Expo Workflows. The `maestro` job type is alpha. ([Expo docs](https://docs.expo.dev/eas/workflows/examples/e2e-tests/))
  - **LLM evals as a CI gate:** scripted multi-session conversations scored on:
    - fact recall accuracy
    - contradiction rate
    - repeated-question rate (embedding similarity against the ledger)
    - persona consistency (Opus as grader)
  - Block any prompt or model change that regresses these.

## 10. Per-user monthly cost model

**Assumptions**
- About 10K-token context, about 85% served from cache.
- 250 output tokens per turn, including low-effort thinking.
- 1 in 8 turns hits a cold cache.

**Cost per chat turn:** Haiku 5.5 ≈ **$0.0005**, Sonnet 5.5 ≈ **$0.010**, Opus 5.5 ≈ $0.02.

**Fixed per-user items:**
- Memory pipeline: nightly Haiku batch + weekly Sonnet batch ≈ $0.30
- Proactive messages: 2/day ≈ $0.06
- Infrastructure amortized (Supabase, Expo Update, PostHog, Sentry) ≈ $0.05

| Profile | Text | Voice | Memory, push, infra | **Total COGS** | Net revenue (15% store fee / 30%) | **Margin** |
|---|---|---|---|---|---|---|
| Free user (150 Haiku turns, on-device STT, no voice) | $0.08 | $0 | $0.10 | **~$0.20** | n/a | trial cost |
| **Lite $11.99**: 600 turns, 15% Sonnet; 30 voice min, premium | $1.15 | $1.50 | $0.41 | **~$3.10** | $10.19 / $8.39 (−$0.12 RevenueCat) | **~69% / ~62%** |
| **Plus $24.99**: 1,500 turns, 25% Sonnet; 200 voice min | $4.30 | $10 premium / $4 lean | $0.85 incl. vision | **~$15 / ~$9** | $21.24 / $17.49 (−$0.25 RevenueCat) | **~28% / ~56%** (premium/lean, 15% fee) |
| Plus power user: 3,000 turns + 1,000 voice min | ~$9 | $50 / $20 | ~$1 | **$30–60** | $21.24 | **negative** |

**Pricing implications**
1. **Voice dominates COGS,** so cap it.
   - Lite: about 30–60 voice min/mo.
   - Plus: a "fair use" limit of about 300 min/mo, or default to lean TTS after a threshold.
   - Enforce limits server-side from the RevenueCat-synced entitlement.
2. **Haiku-first routing** keeps text near $1–4/user/mo. A Sonnet-only build would cost about 5× more.
3. **Keep Haiku prompts under 100K tokens,** or prices jump 5×.
4. **Small Business Program (15% fee)** is worth about 10 points of margin. Annual plans improve cash flow as well.

## 11. Compliance to build in from day 1

California **SB 243** has applied since 2026-01-01 ([Jones Walker](https://www.joneswalker.com/en/insights/blogs/ai-law-blog/ai-regulatory-update-californias-sb-243-mandates-companion-ai-safety-and-accoun.html), [MoFo](https://www.mofo.com/resources/insights/251120-new-york-and-california-enact-landmark-ai)):
- **AI disclosure** to users.
- A **"may not be suitable for some minors" notice** for all users.
- A **published crisis protocol** with hotline referrals.
- For known minors: break and AI reminders every 3 hours, plus sexual-content limits.
- Annual reporting starts 2027-07-01.
- SB 1119 may change the minor-specific duties from 2027. Confirm with counsel.

New York has a similar companion-AI law.

**Build:**
- Age self-attestation at onboarding.
- A Haiku crisis classifier on every turn that escalates to a Sonnet response plus a resource card.
- A server-side disclosure and reminder scheduler.

## Key sources
- Expo: [SDK 58 changelog](https://expo.dev/changelog/sdk-58), [SDK 55 announcement](https://x.com/expo/status/2026811977990025364), [Maestro on Workflows](https://docs.expo.dev/eas/workflows/examples/e2e-tests/), [Push service](https://docs.expo.dev/push-notifications/sending-notifications/), [Expo pricing summary](https://superapp.dev/blog/expo-pricing)
- Rive: [RN runtime repo](https://github.com/rive-app/rive-nitro-react-native), [migration guide](https://rive.app/docs/runtimes/react-native/migration-guide), [Oct 2026 update](https://community.rive.app/c/announcements/rive-runtime-updates-october-1-2026), [Rive vs Lottie](https://yokaify.com/blog/rive-vs-lottie)
- RevenueCat: [pricing](https://superapp.dev/blog/revenuecat-pricing), [Expo + RevenueCat](https://www.shipnative.dev/blog/in-app-purchases-expo-revenuecat)
- Supabase: [Edge Functions pricing](https://supabase.com/docs/guides/functions/pricing), [limits](https://supabase.com/docs/guides/functions/limits), [Cron](https://supabase.com/docs/guides/functions/schedule-functions), [Queues](https://supabase.com/docs/guides/queues/consuming-messages-with-edge-functions); [Convex vs Supabase](https://www.jetadmin.io/blog/convex-vs-supabase/)
- Anthropic: [pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Tolan: [OpenAI case study](https://openai.com/index/tolan/), [Paula Dozsa talk summary](https://www.sean-weldon.com/blog/2026-09-17-tolan-voice-first-ai-companion-paula-dozsa-tolan), [RoboRhythms review](https://www.roborhythms.com/tolan-app-review/), [App Store reviews](https://apps.apple.com/us/app/tolan-your-friendly-guide/id6477549878?see-all=reviews&platform=iphone)
- Voice: [Deepgram pricing](https://www.dograh.com/hub/blogs/deepgram-pricing), [ElevenLabs API pricing](https://micdrop.dev/blog/elevenlabs-api-pricing-voice-agent), [TTS comparison](https://www.nineninesix.ai/blog/tts-api-pricing-comparison-2026), [LiveKit pricing](https://superdupr.com/blog/livekit-pricing), [LiveKit Expo docs](https://docs.livekit.io/transport/sdk-platforms/expo/), [OpenAI Realtime pricing](https://www.forasoft.com/blog/article/openai-realtime-api-pricing), [ElevenAgents pricing](https://www.getmacha.com/blog/elevenlabs-agents-pricing-explained), [Apple SpeechAnalyzer in RN](https://www.callstack.com/blog/on-device-speech-transcription-with-apple-speechanalyzer)
- Memory: [Mem0 State of Agent Memory 2026](https://mem0.ai/blog/state-of-ai-agent-memory-2026), [framework comparison](https://theaiengineer.substack.com/p/cognee-vs-zep-vs-mem0-vs-letta)
- Observability: [PostHog pricing](https://rybbit.com/blog/posthog-pricing), [Sentry pricing](https://getcostiq.com/pricing/sentry/)
- Streaming: [expo/fetch SSE](https://majidalee.dev/blog/stream-llm-responses-react-native-sse/)
