# 06 (raw): On-device AI for Slowglass, late 2026

**Workstream:** research input for the model-agnostic AI layer (W3) and local-first memory (W2/W4).
**Date:** 2026-12-06.
**Question:** Which Slowglass AI tasks can run on the phone with no loss of quality, and which need a frontier model? What is the fallback when a phone can't run the on-device model?

**Legend:**
- **VERIFIED** means checked this session against a primary source (vendor docs, npm registry, vendor release notes). The URL is given.
- **SECONDARY** means it comes from a credible third-party write-up but was not checked against the vendor.
- **UNVERIFIED** means inference, estimate or recall. Check it before relying on it.

WebFetch was broken in this session (its model was unavailable), so pages were read with `curl` and turned into text. Context7 was not needed, because vendor `llms.txt` files and docs were available directly.

---

## 0. Bottom line

1. **Main chat, the Sunday Letter, Table Talk, the Sitting (onboarding synthesis), Visit Brief and errands stay on a cloud frontier model.** By default that is Claude, behind the `ModelProvider` port. No on-device model available in late 2026 matches it on persona fidelity, long context (4K tokens on device against 200K+ in the cloud), tool use, or safety behaviour on sensitive health and emotional text. Running Hollis on-device would also break the Same Friend Pledge: different phones would get different Hollises.
2. **Embeddings, retrieval, anti-repetition, tombstone matching, pattern detection and the lexical crisis pre-screen move on-device in v1.** There is no quality loss, and often a gain:
   - The plan's own server baseline was a small 384-dimension model (Supabase `gte-small`). A bundled MiniLM-class or EmbeddingGemma-class model on the phone is the same class of model or better.
   - Most importantly, the memory corpus never has to leave the phone to be searched.
3. **Memory extraction, Field Note drafting and session summaries stay on a small cloud model in v1** (Haiku-class, through the same port). They become **eval-gated on-device candidates for v1.1**. The reasons:
   - Apple's on-device model has guardrails that block or refuse self-harm and health content, and permissive mode does not apply to structured (`@Generable`) output.
   - Gemini Nano only works while the app is in the foreground, has a per-app quota, and covers few devices.
   - Both have roughly a 4K-token window.
   - **The privacy cost of keeping these tasks in the cloud is close to zero.** The transcript already went through the stateless relay for the chat turn, so extraction adds no new exposure.
4. **Crisis safety is layered, and an on-device LLM never decides on its own.**
   - L0: a deterministic lexical pre-screen on the device (instant, works offline, ships the crisis card).
   - L2: a cloud LLM classifier running in parallel with each cloud turn. It is required, and recall must be at least 0.98.
   - L1 (v1.1, optional): a fine-tuned on-device encoder classifier, added only if it passes the same recall gate.
5. **Low-stakes, non-health structured tasks may use system on-device models in v1**, with a cloud fallback. Examples are "Describe it" (text mapped to shell and glasshouse presets) and tag suggestions. Apple's guided generation returned schema-valid output 20 times out of 20 in an independent test.
6. **Don't ship downloaded LLMs (llama.rn or ExecuTorch, 1–3B) in v1.** The costs are a 1–2.6 GB download, about 0.9–1.7 GB of RAM, out-of-memory kills on 8 GB phones, and only 2 schema-valid outputs in 20 from a 1B model. Keep them as adapters behind the port for later work, such as the founder's own fine-tuned model or offline mode.
7. **Apple's Private Cloud Compute (PCC) model is new and costs nothing for us** (iOS 27, 32K context, reasoning, Small Business Program apps under 2M downloads). Apply for the entitlement now. Treat it as an eval-gated **iOS-only cost-saving adapter** for extraction and summarization, never as the main brain. The limits: it is iOS-only, so Android doesn't get the same; each user has an unpublished daily quota shared with other apps; and the entitlement is managed by Apple.

---

## 1. Platform facts

### 1.1 Apple Foundation Models framework (iOS 26 → iOS 27)

| Fact | Status | Source |
|---|---|---|
| Swift API to the about 3B on-device model behind Apple Intelligence. Supports guided generation (`@Generable`), streaming, tool calling and sessions. Works offline. | VERIFIED | https://developer.apple.com/foundation-models-framework/ , https://developer.apple.com/videos/play/wwdc2025/286/ |
| iOS 27 (WWDC26) rebuilt the on-device model (AFM 3 Core, the successor to the about 3B dense model). It adds **image input**, the **Vision framework as built-in tools** (OCR, barcode), **Dynamic Profiles** (swap model, tools and instructions inside one session), an **Evaluations framework**, the `fm` CLI and a Python SDK. | VERIFIED | Apple framework page (above); https://machinelearning.apple.com/research/introducing-third-generation-of-apple-foundation-models |
| A **`LanguageModel` protocol**: any provider can plug in. Anthropic ships `ClaudeForFoundationModels` (beta); Google ships `GeminiLanguageModel` through Firebase (preview); Core AI and MLX run local open-weights models. | VERIFIED (Apple page lists "Claude, Gemini, Core AI, MLX"); package names are SECONDARY | Apple page; https://ivanmagda.dev/posts/wwdc26-foundation-models-year-two/ |
| On-device context: **4,096 tokens per session** (docs). Read `SystemLanguageModel.contextSize` at runtime (iOS 26.4+). | SECONDARY (quotes Apple docs) | ivanmagda.dev (above); react-native-ai docs say "4096 tokens on iOS 26": https://react-native-ai.dev/llms-full.txt |
| **AFM 3 Core Advanced**: a 20B sparse model (1–4B active) streamed from flash. Only on the top Apple silicon (iPhone 17 Pro, iPhone Air and later). | SECONDARY | 9to5Mac https://9to5mac.com/2026/06/11/apples-new-foundation-models-explained-on-device-ai-cloud-ai-and-everything-in-between/ ; https://techpp.com/2026/06/09/ios-27-supported-devices-list/ |
| **Device coverage**: Apple Intelligence needs iPhone 15 Pro/Pro Max, any iPhone 16 (including 16e) or later, iPhone Air or iPhone 17. It must be switched on and the model downloaded. It is not available in every language or region. | VERIFIED | https://support.apple.com/en-us/121115 |
| **Share of installed base**: estimated at **under half of active iPhones** in mid-2026 (Counterpoint: 450M+ capable iPhones shipped against a 1B+ active base; Morgan Stanley: 850M+ active iPhones can't run it). Our US 38–60 audience probably skews toward newer devices. | UNVERIFIED estimate | https://marketsplash.com/apple-statistics/ ; https://www.domain-b.com/technology/artificial-intelligence/apple-ai-siri-adoption-hurdles-aging-iphone-base-2026 |
| **Guardrails**: input and output are checked for self-harm, violence and adult content, and the check throws `guardrailViolation`. `permissiveContentTransformations` skips them **only for plain String output; `@Generable` output still uses the default guardrails.** The model itself can still refuse. | VERIFIED (Apple docs; the expo-ai README repeats the String-only limit) | https://developer.apple.com/documentation/foundationmodels/improving-the-safety-of-generative-model-output ; https://raw.githubusercontent.com/expo/expo/main/packages/expo-ai/README.md |
| A forum report from iOS 27 beta 2: prompts containing health terms ("glucose", "diabetes", "luteal phase") were **refused** even in permissive mode. | SECONDARY (developer forum, beta), possibly fixed by GM: UNVERIFIED | https://developer.apple.com/forums/topics/machine-learning-and-ai/machine-learning-and-ai-foundation-models?page=3 |
| **Acceptable Use Requirements** forbid, among other things, uses that "enable dependency or spiraling user interactions detrimental to a user's mental health". They also forbid "inaccurate or dangerous outputs, or decisions without human supervision that have a material impact on individual rights, in high-risk domains, including … medical". These apply to *any* model accessed through the framework. | VERIFIED | https://developer.apple.com/apple-intelligence/acceptable-use-requirements-for-the-foundation-models-framework/ |
| A **content-tagging use case**: a version of the on-device model tuned for tagging, entity extraction and topic detection (`useCase: 'contentTagging'`). | VERIFIED (react-native-ai docs) | https://react-native-ai.dev/llms-full.txt |
| **LoRA adapters**: Python toolkit, entitlement `com.apple.developer.foundation-model-adapter`, about 160 MB per adapter, delivered through Background Assets. **Each adapter must be retrained for every base-model version.** | SECONDARY (several blogs plus an Apple forum thread on version mismatch) | https://blakecrosley.com/blog/foundation-models-custom-adapters ; https://dev.to/arshtechpro/apples-foundation-models-framework-run-ai-on-device-with-just-a-few-lines-of-swift-lbp |
| In an independent React Native test (Mac, macOS 26.6), Apple's guided generation returned **20/20 schema-valid** outputs, against **2/20** for ExecuTorch Llama 3.2 1B (6/10 with example plus repair). Warm TTFT was about 580 ms; the first call took 10–19 s; the model runs in a system process, so it adds no app RAM. `isAvailable()` returned true in the simulator while every call failed. | SECONDARY (single author, public repo; Mac, not iPhone) | https://dev.to/praveensingh/on-device-ai-in-react-native-late-2026-one-ai-sdk-call-two-engines-measured-5455 |

### 1.2 Apple Private Cloud Compute for third-party apps (iOS 27)

| Fact | Status | Source |
|---|---|---|
| `PrivateCloudComputeLanguageModel` uses the same session API. One-line switch. 32K context, reasoning levels `.light/.moderate/.deep`. | VERIFIED (Apple page); details SECONDARY | Apple page; https://ivanmagda.dev/posts/foundation-models-private-cloud-compute/ |
| **No cloud API cost** for developers enrolled in the App Store Small Business Program with **fewer than 2M first-time downloads**. Above that, Apple gives notice and a 6-month window to migrate. | VERIFIED (Apple page); the 6-month window is SECONDARY | Apple page footnote; ivanmagda.dev PCC post |
| **Per-user daily request limit**: Apple hasn't published the numbers, the allowance is shared with other apps, and iCloud+ raises it. The API exposes `quotaUsage` (`isApproachingLimit`, `isLimitReached`, `resetDate`, `limitIncreaseSuggestion`) and throws `quotaLimitReached`. | VERIFIED that a limit exists (Apple footnote); API names SECONDARY plus react-native-ai docs | Apple page; ivanmagda.dev; https://react-native-ai.dev/llms-full.txt |
| Needs iOS 27, the managed entitlement `com.apple.developer.private-cloud-compute` (applications open), network access, and an eligible device (`deviceNotEligible` exists). Doesn't run in the Simulator. On-device guardrails don't apply to PCC. | SECONDARY plus react-native-ai docs | same |
| Exact device eligibility for PCC from third-party apps (Apple Intelligence devices only?) | **UNVERIFIED** | — |

### 1.3 Android: Gemini Nano through ML Kit GenAI (AICore)

| Fact | Status | Source |
|---|---|---|
| **Direct model access** (`com.google.mlkit:genai-prompt`, **beta**, `1.0.0-beta5`, API 26+). Text and image in, text or **typed structured output**, client-managed multi-turn, tool declarations. `AgentRunner` adds automated tool loops. Optional thinking mode on some models. | VERIFIED | https://developers.google.com/ml-kit/genai/prompt/android , https://developers.google.com/ml-kit/genai/prompt/android/get-started |
| **Context**: input plus output must fit `getTokenLimit()`, "**typically 4,000 tokens**". Output over 4K should be avoided. | VERIFIED | get-started page |
| **Foreground only**: the GenAI APIs except Embeddings throw `BACKGROUND_USE_BLOCKED` if called from the background, including from a foreground service. | VERIFIED | https://developers.google.com/ml-kit/genai |
| **Per-app quota**: `BUSY` returns a `retryDelay` (exponential backoff, 5–10 tries). `PER_APP_BATTERY_USE_QUOTA_EXCEEDED` means a daily-type limit: don't retry in a loop; pause for `retryDelay` or 1 hour and fall back. | VERIFIED | same |
| **Device list** (Prompt API): Gemini Nano 4 on Pixel 10/11, Galaxy S25/S26, Z Fold/Flip 7/8, OnePlus 13/15, Find X8–X10, vivo X200/X300, Honor Magic 7/8 and others. Nano 3 on Pixel 9 and some OPPO and realme. Nano 2 on Xiaomi 15/17, POCO and others. **Flagships only.** It also "may vary by RAM, OS version and AICore update status". | VERIFIED (list as of page update 2026-12-01) | https://developers.google.com/ml-kit/genai |
| Different Nano versions give different output for the same prompt (`getBaseModelName()`). | VERIFIED | same |
| Task APIs (Summarization: 1–3 bullets only; Rewriting: preset styles; Proofreading; Image description) use LoRA adapters on the shared base model. | VERIFIED | prompt page |
| **Embeddings API** (`genai-embedding:1.0.0-alpha1`): EmbeddingGemma 2, 768-dim, **256-token limit**, can run in the background. **It currently requires the device's Google account to be in the AICore Developer Preview**, so it is **not shippable to consumers yet**. | VERIFIED | https://developers.google.com/ml-kit/genai/embedding/android |
| Gemini Nano share of the US Android installed base | **UNVERIFIED** (a "140M devices" figure circulates; assume a small minority of our Android users) | https://censuus.com/blog/for-developers/gemini-nano-android-prompt-api-supported-devices |

### 1.4 React Native / Expo bindings (npm registry checked 2026-12-06)

| Package | Version / date | What it gives | Status |
|---|---|---|---|
| `expo-ai` (official Expo) | 0.3.0, 2026-11-17 | Apple Foundation Models plus Gemini Nano (ML Kit Prompt beta4) plus browser Prompt API. Generate, stream, summarize, categorize, schemas (native constrained output on Apple; validated plus bounded repair on Android), tools, Apple OCR and barcode tools, guardrail mode. **No third-party or downloadable backends, and no PCC mentioned.** Android rejects with `ERR_APP_BACKGROUND`. Needs a dev build, Xcode 26.4+, Android minSdk 26 and Kotlin 2.2.21. | VERIFIED (README plus docs source). **Whether it is bundled and versioned in SDK 58: UNVERIFIED** (docs live under `unversioned`). https://raw.githubusercontent.com/expo/expo/main/docs/pages/versions/unversioned/sdk/ai.mdx |
| `@react-native-ai/apple` (Callstack) | 0.13.0, 2026-11-11 | Vercel AI SDK provider. On-device and **PCC** (`apple('private-cloud-compute')`, Expo config plugin for the entitlement), quota API, guardrails option, `contentTagging`, reasoning (iOS 27), `countTokens` (26.4+), **embeddings through `NLContextualEmbedding` (iOS 17+, about 19–34 ms per text on iPhone 16 Pro)**. Guardrail or refusal ends with `finishReason: 'content-filter'` rather than throwing. | VERIFIED https://react-native-ai.dev/llms-full.txt |
| `@react-native-ai/android` | 0.13.0 | Gemini Nano through ML Kit: availability, prepare, thinking, structured output, function calling, embeddings (alpha). | VERIFIED (same) |
| `@react-native-ai/core-ai` | 0.13.0 | Apple Core AI (iOS 27+) for **models you ship** (`.aimodel`). | VERIFIED (same) |
| `@react-native-ai/llama` + `llama.rn` | 0.13.0; llama.rn `latest` dist-tag = **0.13.0-rc.13** (2026-12-03); last stable 0.12.9 (2026-08-04) | GGUF models on iOS and Android. Metal; Android OpenCL (Adreno 700+) and experimental Hexagon NPU. JSON-schema constrained output. **Requires the New Architecture** (v0.10+). Expo plugin available. Default context 2048. | VERIFIED (npm plus README) |
| `react-native-executorch` (Software Mansion) | 0.11.1, 2026-11-19 | 83 pre-exported models. LLMs (Qwen3 0.6–4B, Llama 3.2 1B/3B, Gemma 4 E2B, LFM 2.5, MiniCPM5-2B…), **text embeddings** (all-MiniLM-L6-v2, multi-qa-MiniLM, paraphrase-multilingual-MiniLM, MPNet, LFM2.5-Embedding-350M, ColBERT 350M). Backends: XNNPACK, Core ML, MLX, Vulkan, QNN. Constrained sampling. **Sends download telemetry by default; call `setTelemetryEnabled(false)`.** | VERIFIED https://docs.swmansion.com/react-native-executorch/llms.txt ; telemetry SECONDARY (dev.to article) |
| `ai` (Vercel AI SDK) | 7.1.1 (2026-12-04) | The React Native AI providers implemented the v6 spec as of 0.12 ("pin ai@6"). **Whether 0.13 supports AI SDK 7: UNVERIFIED.** | SECONDARY |
| `@op-engineering/op-sqlite` | 19.0.7 | SQLCipher build target, FTS5, **sqlite-vec** plugin, reactive queries. | VERIFIED (npm README) |

### 1.5 Small on-device models: measured cost

| Model / engine | Size | Speed | Memory | Source / status |
|---|---|---|---|---|
| all-MiniLM-L6-v2 (ExecuTorch) | 91 MB XNNPACK fp32; **22.8 MB Core ML int8**; 46 MB Vulkan fp16 | 7 ms iPhone 17 Pro, 21 ms OnePlus 12 (forward pass, about 80 tokens); Core ML int8 about 1.3 ms on iPhone 16; Vulkan 3.8 ms for 254 tokens | 95–122 MB peak increase | VERIFIED docs v0.9 https://docs.swmansion.com/react-native-executorch/docs/0.9.x/benchmarks/inference-time ; PRs #1465 and #1363 SECONDARY |
| Apple `NLContextualEmbedding` | system | 19–34 ms per text (iPhone 16 Pro) | system | VERIFIED (react-native-ai docs) |
| EmbeddingGemma 308M | under 200 MB RAM quantized | under 15–22 ms on EdgeTPU (256 tokens); 2K context; MRL 768→128 dimensions; best open model under 500M on MTEB multilingual at release | — | VERIFIED https://ai.google.dev/gemma/docs/embeddinggemma |
| EmbeddingGemma 2 | 270M, multimodal, 8K tokens | — | — | SECONDARY (search summary of the same Google page) |
| Llama 3.2 1B (ExecuTorch, simulator) | 1.14 GB download (6 min) | 43 tok/s; load 4–5 s | about 900 MB app RAM | SECONDARY (dev.to) |
| Gemma 4 E2B (LiteRT-LM, Galaxy S26 Ultra) | 2.58 GB | 47 tok/s CPU / 52 tok/s GPU; mid-range CPU 2–10 tok/s | about 1.7 GB | SECONDARY (Google blog via search) https://developers.googleblog.com/blazing-fast-on-device-genai-with-litert-lm/ |
| Qwen3 4B (ExecuTorch, iPhone 17) | — | **killed for memory pressure** | — | VERIFIED (RNE benchmark notes) https://docs.swmansion.com/react-native-executorch/docs/benchmarks |
| Gemma 4 Omni E2B (Vulkan, Galaxy S24) | — | **killed by the low-memory killer while loading** | — | VERIFIED (same) |
| Qwen3Guard-0.6B / Llama Guard 3-1B (safety classifiers) | 0.6–1B | — | — | Self-harm recall is **inconsistent across datasets and modes**. Qwen3Guard recall is 46.75–91.7% depending on mode and dataset; Llama Guard favours precision (recall 0.33–0.58). SECONDARY https://arxiv.org/html/2605.28830v1 , https://arxiv.org/pdf/2510.14276 , https://arxiv.org/pdf/2412.07724 |

---

## 2. What "no quality loss" means here (the parity test)

A task may move on-device only if **all** of these hold. They are checked by the eval gate, not by judgement:

1. **Quality parity.** It scores within the eval threshold of the cloud baseline on the task's own suite in `evals/`. Examples: extraction F1, retrieval recall@10, crisis recall of at least 0.98, schema validity of at least 99%.
2. **Coverage parity.** Users without the capability get the cloud path *transparently*. One behaviour contract, two engines.
3. **UX parity.** No large downloads before value. No first-call stalls on the critical path (warm up off-path). No foreground-only failures on background jobs. Memory headroom on 6–8 GB phones.
4. **Safety parity.** Guardrail refusals must not silently drop data. For example, an extraction that refuses on "nausea after my shot" loses a memory, and that is a quality loss.
5. **Privacy gain is real.** Moving the task actually keeps data off the network that would otherwise leave it. If the same text already went to the cloud for the chat turn, the gain from moving a derived task is about zero. Then quality wins.

Rule 5 is the key to the founder's "local unless it makes the app worse" requirement. The **stored corpus** (Field Notes, episodes, ledger, embeddings, utterance ledger) is the privacy asset, so everything that *reads the corpus* goes on-device. The **current turn** must go to a frontier model anyway, so cheap derived tasks on that same turn can follow it to the cloud under the same zero-retention relay, without new exposure.

---

## 3. Task-by-task recommendation

The engine names below are `ModelProvider` adapters (see §4). "Cloud-small" means the configured cheap hosted route (default Claude Haiku-class). "Cloud-frontier" means the configured strong route (default Sonnet-class). Routes stay config-switchable.

| # | Task | v1 placement | On-device engine (when eligible) | Fallback | Why |
|---|---|---|---|---|---|
| 1 | **Main chat (Pane)** | Cloud-frontier (sticky, escalate-only routing as in the plan) | None | On a 5xx or 529: retry with jitter, then degrade to the cloud-small route. If fully offline: the outbox queues the letter and Hollis "reads it when he's back". **No on-device Hollis.** | Persona fidelity, 4K vs 200K+ context, safety on sensitive turns, and the Same Friend Pledge (one Hollis on every device). Apple's AUP "dependency/spiraling" clause makes AFM risky as a companion brain. |
| 2 | **Sunday Letter** | Cloud-frontier | None | If generation fails: retry later. The letter is "still being written", with no paywall moment until it arrives. | Long context over the whole week, voice quality, and the memory-approval list. It's the paywall moment, so quality is revenue. |
| 3 | **Table Talk** (role-play rehearsal) | Cloud-frontier | None | Cloud-small with a reduced scope | Multi-turn role-play plus emotional nuance: the hardest generation task. |
| 4 | **The Sitting** (onboarding synthesis), **Visit Brief**, **errands with tools** | Cloud-frontier | None | Cloud-small for Visit Brief question tidy-up | Tool use with `strict` schemas and T0–T3 policy. Quality-critical first impressions. |
| 5 | **Memory extraction → pencil Field Notes** (subject/predicate/object, validity, sensitivity) | **Cloud-small** with structured outputs, run by the client after 30 min idle on text that already went through the relay | v1.1 candidate: Apple on-device `contentTagging` or guided generation; Gemini Nano structured output (foreground only) | Cloud-small | Health terms trigger AFM guardrails or refusals, and permissive mode doesn't cover `@Generable` (VERIFIED), so notes would be *silently lost*. Nano is foreground-only with a quota. 4K context is enough for one session but not for "existing notes plus transcript" dedupe. Privacy gain is about zero (rule 5). **Gate for v1.1:** extraction F1 within 2 points of cloud-small, a refusal rate under 0.5% on the GLP-1 health suite, and no tombstone regressions. |
| 6 | **Episode / session summary** | Cloud-small (same job as #5, one call) | v1.1: AFM on-device (String output with permissive mode is allowed) | Cloud-small | The independent test found AFM summaries came back as Markdown bullets half the time, with omissions. Android's Summarization API only gives 1–3 bullets. Combining with #5 keeps it to one call. |
| 7 | **Prompt-injection filter on extracted notes** | On-device deterministic rules **plus** cloud check inside #5 | Rules engine (no model) | — | Must run before a note is written to the local store. Deterministic and O(n). |
| 8 | **Embeddings** (notes, episodes, utterances, queries) | **On-device, always** | One **bundled, cross-platform** model through `react-native-executorch` (see §5) | If the model fails to load: FTS5-only retrieval (a degraded but correct path) and a re-embed job later | The corpus stays local. This is parity with the plan's `gte-small` baseline. Cost is about 2–20 ms per item. **Don't use platform embedders** (`NLContextualEmbedding` or ML Kit EmbeddingGemma): their vectors don't match each other, so an iPhone→Android backup restore would break search. The ML Kit one is also developer-preview only. |
| 9 | **Retrieval / working set** (hybrid FTS5 + vector + recency + importance → RRF) | **On-device** | SQLite (SQLCipher) + FTS5 + brute-force int8 cosine | — | The plan already said "precompute the working set after turn N". It now runs on the phone during idle time. Complexity is in §6. |
| 10 | **Anti-repetition** (avoid list; reject near-duplicates, cosine > 0.9) | On-device for the avoid list. Cloud-side regeneration if a reply duplicates. | Embeddings from #8 | — | The last 200 utterances × 384 dims is trivial (§6). |
| 11 | **Tombstone match** ("forget" can't be re-extracted) | **On-device** | SHA-256 exact plus embedding cosine threshold | — | Tombstones are local data. Every candidate note from #5 is checked before it is written. |
| 12 | **Crisis pre-screen L0** (lexical, includes ED terms) | **On-device, always, before send** | Aho–Corasick over a versioned, normalized phrase list plus a few regexes | — | Instant, works offline and during an Anthropic outage. Shows the 988 / 741741 / 911 card. Never paywalled. |
| 13 | **Crisis classifier L2** (LLM) | **Cloud, in parallel with every cloud turn** (in the relay), recall ≥ 0.98, pass^3 | — | If the relay is unreachable, L0 decides alone and the card shows | AFM guardrails block self-harm text, and small guard models have inconsistent recall (§1.5). The text is already in the cloud for the turn, so there is no extra privacy cost. |
| 14 | **Crisis classifier L1** (on-device ML) | **v1.1 research, optional, eval-gated** | A fine-tuned small encoder (MiniLM or ModernBERT-class) exported to `.pte` through ExecuTorch, about 25–90 MB | — | Adds offline protection beyond L0. **Never the sole decision-maker.** Ship only if recall ≥ 0.98 on our suite. |
| 15 | **Sensitivity routing** (Haiku→Sonnet escalate-only) | Cloud classifier in the relay, plus on-device lexical hints that can *force* escalation | L0 hit → escalate | — | Escalate-only means a false positive just costs a little more money. On-device hints cut latency for the obvious cases. |
| 16 | **Goodbye-respect, sycophancy and persona checks** on Hollis's output | Cloud (relay) and evals | — | — | They act on cloud-generated output, so on-device adds nothing. |
| 17 | **"Describe it" → preset parameters** (shell palette, accessories, glasshouse) | **On-device where eligible** (AFM guided generation; Nano structured output) | `expo-ai` or `@react-native-ai/*` | Cloud-small structured output | Non-health, low-stakes and short. Guided generation was 20/20 schema-valid. **Gate:** at least 99% schema-valid and at least 90% match with cloud on the 200-prompt preset suite. Output is clamped to the preset enum, so a wrong value is safe. |
| 18 | **Topic tags for notes** (for topic wipe and search facets) | Comes out of #5 in v1 | v1.1: AFM `contentTagging` | Cloud-small | Comes free with extraction. |
| 19 | **"Hollis noticed" pattern detection** (≥3 cycles, evidence shown) | **On-device SQL** (no LLM) | SQLite window functions | — | Deterministic, explainable and private. Only the *phrasing* of a card may go to cloud-small, and only aggregated numbers are sent. |
| 20 | **Notes on the Doormat** (proactive copy) | Cloud-small or cloud-frontier, generated **while the app is in the foreground**, then scheduled as **local notifications** | — | Static templated lines | No server push holding content. AICore and background limits rule out on-device background generation on Android. Whether iOS background `BGTask` can use AFM is UNVERIFIED. |
| 21 | **Shot-log OCR, pharmacy labels** (Supply Crate, v1.1) | **On-device** | Apple Vision OCR (also an AFM built-in tool) / ML Kit Text Recognition | Manual entry | Mature, free, offline. Don't send label photos to the cloud. |
| 22 | **Voice STT** (v1.1 Visits) | On-device first (Apple SpeechAnalyzer / Android) | as in the plan | Cloud STT | Already in the plan (01-raw-tech-stack). |
| 23 | **Founder's own fine-tuned model** | Adapter: an OpenAI-compatible self-hosted endpoint (cloud), or GGUF through llama.rn / `.pte` through ExecuTorch (device), or Core AI `.aimodel` (iOS 27) | Behind the same port | Default route | Apple LoRA adapters must be retrained for every OS model version and need an entitlement, so maintenance is high. **Avoid for v1.** |

### 3.1 Coverage reality → why every on-device path needs a cloud twin

- **iOS:** only Apple Intelligence-capable phones with the feature switched on. That is an estimated <50% of active iPhones globally (UNVERIFIED), probably more in our US audience.
- **Android:** the Prompt API runs on flagships only, so assume a small minority (UNVERIFIED).
- **Consequence:** each on-device *generative* task (#5, #6, #17, #18) needs a cloud twin anyway. On-device generation therefore saves money and adds privacy only for a subset of users, while doubling the eval surface. That is why v1 limits it to #17. **Embeddings, retrieval and lexical safety (#8–#12, #19) use bundled models or plain code, so they run on 100% of devices.**

---

## 4. Mapping on-device engines into the model-agnostic port

This should be designed in the W3 spec; here it is only what the on-device research implies.

```ts
// packages/core/src/ports/model-provider.ts  (proposal: owned by O, frozen interface)
type RunLocation = 'device' | 'vendor-private-cloud' | 'cloud';
interface ModelCapabilities {
  readonly location: RunLocation;
  readonly contextTokens: number;              // read at runtime (contextSize / getTokenLimit), never hard-coded
  readonly structuredOutput: 'constrained' | 'validated' | 'none'; // AFM = constrained; Nano/expo-ai = validated
  readonly toolCalling: boolean;
  readonly vision: boolean | 'unknown';         // Android reports unknown (expo-ai docs)
  readonly streaming: boolean;
  readonly reasoning: boolean;
  readonly foregroundOnly: boolean;             // true for Gemini Nano (non-embedding)
  readonly quota: 'none' | 'per-app-battery' | 'per-user-daily' | 'metered';
  readonly contentGuardrails: 'vendor-strict' | 'vendor-permissive-text' | 'none';
}
type ModelError =
  | { kind: 'Unavailable'; reason: 'device-not-eligible' | 'model-not-ready' | 'os-too-old' | 'missing-entitlement' }
  | { kind: 'ContentFiltered'; source: 'guardrail' | 'refusal' }      // AFM GUARDRAIL_VIOLATION / REFUSAL
  | { kind: 'RateLimited'; retryAfterMs: number }                     // AICore BUSY (retryDelay), upstream 429/529
  | { kind: 'QuotaExhausted'; resetsAt?: string }                     // PER_APP_BATTERY_USE_QUOTA_EXCEEDED, PCC quotaLimitReached
  | { kind: 'NotForeground' }                                          // BACKGROUND_USE_BLOCKED / ERR_APP_BACKGROUND
  | { kind: 'ContextOverflow'; limit: number }
  | { kind: 'SchemaInvalid'; attempts: number }
  | { kind: 'Network' } | { kind: 'Internal'; code: string };
```

**Rules learned from the sources:**

1. **Availability flags lie.**
   - `apple.isAvailable()` returned true in the simulator while every call failed.
   - expo-ai says "a successful availability check does not guarantee a later generation will succeed".
   - So the router does a **one-token probe**, caches the result per app session, and invalidates it on OS-version change.
2. **`ContentFiltered` on a memory task is not a soft failure.**
   - Route it to the cloud twin, so no memory is lost.
   - Never just drop the note.
   - Log only `{task, provider, kind}`, never the text.
3. **Quota errors need typed back-off.**
   - `RateLimited` uses the provided `retryAfterMs`, otherwise exponential backoff with full jitter, capped at 5 tries.
   - `QuotaExhausted` disables the provider for that task until `resetsAt`, or for 1 hour, then falls back. It never retries in a loop. This is Google's explicit guidance.
4. **Warm-up off the critical path.**
   - AFM's first call took 10–19 s in the test.
   - Nano has `warmup()`.
   - Prewarm only for tasks that are about to run, for example when the Customize screen opens before "Describe it".
5. **Don't make the Vercel AI SDK the port.**
   - The React Native AI providers lagged AI SDK majors (they needed v6 while v7 was current).
   - Wrap them in a thin adapter behind *our* port, so an SDK major bump touches one file.
6. **Choosing a binding.**
   - `@react-native-ai/apple` has the richest Apple surface: PCC, quota, `contentTagging`, embeddings and guardrails.
   - `expo-ai` is first-party, but it covers system models only and has no PCC.
   - Decide at W3 spike time. Because both sit behind the port, the choice can be reversed.
7. **Prompt formatting differs by provider.**
   - AFM: short instructions, `@Generable` schema, a 4K budget.
   - Nano: system instruction support varies by device model, and expo-ai inlines it otherwise.
   - So prompt templates are per-provider strategies keyed by `(task, providerFamily)`.
8. **Disclose where a request ran.**
   - The UI and the privacy receipt show "on this phone", "Apple Private Cloud" or "cloud (Anthropic)".
   - The dev.to author recommends this, and it fits our Memory Receipts.

---

## 5. Embedding model choice (on-device, cross-platform)

**Requirement:** the vectors must be identical on iOS and Android, so an encrypted backup restores onto either platform. Every embedded row stores `embedding_model` (id + version + dims), as the plan already requires.

| Option | Size | Quality | Verdict |
|---|---|---|---|
| `ALL_MINILM_L6_V2` (ExecuTorch registry; Core ML int8 on iOS, Vulkan or XNNPACK on Android) | about 23–46 MB | Same class as `gte-small` (the plan's server baseline), English, 384-dim, 254-token max | **v1 default.** Small enough to bundle or fetch on first run. Proven benchmarks. |
| `MULTI_QA_MINILM_L6_COS_V1` | same | Tuned for asymmetric query→passage matching, which fits "user turn → notes" | **Run against the default in the eval.** Pick whichever wins recall@10. |
| EmbeddingGemma 308M (GGUF through llama.rn, or a custom `.pte`) | under 200 MB RAM quantized | Best open model under 500M on MTEB at release, 2K context, MRL down to 256 or 128 dims | **v1.1 upgrade candidate** if it gains at least 3 points of recall@10 on our memory suite. |
| LFM2.5-Embedding-350M (ExecuTorch) | larger | Asymmetric retrieval | Alternative candidate |
| Platform embedders (Apple `NLContextualEmbedding`, ML Kit EmbeddingGemma 2) | system | Fine, but don't match across platforms, and ML Kit's is developer-preview only | **Reject for stored vectors.** |

**Model migration:** a background, resumable re-embed job (WorkManager on Android, `BGProcessingTask` on iOS).
- Cost is O(N) model calls. 5,000 items at about 15 ms is about 75 s of compute, chunked.
- Until it finishes, search falls back to FTS5 for rows whose `embedding_model` differs.

---

## 6. Hot paths: data structures and complexity

The working assumption is a heavy user after 2 years: **N ≤ 20,000** embedded rows (notes, episodes and utterances), with **d = 384**.

| Hot path | Structure / algorithm | Time | Space | Notes |
|---|---|---|---|---|
| **Lexical crisis pre-screen (L0)** on every keystroke-pause or send | Unicode-normalized text (NFKC, casefold, collapse repeats) → **Aho–Corasick automaton** over P phrases plus a small fixed regex set | **O(n + m)** per message (n = chars, m = matches), independent of P. Build O(ΣL) once at startup. | O(ΣL) trie | Deterministic and versioned (`crisis_lexicon@vN`). Recall-tested in CI. |
| **Vector search** | Contiguous **Int8Array** (row-major, L2-normalized, int8-quantized) plus a parallel `Uint32Array` of ids. Brute-force dot product with a **size-k min-heap**. | **O(N·d + N log k)**. 20k×384 ≈ 7.7M int8 multiply-adds, a few ms in native code (sqlite-vec or a C++/JSI loop). | N·d bytes = **7.7 MB** int8 (30.7 MB fp32) | **No ANN index.** At N ≤ 20k, exact search is faster to build, exact, and needs no tuning (consistent with plan amendment #7, "no HNSW per user"). Revisit only if N > 200k. |
| **Keyword search** | SQLite **FTS5** inverted index, BM25 | O(Σ postings for query terms) | about 0.3–1× text size | Comes with op-sqlite (FTS5 plugin, VERIFIED). |
| **Hybrid fusion** | **Reciprocal Rank Fusion** over the two top-K lists (K = 50), then multiplied by recency decay and importance | O(K log K) | O(K) | Hash map id→score. |
| **Context packing** into the prompt budget B tokens | Greedy by score/tokens (a fractional-knapsack approximation), pinned ("Pressed") notes first | O(K log K) | O(K) | Token counts cached per row (`tokens_est`), so packing never tokenizes. |
| **Anti-repetition** | Ring buffer of the last 200 assistant utterance vectors (Int8Array 200×384) plus a 3-gram shingle set | O(200·d) ≈ 77k ops per check | 77 KB | Cosine > 0.9 → add to the avoid list / regenerate. |
| **Tombstone check** per candidate note | `Set<sha256>` for exact matches, plus brute-force cosine over T tombstone vectors | O(1) + O(T·d) | O(T·d) | T is small (hundreds). |
| **Embedding new rows** | Batched queue, embedded when idle | O(tokens) per item; about 2–20 ms | model 23–122 MB RAM while loaded | Load lazily and unload after 60 s idle to protect memory on 6 GB phones. |
| **Working-set precompute** | Runs after each turn, off the JS thread | the sum of the rows above, a few ms | O(K) | Turn N+1 just reads it, as in the plan. |

---

## 7. Risks and open questions

1. **AFM guardrails on GLP-1 vocabulary** ("nausea", "injection", "weight", "food noise", "binge"): no measured refusal rate exists for our domain. **Action:** a W3 day-1 spike runs our extraction and "Describe it" suites through AFM default and permissive modes on a real iPhone (EAS dev build). It records the refusal and guardrail rates. (UNVERIFIED until run.)
2. **Apple AUP and companion use:** the "dependency/spiraling" and "high-risk medical" clauses apply to *any* model used *through the framework*, including Claude via `ClaudeForFoundationModels`. **Recommendation:** call Claude through our relay, not through the Apple framework, and use the framework only for the narrow tasks #17 and #18. Compliance review: UNVERIFIED legal reading, so have W6 confirm.
3. **The PCC daily quota is unpublished and shared across apps.** Never put a user-critical task on PCC without a cloud twin. Its quota UI must not look like our own fair-use meter.
4. **Consent and the privacy policy must name every processor by location.** That means Anthropic (cloud) and Apple PCC if it is used. Whether PCC use triggers Apple guideline 5.1.2(i) disclosure is UNVERIFIED.
5. **Whether `expo-ai` ships in SDK 58 or SDK 59** is UNVERIFIED. Check the SDK 58 changelog before choosing it.
6. **The ExecuTorch build on RN 0.87/0.88** needed a patch in the dev.to test (0.10.4). Whether 0.11.x builds cleanly on RN 0.88 is UNVERIFIED, so add it to the M0 native-dependency spike.
7. **Telemetry:** ExecuTorch download telemetry must be off (`setTelemetryEnabled(false)`), enforced by the privacy canary test.
8. **Model-asset delivery** (23–46 MB embedder): bundling inflates the binary, while fetching on first run needs a CDN. Free option: GitHub Releases, Hugging Face, or a Cloudflare R2 free tier, with a pinned SHA-256 check. R2 free-tier limits are UNVERIFIED here; the infra research covers them.

---

## 8. Concrete actions

1. **M0 / W3 spike (day 1–2):**
   - Install `react-native-executorch` (embeddings only, telemetry off) and op-sqlite (SQLCipher + FTS5 + sqlite-vec).
   - Install `@react-native-ai/apple` *or* `expo-ai` behind the `ModelProvider` port.
   - Run a probe call on the iPhone (EAS) and on a Pixel or Galaxy if one is available.
   - Record the AFM refusal rate on the GLP-1 suites.
2. **Spec first:**
   - `docs/specs/model-provider.md`: capabilities, error taxonomy, router policy, probe and caching.
   - `docs/specs/local-retrieval.md`: schema, complexity budget, migration.
   - `docs/specs/crisis-layers.md`: L0/L1/L2 and the outage behaviour.
3. **Evals to add:**
   - `retrieval.recall@10` (local embedder vs `gte-small` baseline).
   - `extraction.f1` per provider.
   - `ondevice.refusal_rate` on the health vocabulary.
   - `describe_it.schema_valid`.
   - `crisis.recall` (L0 alone, and L0+L2) with pass^3.
4. **Apply now (free):** the PCC entitlement and App Store Small Business Program enrollment. The founder does this; it requires an Apple account action.
5. **v1.1 backlog:** on-device extraction and summary (iOS, eval-gated), on-device L1 crisis encoder, EmbeddingGemma upgrade, OCR for the Supply Crate.

---

## Sources

- Apple Foundation Models framework: https://developer.apple.com/foundation-models-framework/
- Apple WWDC25 "Meet the Foundation Models framework": https://developer.apple.com/videos/play/wwdc2025/286/
- Apple WWDC26 "What's new in the Foundation Models framework": https://developer.apple.com/videos/play/wwdc2026/241/
- Apple ML Research, AFM 3: https://machinelearning.apple.com/research/introducing-third-generation-of-apple-foundation-models
- Apple safety and guardrails doc: https://developer.apple.com/documentation/foundationmodels/improving-the-safety-of-generative-model-output
- Apple Acceptable Use Requirements: https://developer.apple.com/apple-intelligence/acceptable-use-requirements-for-the-foundation-models-framework/
- Apple Intelligence device support: https://support.apple.com/en-us/121115
- Apple developer forums (Foundation Models): https://developer.apple.com/forums/topics/machine-learning-and-ai/machine-learning-and-ai-foundation-models?page=3
- Ivan Magda, WWDC26 Foundation Models overview: https://ivanmagda.dev/posts/wwdc26-foundation-models-year-two/
- Ivan Magda, PCC deep dive: https://ivanmagda.dev/posts/foundation-models-private-cloud-compute/
- 9to5Mac, AFM 3 explained: https://9to5mac.com/2026/06/11/apples-new-foundation-models-explained-on-device-ai-cloud-ai-and-everything-in-between/
- TechPP, iOS 27 devices: https://techpp.com/2026/06/09/ios-27-supported-devices-list/
- ML Kit GenAI overview (device lists, quota, background): https://developers.google.com/ml-kit/genai
- ML Kit Prompt API: https://developers.google.com/ml-kit/genai/prompt/android and https://developers.google.com/ml-kit/genai/prompt/android/get-started
- ML Kit Embeddings API: https://developers.google.com/ml-kit/genai/embedding/android
- expo-ai README: https://raw.githubusercontent.com/expo/expo/main/packages/expo-ai/README.md
- expo-ai docs source: https://raw.githubusercontent.com/expo/expo/main/docs/pages/versions/unversioned/sdk/ai.mdx
- React Native AI (Callstack) docs: https://www.react-native-ai.dev/ and https://react-native-ai.dev/llms-full.txt
- React Native ExecuTorch registry: https://docs.swmansion.com/react-native-executorch/llms.txt
- React Native ExecuTorch benchmarks: https://docs.swmansion.com/react-native-executorch/docs/benchmarks and https://docs.swmansion.com/react-native-executorch/docs/0.9.x/benchmarks/inference-time
- ExecuTorch v0.11.0 release: https://github.com/software-mansion/react-native-executorch/releases/tag/v0.11.0
- ExecuTorch PRs #1465 and #1363: https://github.com/software-mansion/react-native-executorch/pull/1465 , https://github.com/software-mansion/react-native-executorch/pull/1363
- dev.to measured comparison (AFM vs ExecuTorch): https://dev.to/praveensingh/on-device-ai-in-react-native-late-2026-one-ai-sdk-call-two-engines-measured-5455
- EmbeddingGemma: https://ai.google.dev/gemma/docs/embeddinggemma
- LiteRT-LM / Gemma 4 performance: https://developers.googleblog.com/blazing-fast-on-device-genai-with-litert-lm/
- Guard model benchmarks: https://arxiv.org/html/2605.28830v1 , https://arxiv.org/pdf/2510.14276 , https://arxiv.org/pdf/2412.07724 , https://arxiv.org/html/2604.18519v1
- Apple Intelligence installed-base estimates: https://marketsplash.com/apple-statistics/ , https://www.domain-b.com/technology/artificial-intelligence/apple-ai-siri-adoption-hurdles-aging-iphone-base-2026
- Gemini Nano device coverage (secondary): https://censuus.com/blog/for-developers/gemini-nano-android-prompt-api-supported-devices
- npm registry: `expo-ai`, `@react-native-ai/*`, `llama.rn`, `react-native-executorch`, `ai`, `@op-engineering/op-sqlite`, `sqlite-vec` (https://registry.npmjs.org/), checked 2026-12-06
