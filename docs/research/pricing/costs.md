# Slowglass unit-cost model (text, voice, infra, store fees)

Date: 2026-12-07. Every vendor price below was read from the vendor's public price page on 2026-12-07 (the sources are at the end). **(E)** marks an estimate. Everything else is a published price. No paid API calls were made. The model that produced every number here is `C:\tmp\slowglass-pricing\model.py`; it writes its outputs to `model-out.json`. Raw page captures are in `C:\tmp\slowglass-pricing\raw\`.

Margin convention: **gross margin = (net proceeds − variable cost) / net proceeds**. Net proceeds = list price × (1 − 15% store fee − 1% RevenueCat). US prices are shown before sales tax. In the EU and UK the list price includes VAT, so net proceeds there are about 17–20% lower.

---

## 1. Headline numbers

| Item | Cost |
|---|---|
| One text turn, all in (Haiku 5.5 reply with a cached persona, input and output L2, Sonnet escalation share, retries) | **$0.00094** (E) |
| Same turn with no prompt caching | $0.0011 for the reply alone (caching saves ~50%, less than you might expect, because Haiku's input is already cheap and output dominates) |
| Same turn if `chat.everyday` were served by Sonnet 5.5 | **$0.0108**, 11.5× more |
| Sunday Letter on Sonnet 5.5 / on Haiku 5.5 / Sonnet via the Batch API | $0.036 / $0.0018 / $0.018 |
| The Sitting (15 Sonnet turns, once per install) | $0.10 |
| Median Member, text only, per month | **$0.64** |
| Voice minute, LiveKit + Deepgram Flux + ElevenLabs Flash + Haiku (plan of record) | **$0.035** |
| Voice minute, on-device STT + Haiku via the existing relay + ElevenLabs Flash | **$0.018** |
| Voice minute, OpenAI gpt-realtime-2.1-mini (speech to speech) | $0.019 (E: audio token rates) |
| Voice minute, fully on-device (STT + TTS on device, Haiku via relay) | $0.001 |
| Infra (Workers Paid + Durable Objects) per user per month | ~$0.001 plus a $5/mo floor |
| Active free user per month (60 messages a week, short Haiku letter) | $0.27 |
| 7-day preview per install (Sitting, 15 turns a day, 1 Sonnet letter, no voice) | $0.25; **$0.59** with 10 voice minutes on stack A |

**What this means.** At current Claude prices, text is almost free: Haiku 5.5 costs $0.10/$0.50 per MTok. Text is not where the money goes. Voice is the only cost that can sink the margin, and TTS is about half of every cascaded voice stack. The founder's instinct is right: the price has to be designed around live voice minutes. Text needs only a soft fair-use cap, as an abuse ceiling.

The concept doc's older estimate of "$2.15–3.05 a month per Member" (02 §Monetization) was made on older model prices. It is now about 3–5× too high for text-only Members. It is about right for a median Member who also uses ~30–50 voice minutes on stack A.

---

## 2. Claude prices used (platform.claude.com pricing page, accessed 2026-12-07)

| Model | Input | 5m cache write | 1h cache write | Cache read | Output | Batch in/out |
|---|---|---|---|---|---|---|
| `claude-haiku-5-5` (prompt ≤ 100K tokens) | $0.10/MTok | $0.125 | $0.20 | $0.01 | $0.50 | $0.05 / $0.25 |
| `claude-haiku-5-5` (prompt > 100K tokens) | $0.50 | $0.625 | $1.00 | $0.05 | $2.50 | $0.25 / $1.25 |
| `claude-sonnet-5-5` | $2.00 | $2.50 | $4.00 | $0.10 (0.05×) | $10.00 | $1.00 / $5.00 |

Notes that change the model:
- The minimum cacheable prefix is **512 tokens** on Haiku 5.5 and Sonnet 5.5 (claude-api skill, prompt-caching reference). Shorter prefixes silently do not cache.
  - The **current stub persona** (`relay/src/persona/v0-2-0.ts`, ~1,090 characters, ≈330 tokens) is **below the minimum**, so today it would not cache. The production persona has to be ≥ 512 tokens. It will be.
  - The **L2 classifier prompt** (`relay/src/safety/l2.ts`, ~570 characters, ≈170 tokens plus the fence and schema) can never cache. At Haiku prices that costs $0.00006 per call, which is immaterial.
- Haiku 5.5 is priced by prompt length. A request over 100K tokens pays 5× on every token. The relay caps `userBlock` at 32,000 characters and messages at 400. Keep packed prompts well under 100K. A long replayed history is the realistic way to cross that line.
- The 4.7+ tokenizer counts about 30% more tokens than older models. The token figures below are in new-tokenizer tokens, at ~3.2 characters per token (E).
- `inference_geo: "us"` adds 1.1× to everything. The model assumes global routing.
- Adaptive thinking is on by default on Haiku 5.5 and Sonnet 5.5. `chat.everyday` sets effort `low`. Thinking tokens are billed as output. The model allows 80 thinking tokens per chat turn at low effort (E).

---

## 3. Per text turn

### 3.1 Token assumptions (E, from the relay code and the 06 §5.6 cache layout)

| Segment | Tokens | Cache behaviour |
|---|---|---|
| Persona prefix (system, frozen) | 3,000 | Breakpoint 1, 1 h TTL, shared by the fleet, so always a **read** |
| Per-user block (Field Notes snapshot, Temperament, House Rules) | 2,000 (cap 32,000 chars ≈ 10,000) | Breakpoint 2, 5 m TTL. Written at session start, then read |
| Replayed history | grows ~1,160 per turn (turn tails are replayed byte-identically) | Read; each new turn is written at 1.25× |
| New turn tail: user text 60 + working-set memory and ledger rows 600 + avoid list 300 + volatile 40 | 1,000 | Written (automatic 5 m breakpoint) |
| Output: visible reply 160 + low-effort thinking 80 | 240 | — |
| Session length | 7 turns | 25% of turns arrive more than 5 min after the last one, so breakpoint 2 and the history are rewritten |

### 3.2 Cost per turn

| Component | $ / turn |
|---|---|
| Haiku 5.5 reply, averaged over a 7-turn session | 0.000529 |
| L2 input classifier (≈320 input tokens, uncacheable; ≈52 output) | 0.000058 |
| Output L2 labels on the finished reply (06 §4 table) | 0.000069 |
| Escalation: 5% of sessions move to Sonnet (cold, model-scoped cache) and stay there | 0.000213 |
| × 1.08 for continuations, retries and refusal re-runs (E) | |
| **All-in text turn** | **0.00094** |

Escalation is about 23% of the turn cost, because a cold Sonnet turn costs about $0.016. Sticky escalate-only sessions are correct for safety, but they are the main text cost lever: an eval-gated, lower escalation rate pays.

### 3.3 Background and periodic jobs

| Job | Route / model | Cost | Frequency |
|---|---|---|---|
| Fact extraction | `extract.notes`, Haiku | $0.00054 | per session |
| Consolidation pass (10K in, 2K out) | Haiku | $0.0020 | weekly (E) |
| Proactive note draft (36 h horizon) | `proactive.draft`, Haiku | $0.00037 | daily |
| **Sunday Letter** (8K context, 1.2K letter + 0.8K thinking) | `letter.sunday`, Sonnet | **$0.036** | weekly |
| Sunday Letter on Haiku | Haiku | $0.0018 | weekly |
| Sunday Letter via the Batch API (option; results sit at Anthropic until fetched, needs a privacy review) | Sonnet batch | $0.018 | weekly |
| The Sitting (onboarding, 15 Sonnet turns) | `chat.sitting` | $0.10 | once per install |

At the median, the Sonnet Sunday Letter is **25% of the text bill** ($0.157 of $0.64 a month). It is still cheap. If the Letter ever goes to free users, use Haiku for theirs.

---

## 4. Per voice minute

### 4.1 Conversation-minute assumptions (E)

- 3 Hollis replies per minute. Hollis speaks 50% of the time at 140 wpm and the user speaks ~40%, so TTS is **≈420 characters per minute**.
- The LLM is Haiku 5.5. Each reply reads the cached persona + user block + one working-set prefetch and the growing visit history, writes ~160 tokens, and outputs 60 tokens + 40 thinking tokens. Averaged over a 10-minute visit.
  - LLM: $0.00046/min. Input and output L2 on every exchange: $0.00033/min. One extraction per visit: $0.00006/min.
  - So **the LLM is under 3% of a voice minute** on any cascaded stack. On Sonnet 5.5 it would be $0.0068/min.
- Streaming STT is billed on the full streamed duration (a conservative choice). LiveKit bills agent-session minutes on duration.

### 4.2 Stack comparison ($ per conversation minute)

| # | Stack | $/min | Breakdown | Fit for Slowglass |
|---|---|---|---|---|
| A | **LiveKit Cloud + Deepgram Flux STT + ElevenLabs Flash + Haiku 5.5** (plan of record) | **0.0347** | LiveKit agent 0.010 + WebRTC 0.0005 + Flux 0.0065 + TTS 0.0168 + LLM/safety 0.0009 | Best barge-in and end-of-turn handling. The audio goes to 3 processors, and each needs naming under Apple 5.1.2(i). An agent worker must be hosted (on LiveKit Cloud), so this is not stateless-relay. |
| B | LiveKit + Flux + Cartesia Sonic (Scale overage $38/M credits) + Haiku | 0.0338 | TTS 0.0160 | Same as A; Sonic latency is comparable. The $299/mo Scale plan is a fixed cost. |
| C | LiveKit + Flux + Deepgram Aura-2 + Haiku | 0.0305 | TTS 0.0126 | Cheapest cascaded stack with one STT+TTS vendor. Voice quality for a character is lower (E). |
| D | OpenAI gpt-realtime-2.1-mini, speech to speech | 0.0193 (E) | audio in $10/M, out $20/M, cached $0.30/M; 10/20 audio tokens per second assumed | Cheap, but Hollis's voice and persona would come from a non-Claude model. The **grounding and claim checks cannot run before audio is spoken** (SPEC-023). A second recipient to disclose. |
| E | OpenAI gpt-realtime-2.1, speech to speech | 0.0573 (E) | audio in $32/M, out $64/M | Same issues as D, at 3× the price. |
| F | OpenAI GPT-Live | 0.0503 | $0.05/min active, $0.02/min standby | Simple billing, same issues as D. |
| G | Gemini 3.8 Live, speech to speech | 0.0143 best case (E) | audio in $0.005/min, out $0.018/min | **UNVERIFIED context re-billing:** Live sessions may bill the accumulated context on every turn. Without context compression a 10-minute visit could cost several times this. Same grounding issue as D. |
| H | **On-device STT (iOS SpeechAnalyzer/SFSpeechRecognizer on-device, Android on-device SpeechRecognizer API 31+, or whisper.cpp) + existing `/v1/turn` relay on Haiku + ElevenLabs Flash streamed through the relay** | **0.0177** | TTS 0.0168 + LLM/safety 0.0009 | **Half the cost of A.** No LiveKit or agent host; the relay stays stateless. **Raw voice never leaves the phone**, only the transcript, which fits local-first. Reuses the text pipeline, so grounding, the claim checker and the L0/L2 checks all run **before** Hollis speaks. Trade-offs: higher latency and weaker barge-in; on-device STT quality varies by Android OEM (E). |
| I | On-device STT + relay Haiku + Cartesia Sonic | 0.0168 | | Same as H. |
| J | Fully on-device: on-device STT + on-device TTS (AVSpeechSynthesizer / Android TextToSpeech, or an open-weight model such as Kokoro-82M) + relay Haiku | 0.0009 | LLM/safety only | The "lean voice" fallback the plan already describes. System voices are not a premium character voice. Kokoro's speed on RefDevice-A is UNVERIFIED. |
| K | A with Sonnet 5.5 as the voice LLM | 0.0410 | LLM 0.0068 | Only if evals demand it. |

Not chosen, for reference:
- Deepgram Voice Agent API with your own LLM: $0.065/min.
- Cartesia Managed Agents: $0.03/min + LLM. Built for phone calls; in-app mobile transport is UNVERIFIED.
- ElevenLabs Agents: $0.08/min + LLM.

**Cost structure of stack A:** TTS 48%, LiveKit 30%, STT 19%, LLM 3%. The levers, in order:
1. Drop LiveKit and server-side STT by moving STT on-device (stack H): −49%.
2. Use a cheaper TTS voice for long visits, e.g. after 60 min (the plan's "lean TTS"): −35% to −95%.
3. Gate STT with on-device VAD: −10%.

---

## 5. Infra, push, storage, tooling

| Item | Price (published) | Per user per month |
|---|---|---|
| Workers Paid | $5/mo minimum; 10M requests and 30M CPU-ms included, then $0.30/M requests and $0.02/M CPU-ms | ~$0.0002 |
| Durable Objects (on Workers Paid) | 1M requests included, then $0.15/M; rows written: 50M included, then $1.00/M; 400K GB-s included | ~$0.0008 (one admit row written per turn) |
| Custom domain | ~$10/yr (06 §1) | fixed |
| Push | $0: notifications are local (06 §4); APNs and FCM are free if remote push is added later | $0 |
| Storage | $0 server-side: the relay stores no content, and backups go to the user's own storage | $0 |
| TTS proxying through the Worker (stack H) | Wall time spent waiting on the upstream is not billed CPU; egress is free on Workers | ~$0 |
| RevenueCat | Free up to $2,500 monthly tracked revenue, then 1% of MTR | 1% of price |
| Sentry / PostHog (opt-in telemetry) | free tiers | $0 until scale (E) |
| LiveKit Cloud (stack A only) | Ship $50/mo (5,000 agent minutes) or Scale $500/mo (50,000); then $0.01 per agent minute | fixed + per minute |
| Fixed store accounts | Apple $99/yr; Google $25 once | fixed |

Infra per user is **about a tenth of a cent a month**. It does not change any pricing decision.

---

## 6. Store fees (corrected)

| Store | Subscription fee | Source |
|---|---|---|
| Apple, **Small Business Program** (under $1M proceeds a year; new developers qualify) | **15% flat**, from the first billing cycle, whether or not the subscriber has a year of paid service | developer.apple.com/app-store/subscriptions, small-business-program |
| Apple, standard program (above $1M) | **30% in the subscriber's first year**, then 15% once they have a year of paid service | same |
| Google Play, US/UK/EEA (since 2026-06-30) | Auto-renewing subscriptions: **10% + 5% billing fee = 15%**, new and existing installs | support.google.com/googleplay/android-developer/answer/112622 |
| Google Play, other markets | 15% for auto-renewing subscriptions | same |

The task brief's phrase "15% small-business, 30% after year one" has it backwards. Under the Small Business Program Apple takes 15% from day one. Only the standard program starts at 30% and drops to 15% after a year. The model uses **15% on both stores**. Above $1M a year in Apple proceeds, the first-year Apple fee doubles: budget for a blended ~25% on Apple in that case.

---

## 7. Monthly cost per user, by persona

### 7.1 Persona assumptions (E)

| Persona | Text turns/day | Sessions/day | Voice min/month | Turns/month |
|---|---|---|---|---|
| Light | 5 | 1 | 0 | 152 |
| Median | 15 | 2 | 30 | 456 |
| Heavy | 50 | 5 | 150 | 1,520 (= the plan's ~1,500 soft cap) |
| p95 | 100 | 8 | 300 | 3,040 |
| p99 | 200 | 12 | 600 | 6,080 |

Every persona gets one Sonnet Sunday Letter a week, daily proactive drafts and a weekly consolidation pass.

### 7.2 Monthly variable cost (uncapped)

| Persona | Chat | Extraction | Letter | Other jobs + infra | **Text total** | Voice, stack A | Voice, stack H | **Total A** | **Total H** |
|---|---|---|---|---|---|---|---|---|---|
| Light | 0.143 | 0.016 | 0.157 | 0.020 | **0.34** | 0 | 0 | **0.34** | **0.34** |
| Median | 0.428 | 0.033 | 0.157 | 0.021 | **0.64** | 1.04 | 0.53 | **1.68** | **1.17** |
| Heavy | 1.427 | 0.081 | 0.157 | 0.023 | **1.69** | 5.20 | 2.65 | **6.89** | **4.34** |
| p95 | 2.854 | 0.130 | 0.157 | 0.026 | **3.17** | 10.40 | 5.30 | **13.56** | **8.46** |
| p99 | 5.708 | 0.195 | 0.157 | 0.031 | **6.09** | 20.79 | 10.59 | **26.88** | **16.68** |

### 7.3 Sensitivity (text only, $/month)

| Persona | Base | Token counts 2× higher | `chat.everyday` on Sonnet | Haiku Letter |
|---|---|---|---|---|
| Light | 0.34 | 0.48 | 1.84 | 0.19 |
| Median | 0.64 | 1.07 | **5.15** | 0.49 |
| Heavy | 1.69 | 3.12 | 16.71 | 1.54 |
| p95 | 3.17 | 6.02 | 33.21 | 3.02 |
| p99 | 6.09 | 11.80 | 66.18 | 5.94 |

**The biggest text risk is a model swap, not the token counts.** If evals ever push everyday chat to Sonnet, the median text cost goes up 8×, and the fair-use cap becomes load-bearing. Keep Haiku as the everyday model, gated by evals.

### 7.4 Free tier and preview

| Item | Cost | What it means |
|---|---|---|
| Active free user | **$0.27/mo**: 260 turns, extraction, short Haiku letter | 10 active free users per payer adds $2.70 to each payer's cost |
| 7-day preview per install, text only | **$0.25** | At 8% preview-to-paid conversion (E), about $3.10 per payer |
| 7-day preview with 10 voice minutes on stack A | $0.59 | About $7.40 per payer at 8% conversion |

Recommendation: keep voice in the preview to a short, fixed taste, for example one 10-minute Visit, rather than the full allowance.

---

## 8. Voice-minute allowance by price

### 8.1 Method

The allowance is a monthly cap (no rollover, nothing bought, nothing lost: humane rules). The model solves two conditions:
- **(1)** Gross margin is **≥ 70% at the median**, assuming the median user **uses the whole allowance** (conservative; real median use is ~30 min).
- **(2)** Gross margin is **> 0 at p95**, with p95 text use **plus the whole allowance**.

The allowance is the smaller of the two results. Condition (1) always binds. Net proceeds = price × 0.84.

### 8.2 Monthly prices

| Price/mo | Net | Allowance, stack A ($0.035/min) | Allowance, stack H ($0.018/min) | Allowance, realtime-mini ($0.019, E) | Allowance, gpt-realtime-2.1 ($0.057, E) |
|---|---|---|---|---|---|
| $5.99 | $5.03 | **25 min** | **49 min** | 45 | 15 |
| $7.99 | $6.71 | **40** | **78** | 71 | 24 |
| $9.99 | $8.39 | **54** | **106** | 97 | 33 |
| $11.99 | $10.07 | **69** | **135** | 124 | 42 |
| $14.99 | $12.59 | **91** | **178** | 163 | 55 |
| $19.99 | $16.79 | **127** | **249** | 228 | 77 |
| $24.99 | $20.99 | **163** | **321** | 293 | 99 |

Condition (2) alone would allow 2.8–3.2× these figures, e.g. 151 min at $9.99 on stack A. So **p95 stays positive at every price as long as text has a fair-use ceiling**.

### 8.3 Gross margin by persona, voice capped at the allowance above

| Price | Cap (A) | Light | Median | Heavy | p95 | p99 |
|---|---|---|---|---|---|---|
| $5.99 | 25 | 93% | 70% | 49% | 20% | **−38%** |
| $7.99 | 40 | 95% | 75% | 54% | 32% | **−11%** |
| $9.99 | 54 | 96% | 80% | 57% | 40% | 5% |
| $11.99 | 69 | 97% | 83% | 60% | 45% | 16% |
| $14.99 | 91 | 97% | 87% | 62% | 50% | 27% |
| $19.99 | 127 | 98% | 90% | 64% | 55% | 38% |
| $24.99 | 163 | 98% | 92% | 67% | 58% | 44% |

On stack H, the median gross margin is 77–94% at the same prices, with double the minutes.

**The p99 loss at $5.99–7.99 is caused by text (6,000 turns, $6.09), not voice.** The plan's soft cap of ~1,500 turns a month, enforced by the ink-well with a soft landing, holds text at about $1.70. With it, p99 is positive at every price.

### 8.4 Annual plans (effective monthly price)

| Annual | Per month | Net | Allowance A | Allowance H |
|---|---|---|---|---|
| $39.99 (Tolan teardown clone) | $3.33 | $2.80 | 6 | 11 |
| $59.99 | $5.00 | $4.20 | 18 | 35 |
| $69.99 | $5.83 | $4.90 | 24 | 47 |
| $79.99 (current placeholder) | $6.67 | $5.60 | **30** | **59** |
| $99.99 | $8.33 | $7.00 | 42 | 83 |
| $119.99 | $10.00 | $8.40 | 54 | 107 |

---

## 9. What the numbers say (for the pricing step)

1. **Text-only membership is a ~90%+ margin product at any price from $5.99 up.** A $5.99 text-and-memory tier is safe, with a 1,500-turn fair-use cap and a Haiku Letter for the cheapest tier.
2. **The current placeholder holds on stack A with a voice cap.** $9.99/mo with 30 voice minutes (the 02 doc's Member) gives an 80% median margin even if all 30 minutes are used. The annual $79.99 supports about 30 min/mo on stack A.
3. **"Member + Visits" at $19.99 with 150 minutes (02 doc):**
   - On stack A, 150 min is above the 127-minute line for a 70% median margin if fully used. At 150 min the median margin is about 65%.
   - On stack H it is comfortable: 249 min allowed.
   - Either cut it to ~120 min on stack A, or adopt stack H.
4. **Stack H (on-device STT, Haiku through the existing relay, cloud TTS) is the out-of-the-box move:**
   - It halves the cost per minute.
   - It removes LiveKit and an agent host.
   - Raw audio never leaves the phone, which is a privacy story no competitor has.
   - Guardrails run before Hollis speaks.

   It deserves a spike against stack A on latency and barge-in before v1.1 locks the vendors.
5. **Fix the member pool in `relay/config/limits.ts`.** The member pool refills $0.30 a day, which is $9.12 a month, more than net proceeds at $9.99 ($8.39). The pool is an abuse ceiling, but at that size one member can cost more than they pay. About $0.10 a day ($3/mo, about 100 text turns a day) covers p95 text. Voice should have its own minute meter rather than draw on the text pool.
6. Speech-to-speech models (OpenAI realtime-mini, Gemini Live) are price-competitive. But they move Hollis's voice off the model-agnostic text pipeline, so the grounding and claim checks can't gate what is spoken. They are a fallback, not the default.
7. **Watch these costs:**
   - **The preview's voice taste.** It is acquisition cost, $0.35 per install per 10 min.
   - **The free/paid user ratio.** Each active free user costs $0.27 a month.
   - **The Sonnet escalation rate.** It is about 23% of the cost of a text turn.

---

## 10. Sources (all accessed 2026-12-07)

- Anthropic API pricing: https://platform.claude.com/docs/en/about-claude/pricing.md, cross-checked against the claude-api skill (models table and prompt-caching reference: 512-token minimum, 1.25×/2× writes, Haiku 5.5 length-based pricing, tokenizer note).
- Deepgram pricing (Flux STT $0.0065/min, Nova-3 $0.0048/min, Aura-2 $0.030/1K characters, Flux TTS $0.045/1K, Voice Agent $0.050–0.075/min): https://deepgram.com/pricing
- ElevenLabs API pricing (Flash/Turbo and v3 Conversational $0.04/1K characters, v4 $0.08/1K, Agents $0.08/min, Realtime v1 $0.08/min + LLM): https://elevenlabs.io/pricing/api
- Cartesia pricing (Sonic 1 credit per character, ~750–800 credits per minute; Scale $299/mo for 8M credits, overage $38/1M; Managed Agents $0.03/min + LLM): https://cartesia.ai/pricing
- LiveKit Cloud pricing (agent session $0.01/min; WebRTC $0.0005/min on Ship; Ship $50/mo, Scale $500/mo): https://livekit.com/pricing
- OpenAI API pricing (gpt-realtime-2.1 audio $32/$64 per MTok, cached $0.40; gpt-realtime-2.1-mini $10/$20, cached $0.30; GPT-Live $0.05/min active): https://platform.openai.com/docs/pricing. Audio tokens per second (10 in, 20 out) are UNVERIFIED for 2.1.
- Gemini API pricing (Gemini 3.8 Live: audio in $3/MTok or $0.005/min, audio out $12/MTok or $0.018/min): https://ai.google.dev/gemini-api/docs/pricing
- Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/. Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/
- Apple App Store Small Business Program: https://developer.apple.com/app-store/small-business-program/. Auto-renewable subscriptions, 85% after one year and 85% throughout for Small Business Program members: https://developer.apple.com/app-store/subscriptions/
- Google Play service fees (US auto-renewing subscriptions 10% + 5% billing fee from 2026-06-30): https://support.google.com/googleplay/android-developer/answer/112622
- RevenueCat pricing (free under $2.5K MTR, then 1%): https://www.revenuecat.com/pricing/
- Tolan teardown (Lite $11.99, Plus $24.99; clone $5.99/mo, $39.99/yr, $89.99 lifetime; "forgetful and repetitive" review complaint): `C:\tmp\tolan-pdf\tolan.txt`
- Repo inputs:
  - `relay/config/models.ts`, `relay/config/limits.ts`
  - `packages/contracts/src/routes/routes.ts` (route `maxOut`, effort and chains)
  - `relay/src/persona/*`, `relay/src/safety/l2.ts`
  - `docs/research/06-local-first-architecture.md` §5.3, §5.6, §5.7
  - `docs/research/02-concept-slowglass.md` (Monetization)
  - `docs/specs/006-admission-leases-session-grace.md`
