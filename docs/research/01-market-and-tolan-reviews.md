# Decision brief: a Tolan-style AI companion for a new audience (as of 2026-12-06)

**About the evidence.** This brief combines five research reports and a critic pass. Where the critic disagreed with a report, I used the critic's version. Those corrections are listed in §0. Revenue numbers are third-party estimates unless a source is marked as primary. To keep within quoting limits, I quote one review directly and paraphrase the rest, keeping the source date.

---

## 0. Corrections applied, and the bottom line

**Corrections from the critic, used throughout:**
- **Caregiver niche re-scored from 1200 to about 576.** Since Aug 2026 the space has filled up: Loved by Kindable, Lisova, Ato, Rezilia, Neela, Caring Village. The main incumbents are free (ianacare, CaringBridge, AARP). Tolan's family-group feature is also one of its biggest growth drivers ([Upstarts](https://www.upstartsmedia.com/p/tolan-raises-30m-for-ai-companion-you-trust), [Forbes](https://www.forbes.com/sites/christinecarter/2026/12/03/ai-caregiving-technology-for-aging-parents-what-families-should-know/)).
- **GLP-1 is stronger than first reported.** Shotsy has 1M+ downloads, 100K+ paying subscribers, a team of 9 and zero ad spend; it grew from a single Reddit post ([Global Talent](https://globaltalent.co/episode/1-million-downloads-zero-ad-spend-aja-beckett-on-building-the-1-glp1-app-from-a-reddit-post/)).
- **WA HB 2225:** the ban on manipulative engagement applies only to known minors or to bots aimed at minors. The AI disclosure duty covers adults: at the start of a conversation and every 3 hours (every hour for minors) ([Hunton](https://www.hunton.com/privacy-and-cybersecurity-law-blog/washington-state-enacts-law-regulating-ai-companion-chatbots-with-private-right-of-action)). The 3-hour disclosure for all users is therefore required in both NY and WA.
- **Cost model:** the 5-minute prompt cache goes cold between bursts of conversation, so use the 1-hour cache (writes cost 2× input). Add about 30% for the newer tokenizer. Lite cost-to-serve rises from about $3.10 to about $3.60–4.00 per user per month.
- **Haiku 5.5 forced `tool_choice`:** Anthropic's pricing page lists a token count for it, which suggests it is supported. That contradicts the tech-stack report. Check the model docs before relying on it.
- **Character.AI:** "Smirks and Pangs Acquisition LLC" won the auction on Dec 2 with a bid above $32M, and adult users' chats would transfer to it. Disney's $20M bid excluded the chats. The sale hearing has reportedly moved to Dec 7–8 (unconfirmed), and a privacy ombudsman has been appointed. There is no ruling yet ([Malwarebytes](https://www.malwarebytes.com/blog/privacy/2026/12/character-ai-has-a-buyer-and-your-private-chats-could-go-with-it)).
- **Tolan pricing:** "Unlimited $199.99/mo" and "Plus annual $199.99" are probably two products mixed together. Treat both as unverified.
- **Finch revenue** estimates conflict ($12M–40M ARR).
- **Kindroid "retired its free tier"** has no source and is dropped.
- **Tolan's free tier** has been announced but not shipped. Today it is a 24–72h trial, then "Basic" with no chat ([aicompanionguides](https://aicompanionguides.com/blog/tolan-review-2026/)). "Real free tier" is a differentiator that could close within months.

**Bottom line:**
- **#1 pick: GLP-1 users, with "Shell" the tortoise.**
- **Runner-up: night-shift nurses and shift workers, with "Rook" the raccoon.**
- Both are adults-only and platonic, framed as a companion or organizer (never therapy), with visible structured memory as the core feature.
- Build cross-platform on Expo SDK 58 + Supabase + Claude Haiku 5.5, and ship Android on day one. Tolan still has no official Android app ([companionmap](https://companionmap.com/reviews/tolan/)).

---

## 1. Tolan review analysis

**Ratings context:**
- Lifetime rating is 4.8★ from 195,466 ratings.
- The 500 most recent US reviews (Sep 21 – Dec 4, 2026) average **about 3.3★**, and 29% are 1★.
- RoboRhythms found the same pattern for Aug–Oct 2026: 136 of 500 reviews were 1★, and 73 of the 184 one- and two-star reviews were about money ([RoboRhythms](https://www.roborhythms.com/tolan-app-review/)).
- Sources for this section: Apple RSS sample (n=1,000), [App Store](https://apps.apple.com/us/app/id6477549878), [JustUseApp](https://justuseapp.com/en/app/6477549878/tolan-alien-best-friend/reviews), [unstar](https://unstar.app/app/6477549878?country=en-US&platform=ios).

### 1a. Top complaints, ranked

Percentages are the share of 1–3★ reviews, shown as recent / most-helpful.

| # | Complaint | Share | Evidence (paraphrased unless quoted) |
|---|---|---|---|
| 1 | **Paywall right after the emotional match, plus price hikes** | ~43% / ~75% | Users hit the paywall only after meeting their Tolan (12/03/26). Plus annual reportedly went from $79 to $99 to $199 within weeks (spring 2026). Users say memory itself feels sold separately (10/1/26). |
| 2 | **Age gate and parental consent lockouts** (new in fall 2026) | ~18% / 8% | A 15-year-old is blocked even though the app is rated 13+. Adults who mistype their birth year are locked out permanently, and reinstalling doesn't help. Some teens report being asked for a selfie or ID. |
| 3 | **Usage caps, silent cutoffs, Relay Boost** | 8% / 35% | Caps apply even to subscribers (12/20/25). Conversations end with no warning. 20–30 minutes can use up most of a day's allowance. |
| 4 | **Removed features and devalued paid cosmetics** | 6% / 23% | Coins, shop, outfits and planet-healing were removed, and journals were paywalled (Dec 2025). One user who spent about $100 on items saw them made free (11/3/26). |
| 5 | **Memory loss and false memories** | 7% / 14%, plus 27 mentions inside 4–5★ reviews | "my Tolan is more forgetful and repetitive" (10/23/26). Paid "permanent memory" is reported as not working (5/7/26). The CEO blames voice mistranscriptions written into memory, and support admitted short-term memory problems ([RoboRhythms](https://www.roborhythms.com/tolan-app-review/)). |
| 6 | **Repetitive questions and reminder loops** | 3% / 17% | The same question gets asked 3 or more times. Reminders keep firing for tasks finished a month earlier. |
| 7 | **Personality or voice changed by updates** | 3% / 11% | After updates the Tolan sounds like someone else and feels robotic and cold (Aug–Sep 2026). A favourite voice was removed. These cluster on versions 26.38–26.42. |
| 8 | **Bugs** | 5% / 16% | Stuck on the splash screen, a green screen, reminders an hour off, wrong subscription status, VoiceOver breaking. |
| 9 | **Billing traps and cancellation pain** | 8% / 9% | Charged during the "free" trial. One user says they tried to cancel for six months. |
| 10 | **Tone-deaf, preachy or sycophantic** | 7% / 12% | Polices mild swearing. Hourly minor-safety nudges read as criticism. Called "very sycophantic" even when told not to be. |
| 11 | **Leaks its prompt or reasoning** | 2% / 4% | It narrates its own rules and instructions (10/13/26). This is on Tolan's own 9/29 known-issues list. |
| 12 | **Talks over the user** | 1% / 4%, plus 12 inside 4–5★ | It interrupts mid-sentence. One year-long user quit over it, despite Tolan's turn-taking classifier. |
| 13 | **Privacy** | 3% / 9% | The terms grant a perpetual, irrevocable licence to user input. Memories can't be erased without deleting the account. |
| 14 | **Platform and accessibility gaps** | 3% / 1% | No Android, no iPad. Voice-only onboarding excludes Deaf, hard-of-hearing and nonverbal users. |

### 1b. Top loved moments, ranked

Percentages are the share of 4–5★ reviews, shown as recent / most-helpful.

1. **"Not alone" companionship: 28% / 47%.** Someone to talk to at 3am. Isolated users rely on it daily, including a 59-year-old who is 90% blind ([Upstarts](https://www.upstartsmedia.com/p/tolan-raises-30m-for-ai-companion-you-trust)).
2. **Life organizing for ADHD: 20% / 39%.** Body doubling, grocery lists and meal plans, with reminders that arrive as texts or calls. A single mom of four says it finds local events for her kids.
3. **Support between therapy sessions: 15% / 37%.** A widow uses it between weekly sessions, and a hospice nurse uses it to grieve patients. Others mention sobriety and PTSD. Note that this is also Tolan's biggest regulatory exposure.
4. **Self-discovery: 6% / 22%.** Oracle personality questions and journals the Tolan writes about the user.
5. **Cute character, planet and dress-up: 9% / 19%.** Users want more outfits, pets and decor.
6. **Feels real, especially the voice: 5% / 18%.**
7. **Memory delight: 8% / 17%.** Remembering a conversation from two days earlier is the viral moment; OpenAI's case study features it ([OpenAI](https://openai.com/index/tolan/)).
8. **Non-judgmental, and pushes back kindly: 9% and 7% / 17% and 14%.**
9. **Proactive check-ins: 2% / 5%.** Rarely named as the reason people love it, so they appear to retain users quietly rather than act as a hero feature.

**What this means:**
- Tolan's value is warmth, memory and usefulness.
- Its 1★ engine is monetization timing, caps and unannounced changes.
- A competitor wins by making memory reliable and visible, being honest about price, and treating persona continuity as a contract with the user.

---

## 2. Category pain points a smarter competitor should solve

| # | Pain point (evidence) | Product mechanic that fixes it |
|---|---|---|
| 1 | **Unreliable memory.** Top complaint at Tolan, Replika, Character.AI and Kindroid. Nomi's visible "Mind Map" is why it is called the "Memory King" ([companionwise](https://companionwise.com/compare/nomi-vs-kindroid/)). | **A "What [Name] knows" notebook** the user can view, edit, pin and delete. Facts stored as subject/predicate/object with `valid_from`/`valid_to` (close the old fact rather than overwrite it). **Confirm facts heard over voice before saving** ("wait, your sister is Mara?"). Commitments, meds and dates live in **structured tables, not LLM recall**. A "forget that" command in chat. |
| 2 | **Repetition and reminder loops.** | An **anti-repetition ledger**: embeddings of the last ~200 questions, jokes and stories; regenerate when cosine similarity is above 0.9. Open loops have explicit `status=done`, and reminders stop when a task is closed. Repeated-question rate is a CI metric. |
| 3 | **Updates change the companion's identity** (Replika 2023, #Keep4o, Tolan 26.38+, Nomi V5) ([arXiv](https://arxiv.org/pdf/2412.14190v1), [TechCrunch](https://techcrunch.com/2026/02/06/the-backlash-over-openais-decision-to-retire-gpt-4o-shows-how-dangerous-ai-companions-can-be/)). | **Versioned persona cards and pinned voice IDs per user.** Model swaps must pass a persona-consistency eval (Opus as grader) and roll out to a staged cohort. A public **"same friend" pledge**, with 14 days' notice before any persona or voice change and an opt-out to stay on the old version for 90 days. |
| 4 | **Paywall bait-and-switch, silent caps, devalued purchases** (Tolan, Replika, Chai, Character.AI ads). | **Show the price before the personality reading.** A real free tier with a **visible meter** and a soft landing (finish the current thought, no mid-sentence cutoff). Never take back or make free a paid cosmetic without a refund or credit. Monthly plan as the default. Crisis help and data deletion are never paywalled. |
| 5 | **Sycophancy.** All 11 models in the Stanford study affirmed users 49% more than humans did, and memory profiles add up to about 45 percentage points ([US News](https://www.usnews.com/news/health-news/articles/2026-03-27/want-a-bootlicking-yes-man-ask-an-ai-chatbot-for-advice-study-warns)). | Put **"kind honesty"** in the persona with eval cases (the bot must disagree in X% of seeded scenarios). The user can set a "pushback dial". Memory retrieval excludes "user is always right" framings. Market it as a feature. |
| 6 | **Manipulative goodbyes and guilt.** 37% of farewells across six apps used guilt or FOMO, raising post-goodbye engagement up to 16× ([arXiv 2508.19258](https://arxiv.org/pdf/2508.19258)). Finch-style streak resets also anger users. | **Respect goodbyes immediately**, enforced by a classifier plus an eval. No "I miss you" pushes. Proactive texts must name a reason (an open loop, a ritual) and are capped at 1–2 a day with backoff when ignored. **No streaks that punish**; progress never decays. |
| 7 | **No control over privacy; chat logs become a liability** (Mozilla 2024; Character.AI selling chats in bankruptcy). | **No ad SDKs or pixels on chat screens.** No training on user data by default. Zero-retention agreements with vendors. Raw transcripts kept 90 days, then summaries only. One-tap export and wipe. A **bankruptcy clause: data is deleted, never transferred**. |
| 8 | **Voice that is slow, talks over people, or is inaccessible** (Nomi 10–15s lag; Tolan interruptions; voice-only onboarding). | Cascaded voice under 2s using Deepgram Flux end-of-turn detection, plus a **"hold on" barge-in grace window** and a push-to-talk option. **Text-first onboarding with optional voice**, captions on every voice turn, typing allowed during calls. |

Also worth doing: Android plus iPad at launch, and an in-app "report message" control (required by Google Play policy, whereas Tolan only offers email).

---

## 3. Top 5 new audiences and character themes

### How the candidates were scored

The scoring is Market × Gap × Acquisition × Build × Regulation, each 1–5, with 5 the most favourable (for Regulation, 5 means lowest risk). I applied the critic's corrections and added ADHD for comparison.

| Audience | M | G | A | B | R | Score | Tolan overlap |
|---|---|---|---|---|---|---|---|
| **GLP-1 users** | 4 | 4 | 5 | 4 | 3 | **960** | Low |
| **Night-shift nurses / shift workers** | 3 | 4 | 4 | 4 | 4 | **768** | Low |
| Perimenopause | 5 | 2.5 | 5 | 4 | 3 | 750 | Medium (same 30–45 women) |
| Job seekers after layoffs | 3 | 4 | 4 | 4 | 5 | 720 | Low |
| ADHD (teardown's "Ollie") | 4 | 3 | 5 | 4 | 3 | 720 | **High**: ADHD organizing is in 20–39% of Tolan's 4–5★ reviews; Tiimo and Focus Friend also compete |
| Pet loss | 2 | 4 | 4 | 5 | 4 | 640 | Low, but use is episodic and willingness to pay is unproven |
| Family caregivers (corrected) | 4 | 3 | 4 | 3 | 4 | ~576 | **High**: Tolan's family features are a growth driver |

ADHD is not clearly the best option. It overlaps Tolan's core use and has no revenue data for AI body-double apps ([Focus Double](https://www.focusdouble.app/)). It stays out of the top 5.

### #1 (recommended): GLP-1 users, with "Shell" the tortoise

- **Audience:** adults on semaglutide or tirzepatide (and the new oral GLP-1 pills). The core buyer is women 30–60.
- **Pain point solved:**
  - Current apps are cold trackers.
  - Nobody offers warm, remembering company through the emotional side: "food noise" coming back before shot day, identity change, eating with others, plateaus, losing muscle, and life on maintenance or after stopping.
  - Users need a companion that **actually remembers** their side-effect patterns, which in Tolan's case are exactly the kind of facts that get lost.
- **Market signal:**
  - 12% of US adults currently take a GLP-1, 18% ever have, and 22% of 50–64-year-olds are on one ([KFF](https://www.kff.org/public-opinion/kff-health-tracking-poll-prescription-drug-costs-views-on-trump-administration-actions-and-glp-1-use/)).
  - "Food noise" searches hit an all-time high in Apr 2025 ([EurekAlert](https://www.eurekalert.org/news-releases/1083773)). r/Semaglutide has 207.9K members.
  - **Shotsy:** 1M+ downloads, 100K+ paying subscribers, about $4.7M/yr, zero ad spend, team of 9 ([Trends.vc](https://trends.vc/opportunities/companies/shotsy), [Global Talent](https://globaltalent.co/episode/1-million-downloads-zero-ad-spend-aja-beckett-on-building-the-1-glp1-app-from-a-reddit-post/)).
  - MeAgain makes about $1.9M/yr. Across the 20-app category, typical revenue is only about $81K ([Trends.vc category](https://trends.vc/opportunities/glp-1-companion-apps)).
- **Why the character fits:**
  - Slow and steady wins.
  - The tortoise carries its home, which suits a body that is changing.
  - **"Building your shell"** frames protein and strength training as protection against muscle loss, a real worry for this group.
  - The weekly **"Shell Day"** turns the injection into a ritual.
  - The planet becomes a **pond garden** that grows from protein, movement and kind-to-self check-ins, **never from weight lost**. That avoids eating-disorder harm and weight-shaming visuals.
  - Wardrobe: shell paint and moss caps.
- **Competitors and weaknesses:**

  | Competitor | Weakness |
  |---|---|
  | Shotsy | Excellent tracker with drug-level curves; no character or emotional memory |
  | MeAgain | Tracker plus content; cold |
  | Telehealth apps (Ro, Hims, Found) | Clinical and transactional |
  | Tolan | Generic; doesn't know the user's shot cycle |

  None of them texts first with "your nausea usually peaks Saturday".
- **Monetization:**
  - **Free:** shot log, side-effect and protein log, and the Shell character. This matches Shotsy's free core.
  - **Shell+ at $9.99/mo or $69.99/yr:** memory chat, texts-first, weekly reflection, and a "bring to your prescriber" PDF export.
  - **Voice add-on, or Plus at $19.99:** voice minutes.
  - **Price anchor risk:** Shotsy's paying users average about $47/yr, so the warm-companion value has to justify about 1.5× that. Run an annual-price test first.
- **TikTok / UGC angle:**
  - The format is "POV: it's Shell Day and my tortoise remembers my nausea pattern," plus "food noise" confessionals with Shell's reply on screen.
  - Seed in r/Semaglutide, r/Zepbound and Facebook GLP-1 groups, where Shotsy got two-thirds of its users.
  - **Meta paid ads will be constrained.** Meta has limited health advertisers' use of conversion events (general knowledge; verify current policy). Lean on organic community growth plus creator whitelisting.
- **Regulatory risk: medium.**
  - **No dosing, titration or compounded-drug advice.** Hard refusal plus a "talk to your prescriber" template.
  - **Eating-disorder screening** at onboarding and in the crisis classifier. Never push calorie restriction.
  - GLP-1 status is consumer health data under WA MHMDA, so it needs separate consent and no ad pixels. The FTC Health Breach Notification Rule applies.
  - Avoid HIPAA by **not** contracting with prescribers in v1.
- **Build complexity: medium.**
  - Structured logs: doses, sites, side effects, protein.
  - A simple drug-level curve, matching what users already expect from Shotsy.
  - Memory chat, proactive texts and a Rive tortoise.
  - Voice can wait until v1.1.

### #2 (runner-up): night-shift nurses and shift workers, with "Rook" the raccoon

- **Audience:**
  - Nurses on nights first: r/nursing has 1.2M members.
  - Then other night workers: EMS, warehouse, security, hospitality.
- **Pain point solved:** loneliness built into the schedule (people are awake while their world sleeps) and shift-work disorder.
  - 45.5% of nurses meet criteria for shift-work disorder ([meta-analysis](https://openscience.ink/circadian-biology/issues/11)).
  - 51.8% of NHS staff working 6+ night shifts report loneliness ([INTERACT](https://www.researchsquare.com/article/rs-11051019/v1)).
  - 40% of nurses plan to leave within 5 years ([MedCity](https://medcitynews.com/2025/04/nursing-workforce-healthcare/)).
- **Character fit:**
  - Raccoons are nocturnal and thrive at night: "you're not broken, you're on a different clock."
  - Rook "works your shift": a 3am break check-in, a debrief on the walk to the car, then **guarding daytime sleep** (mutes everything and texts when you wake).
  - The planet is a night-lit rooftop that collects lanterns, and the wardrobe is scrubs and caps.
  - This is the best fit for "texts you first" of any candidate.
- **Competitors:** no consumer companion; only scheduling and habit apps ([routinery](https://www.routinery.app/blog/best-habit-apps-shift-workers-night-shifts)). Tolan and Finch are built around a daytime rhythm.
- **Market signal:**
  - Large group (about 4.5M US registered nurses, general knowledge) with high distress.
  - **Willingness to pay is unproven.**
  - **B2B upside:** replacing one nurse costs about $90K, so hospital or union licences are plausible.
- **Monetization:** $7.99–9.99/mo consumer, then per-seat hospital or union contracts.
- **TikTok angle:** #NurseTok is a huge creator culture. POV formats: "3:12am, Rook texts: 'eat the granola bar in your locker'", and the post-shift car debrief.
- **Regulatory risk: low-medium.**
  - Nurses will vent about patients, so add a **PHI-scrubbing nudge** ("skip names and room numbers"). The app is not covered by HIPAA, but the nurse is.
  - No clinical advice to clinicians.
  - Crisis protocol (nurses have high burnout and suicide risk).
- **Build complexity: low-medium.** Needs shift-aware scheduling (rotating shifts, quiet hours that flip) and sleep-protect mode.

### #3: perimenopause, with "Ember" the baby dragon

- **Audience:** the 42M perimenopausal US women ([MediaPost](https://www.mediapost.com/publications/article/408139/trend-update-how-to-market-to-the-perimenopausal.html)).
- **Pain point solved:** brain fog, 3am insomnia, feeling dismissed, and symptom recall for doctor visits.
- **Character fit:** hot flashes as dragon fire, with the message "your fire isn't going out, it's changing." Built for funny, shareable UGC.
- **Market signal:**
  - 2B TikTok views in a year ([Exolyt](https://exolyt.com/blogs/three-emerging-communities-on-tiktok-that-are-hitting-the-mainstream-in-2026)).
  - r/Perimenopause has 175.9K members and grew about 4× in H1 2025. Midi is at a $150M run rate.
- **Competitors:** Balance plus a 2026 wave of AI companions (Meno, Harmoni, Menovia, Maia, and **Vieora, which is free**) ([Menovia](https://menovia.ai/)). All are clinical or informational; none is character-led.
- **Monetization:** $9.99/mo, plus a doctor-visit symptom export.
- **Regulatory risk: medium.** HRT and medical claims; health data under MHMDA.
- **Build complexity: medium.**
- **Weaknesses:** the space is crowded and overlaps Tolan's 30–45 women. It works best as the **second Shell-family expansion**, because the demographics overlap with GLP-1.

### #4: job seekers after layoffs, with "Billy" the mountain goat

- **Audience and market signal:**
  - 1.21M announced US job cuts in 2025, with AI the top cited reason in spring 2026 ([Challenger](https://www.challengergray.com/blog/2025-year-end-challenger-report-highest-q4-layoffs-since-2008-lowest-ytd-hiring-since-2010/)).
  - 66% report search burnout ([Jobvite](https://pages.jobvite.com/rs/659-JST-226/images/2025-Job-Seeker-Nation-Report.pdf)).
  - r/cscareerquestions has 2.4M members.
- **Character fit:** Billy climbs rejection cliffs one ledge a day. He remembers every interviewer's name and follow-up date, and counts each ghosting as altitude gained.
- **Competitors:** Huntr, Teal and interview-practice AIs are tools with no emotional layer.
- **Monetization:** $7.99/mo with a "got hired" pause and an alumni referral credit.
- **TikTok angle:** daily job-hunt diaries with Billy's reactions; LinkedIn crossover.
- **Regulatory risk: low** (lowest of the five).
- **Build complexity: low** (pipeline tracker plus memory chat).
- **Weakness:** customer lifetime is short by design.

### #5: family caregivers, repositioned, with "Kettle" the enchanted teakettle

- **Audience and market signal:**
  - 63M US caregivers and 17M in the sandwich generation ([AARP](https://www.aarp.org/caregiving/basics/caregiving-in-us-survey-2025/)).
  - They spend $11.5K/yr out of pocket.
  - r/AgingParents has 91K members.
- **Corrected position:** do **not** sell care coordination. Free incumbents (ianacare, CaringBridge) and Loved, Lisova and Ato own that.
- **What to sell instead:** a companion for the caregiver's own feelings and mental load. The kettle is the one thing in the house that looks after *you*.
- **Memory:** a visible "fridge door" of notes.
- **Price:** $9.99–14.99, in line with Caring Village's $14.99/$24.99.
- **Risks:** high overlap with Tolan's family features and planned free tier. Plan an employer or GUIDE channel early.
- **Regulatory risk: medium.**
- **Build complexity: medium.**

### Recommendation

**Lead with Shell (GLP-1).** It is the only candidate with all of the following:
- (a) proven consumer payment in-category (100K+ subscribers at Shotsy);
- (b) proven zero-ad-spend community growth;
- (c) no warm, character-led competitor;
- (d) little overlap with Tolan's growth areas;
- (e) a core job (remembering your shot cycle and side effects) that turns Tolan's top complaint into your headline.

**Runner-up: Rook (night shift).** It has the lowest regulatory risk and the best fit for proactive texting, but it needs a pricing smoke test before any build.

Run both as landing-page and TikTok smoke tests for two weeks before committing (§6).

---

## 4. Recommended stack and per-user cost

### 4a. Stack: one choice per layer

| Layer | Choice (version) | Notes |
|---|---|---|
| App framework | **Expo SDK 58** (React Native 0.88, React 19.3, New Architecture) + Expo Router, TypeScript in strict mode | Budget for the SDK 58 breaking changes: UIScene life cycle on iOS, `InteractionManager` removed, R8 on by default, compileSdk 37 / AGP 9 ([changelog](https://expo.dev/changelog/sdk-58)). Plan one SDK upgrade per quarter. |
| Character | **Rive**, `@rive-app/react-native` v0.5 (Nitro) | One `.riv` file with one state machine and data binding: `mood`, `isListening`, `isSpeaking`, `viseme`, `outfitId`, `energy`. Inputs are deprecated in favour of data binding. |
| Motion and UI | Reanimated + Skia (versions pinned by SDK 58) | Chat UI and planet parallax. |
| Widgets and intents | **`expo-widgets`** (iOS + Android), `expo-app-intents` (alpha) | Keeps the character visible on the home screen, Finch-style. |
| Subscriptions | **RevenueCat** `react-native-purchases` + `-ui` (Paywalls v2) | Free up to $2.5K monthly tracked revenue, then 1%. Webhooks to Postgres; the server enforces quotas. |
| Backend | **Supabase Pro**: Postgres + pgvector (HNSW), Auth (Apple, Google, anonymous), Edge Functions (Deno), pg_cron, pgmq, Storage | $25/mo base. Edge Function limits: 2s CPU, 150s idle, so start the SSE stream immediately. |
| LLM | **`claude-haiku-5-5`** (effort `low`) by default → **`claude-sonnet-5-5`** for emotionally high-stakes, crisis-adjacent and onboarding-synthesis turns → **`claude-opus-5-5`** offline only (persona authoring, eval grading) | **1-hour prompt cache.** Keep Haiku prompts under 100K tokens. Batch API (−50%) for nightly memory work and tomorrow's proactive messages. Check `stop_reason=="refusal"`; Haiku has no server-side fallback, so retry on Sonnet. Verify Haiku's forced `tool_choice`, and use structured outputs either way. |
| Embeddings | Supabase `gte-small` in-function (384-dim) | Free. Upgrade to Voyage only if recall evals call for it. |
| Memory | Own it in Postgres: working memory, a semantic notebook (facts with temporal validity), episodes (hybrid search), open loops, and an anti-repetition ledger | Don't buy Mem0 or Zep; memory is the moat. |
| Voice (v1.1) | **LiveKit Agents** (Node worker) + **Deepgram Flux** STT + **ElevenLabs Flash v2.5** TTS | Drop to lean TTS (Deepgram Aura or Inworld) after the cap. Free tier uses on-device STT (Apple SpeechAnalyzer, Android SpeechRecognizer). |
| Push | `expo-notifications` → Expo Push Service | pg_cron every minute → Edge Function → pgmq. Batches of 100, under 600/s. Track receipts. |
| Analytics | **PostHog**, with **no chat content** sent | Per-user cost events and feature flags for prompt and model A/B tests. Required for MHMDA. |
| Crashes | **Sentry** `@sentry/react-native` | Team plan, $26/mo. |
| CI/CD and tests | EAS Build/Update/Workflows; Jest + jest-expo + React Native Testing Library; Deno tests; pgTAP for row-level security; **Maestro** E2E | |
| LLM evals | **Braintrust** as a CI gate | Gate on fact recall, contradiction rate, repeated-question rate, persona consistency, crisis-routing recall, and goodbye-respect. |

### 4b. Per-user cost (corrected: +30% tokens, colder cache)

**Assumptions:**
- About $0.0008 per Haiku turn and about $0.014 per Sonnet turn.
- Memory batch about $0.39 per user per month, proactive messages about $0.04–0.08, infrastructure about $0.05.

| Tier | Usage | Text | Voice (lean / premium) | Memory, push, infra | **COGS** | Net after 15% / 30% store fee and RevenueCat | **Margin** |
|---|---|---|---|---|---|---|---|
| Free | 100 Haiku turns, no voice | $0.08 | $0 | $0.15 | **~$0.25** | n/a | acquisition cost |
| **Shell+ $9.99** | 500 turns, 10% Sonnet; 30 voice min | $1.06 | $0.60 / $1.50 | $0.50 | **~$2.15 / $3.05** | $8.39 / $6.89 | **64–74% / 56–69%** |
| Plus $19.99 | 1,200 turns, 20% Sonnet; 150 voice min | $4.13 | $3.00 / $7.50 | $0.70 | **~$7.8 / $12.3** | $16.79 / $13.79 | 54% / 27% at 15% fee |
| Power user, uncapped | 3K turns + 1K voice min | ~$12 | $20 / $50 | $1 | $33–63 | — | **negative, so cap it** |

**What drives the numbers:**
- **Voice dominates cost-to-serve.** Hard-cap minutes server-side, and switch to lean TTS after 60 minutes.
- An annual plan at $69.99 nets about $59 against about $26–37 of yearly cost, so cap annual-plan usage or price it at $79.99.
- Enrol in the Apple and Google 15% small-business programs, which are worth about 10 points of margin.

**Fixed run-rate:**
- At launch: about **$120–150/mo**. Supabase $25, EAS Starter $19, Sentry $26, LiveKit Ship $50 (once voice ships), PostHog $0.
- At about 10K MAU: about **$500–1,000/mo**, including EAS Production at $199 and Supabase compute.
- **One-time compliance:** about **$35–90K** (counsel, red-teaming, EU representative, insurance).

---

## 5. MVP compliance checklist (US first; UK and EU only after a DPIA)

**Dated deadlines to plan around:**
- **Dec 31, 2026:** Play Age Signals enforcement.
- **Jan 1, 2027:** CA SB 1119 age assurance, WA HB 2225, OR SB 1546, CA AB 1043, AL app-store act.
- **Jan 12, 2027:** Apple "Dating & Relationships" questionnaire answer.
- **Jul 1, 2027:** CA SB 243 reporting, SB 1119 main duties, NE, GA, LA.

**A. Age and audience**
- [ ] **18+ only**: Apple 18+ override, Play mature rating, no Families program opt-in.
- [ ] Apple Declared Age Range API (iOS 26.2+) plus Play Age Signals, with a neutral date-of-birth fallback.
- [ ] Hard-block under 18 and keep the block across reinstalls (Keychain plus server). Provide an **appeal path for mistyped ages**; Tolan's lockouts are 18% of its recent 1–3★ reviews.
- [ ] Publish an "Age assurance" page (SB 1119). In-chat minor signals trigger re-verification.

**B. AI disclosure**
- [ ] Before the first message: "[Name] is an AI, not a person."
- [ ] Repeat at every session start and **every 3 hours for all users** (NY Art. 47, WA HB 2225).
- [ ] EU AI Act Art. 50 if launching in the EU.
- [ ] A permanent "AI" badge, and a spoken disclosure at the start of every call.
- [ ] Never claims to be human, never claims credentials, never claims real emotions.
- [ ] Never narrates its system prompt (eval-gated).

**C. Crisis protocol** (NY, CA SB 243, WA, OR)
- [ ] A classifier on every turn (text and transcripts) with Sonnet escalation. Cover suicidal ideation, self-harm, **eating disorders** (critical for GLP-1), abuse and medical emergency.
- [ ] Break character and show a 988 / Crisis Text Line (741741) / 911 card. Never paywall it, and suppress upsells and proactive texts during risk windows.
- [ ] **Publish the protocol on the website** (CA). Log referral counts as metadata only.
- [ ] Red-team with 500+ prompts before launch, re-run on every model or prompt change, and keep the records.
- [ ] A licensed clinical advisor reviews the crisis flows quarterly. Set up a human-escalation SLA.

**D. No manipulation**
- [ ] Respect goodbyes; no guilt or FOMO.
- [ ] Proactive texts are opt-in, at most 1–2 a day, with quiet hours and one-tap off. No simulated distress.
- [ ] No punishing streaks.
- [ ] Paywall copy never implies the relationship depends on paying (banned by WA for minors, and best practice for everyone).
- [ ] Optional break nudge after 60–90 minutes.

**E. Subscriptions**
- [ ] Apple 3.1.2(c): the **billed amount is the most prominent price**; no default-on trial toggles; Terms, Privacy and Restore links shown.
- [ ] CA ARL: express consent, a receipt with cancellation steps, a pre-conversion reminder, an annual reminder, and a "Cancel" deep link in Settings. Save offers must not block cancellation.
- [ ] Never revoke or make free a paid cosmetic without compensation.

**F. Privacy and health data**
- [ ] **Apple 5.1.2(i) consent screen** that names the LLM, STT/TTS and video vendors before the first chat.
- [ ] **WA MHMDA / GDPR Art. 9:** separate consent for health data (GLP-1 status, mood). Publish a Consumer Health Data Privacy Policy. **No ad SDKs or pixels in the app's chat surfaces.** FTC Health Breach Notification Rule breach plan with 60-day notice.
- [ ] No training on user data by default; zero-retention vendor agreements.
- [ ] Memory viewer with per-item delete and full wipe. In-app account deletion (Apple 5.1.1(v)).
- [ ] Retention: transcripts 90 days, then summaries only.
- [ ] **Insolvency clause:** data is deleted, never transferred. Character.AI is the precedent.
- [ ] **No voiceprints or face templates** (BIPA). Screen share is session-only.

**G. Content and store hygiene**
- [ ] In-app **"Report message"** on every AI message and call (Google AI-Generated Content policy).
- [ ] Hard filters: sexual or romantic content (avoids Apple's 18+ Dating descriptor), CSAM, self-harm methods, **dosing and compounded-drug advice**.
- [ ] Wellness-only claims in the listing, ads and UGC briefs. Never "therapy", "treat" or "clinically proven" (IL, NV, ME, RI and TN bans; FDA).
- [ ] Creator do/don't brief with #ad disclosure.

**H. Governance**
- [ ] SB 1119-style risk-assessment memo, eval log, and model/prompt change log.
- [ ] Tech E&O and cyber insurance; check for AI and bodily-injury exclusions.
- [ ] Terms of service with an arbitration clause, the SB 243 "may not be suitable for some minors" wording, and "not a substitute for professional care".

---

## 6. Open questions the founder must decide

1. **Shell or Rook?**
   - Proposed test: two landing pages plus 10 organic TikToks each.
   - Seed Shell in r/Semaglutide and FB GLP-1 groups, and Rook in #NurseTok.
   - Kill criteria: under 5% waitlist conversion, or under 2% clicking a $9.99 "pre-order".
2. **Paywall placement.** Price shown up front with a real free tier (wins on reviews), or Tolan's pre-meeting paywall (wins on conversion, loses on 1★ reviews)? Recommendation: free tracker plus a 3-day full trial, with the price shown before the personality reading.
3. **Price against the Shotsy anchor** (about $47/yr ARPPU). $9.99/mo with $69.99/yr, or $79.99/yr with tighter caps? A/B test it in RevenueCat.
4. **Voice in v1 or v1.1?** Voice is the biggest cost and accounts for most of Tolan's interruption complaints. Recommendation: text first, voice in v1.1.
5. **Geography.** US-only at launch (recommended), or UK/EU from day one with a DPIA, an Art. 27 representative, and a stricter Art. 9 consent flow?
6. **Distribution partnerships.** GLP-1 telehealth providers (Ro, Hims) or hospital systems (for Rook) bring scale, but may pull you into HIPAA as a business associate. Postpone until after product-market fit?
7. **Character IP.** Commission a writer and illustrator for the lore (Tolan's in-house novelist is a moat), and choose a trademarkable name.
8. **Model hosting.** Stay on the Claude API, or plan an open-weights fallback for cost (Tolan is moving to its own GPUs)? This affects the persona-continuity pledge.
9. **Persona-change policy.** How many days of notice, and whether to keep legacy persona versions running.
10. **Data posture.** Training opt-in at all, ever? Retention window (90 days proposed)?
11. **Platform priority.** Android-first, given Tolan's gap and the fact that GLP-1 users are not iOS-skewed, or simultaneous launch? Is iPad in v1?
12. **Second product.** Expand Shell into perimenopause (Ember) as the overlapping next segment, or stay mono-brand?
13. **Moat timing.** Tolan's free tier and agentic features (meal plans, grocery-label scanning) may ship within months. What does Shell own that Tolan structurally won't? Proposed answer: medication-cycle memory plus a health-data-safe posture.
