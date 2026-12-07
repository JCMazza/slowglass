# Slowglass pricing: final recommendation

Date: 2026-12-07. Status: a recommendation for the founder. Nothing is built, no limit is changed, and no paid call was made.

> **Scope note.** The request that started this run asks for a more colourful, casual UI. This workflow step was pricing, so this file is pricing only and makes no UI or repo changes. The colour work still needs its own step, starting with a spec under `docs/specs/`.

**(E)** marks an estimate. **UNVERIFIED** marks a store or vendor rule that must be re-checked on the live page before it is built or promised. Unit costs are from `costs.md` (public price pages read 2026-12-07). Every margin below was recomputed for this document by `scripts\recommendation_model.py` (output in `recommendation-out.json`).

---

## 1. The recommendation in five lines

1. **Keep Member at $9.99 a month or $79.99 a year.** It is under Tolan Lite ($11.99) and keeps a healthy margin even for the heaviest possible user.
2. **Text is nearly free to run (about a tenth of a cent per message); live voice is the only real cost (about 3.5 cents a minute).** So only Hollis's full voice is metered, in plain minutes: 30 a month in Member, 120 in a $19.99 "Member + Visits" plan, both from v1.1.
3. **The conversation never stops at a limit.** When full-voice minutes run out, the phone's own voice reads Hollis's replies for free, or the user carries on in writing.
4. **Free forever, and never metered: memory, crisis help and all of Keeping.** Free chat is about 60 messages a week.
5. **Trust is the selling point against Tolan and Replika:** the price is shown before meeting Hollis, the 7-day preview needs no card, the price is locked while you stay, there is no lifetime plan and no credits, and cancelling takes two taps.

How the three proposals were combined: the fairness-first offer is the base (it had the best average rank from the three judges), the margin-first cost caps sit underneath it, and a few growth-first ideas are added. The growth proposal's $59.99 annual price is not taken, because it loses money on heavy users with the planned voice stack.

---

## 2. Tiers and prices (US, before tax)

| Plan | Price | What it includes | When |
|---|---|---|---|
| **Free, forever** | $0 | See section 3 | v1 |
| **Member** | **$9.99/mo or $79.99/yr** ($6.67 a month) | Fair-use chat (about 1,500 messages a month), proactive notes, the full Sunday Letter, "Hollis noticed" and Week Dial insights, Table Talk, Visit Brief, quarterly Almanac objects. From v1.1: **30 minutes a month of Hollis's full voice** | v1 |
| **Member + Visits** | **$19.99/mo or $179.99/yr** ($15.00 a month) | Everything in Member, with **120 full-voice minutes a month** | v1.1, with voice |
| **Gift** (never renews) | 3 months $24.99, 12 months $79.99 | A Member plan for someone else. It ends on its date and never charges the recipient | v1.1 |
| One-time objects and styles | $1.99–4.99 | Owned forever. No currency, nothing random | as planned |
| **Lifetime** | not offered | Voice and chat cost money every month for as long as they are used. Replika retired its lifetime plan and upset its holders. Revisit after 12 months of real cost data, text-only | — |
| **Household** | not at launch | Only once both stores can do it the same way and a spec covers it. Apple Family Sharing stays **off** on Member and Member + Visits | later |

Why these numbers:
- **$9.99 / $79.99** matches Finch and c.ai+, sits inside the $70–100 a year band for companion and wellness apps, and matches the roughly $9 a month people 55+ say they would pay (market.md, E).
- **$19.99** sits under Tolan Plus ($24.99) and Duolingo Max ($29.99). The annual is $179.99, not $159.99, because at $159.99 the worst case gets too thin if voice prices rise.
- **120 minutes, not the concept doc's 150.** At 150 the plan drops to about 65% margin when fully used on the planned voice stack (costs.md §9).
- **Start low, only ever raise.** Under the Price Lock an allowance can go up but never down. If the cheaper voice stack (H, below) passes its test, raise to 60 and about 180 minutes.

**The paywall.** The price is on the Door (onboarding screen 2), before any emotional hook. The ask comes on day 7, under the first Sunday Letter, from "the house" and never from Hollis. The billed amount is always the largest figure. No countdowns, no fake strike-through prices, no trial toggle. It never appears in Keeping screens, during Winter Rest, on Turnabout Days or in a crisis window; if day 7 falls in one of those, the preview extends to the next Letter.

**The preview.** 7 days of full membership with no card, managed by the app, so nothing can turn into a charge. A day-6 notice says nothing will be charged. From v1.1 it includes one 10-minute full-voice Visit, offered from day 2 so that voice is spent on people who come back.

**The Price Lock.** Your price never rises while you stay subscribed, and what the plan includes (the minutes, and about 1,500 messages a month) never shrinks. Price rises apply to new subscribers only, which also avoids Apple's and Google's consent flows. Leave and come back within 6 months at your old price, where the store allows (UNVERIFIED mechanics).

**Cancel and pause.** Settings has a cancel link that opens the store's own subscription page (two taps in total). The screen says plainly that every note, ring, plant and keepsake stays. Android gets Play's native pause (UNVERIFIED lengths); iOS gets drop-to-free with the Price Lock return window. Store payment-grace periods are turned on so a failed card does not cut anyone off.

---

## 3. What is free forever, and why

| Free, never metered | Why |
|---|---|
| **All memory:** Field Notes, the notebook, edits, receipts, search, forget, export, erase, backup, and the background work that writes memories | Memory is Tolan's top complaint and several rivals charge for it. Memory work runs from its own small budget (the "house" pool), so running out of chat can never stop it |
| **Crisis help:** on the device, offline, on every tier | A project rule. Crisis turns skip both the chat meter and the voice meter |
| **All of Keeping:** rings, plants, Cabinet, Almanac, Winter Rest | Humane-gamification rule: nothing collectible is sold or gated |
| **Life Chapters logging** (including the GLP-1 shot log and Supply Crate alerts) and the culture log | Health logging is never keyed to payment |
| **Read-aloud and dictation** using the phone's own voice and speech recognition | An accessibility feature. It costs us about $0.001 a minute |

| Free, metered | Amount |
|---|---|
| Chat | About **60 messages a week** on the ink-well. It refills continuously, so a rough day can use about 40 at once, and Hollis always finishes his thought (8 grace turns) |
| Sunday Letter | The short version, every week |

An active free user costs about **$0.27 a month** (costs.md §7.4, E). That is cheap enough to be generous, and Finch's generous free tier is part of its 4.9-star rating. The out-of-ink card leads with when the ink comes back; membership is a secondary link.

---

## 4. How voice works and what it costs

**Two voices, clearly different.**

| | **Full voice** (metered) | **Plain voice** (free) |
|---|---|---|
| What it is | A live Visit in Hollis's own character voice | The phone's own voice reading Hollis's replies; the user dictates |
| Presented as | Hollis | "The house" reading his letters, so the Same Friend Pledge is not stretched |
| Cost to us per minute | $0.035 on stack A, $0.018 on stack H | About $0.001 |
| Limit | The minute meter | Counts as ordinary messages |

**The two candidate voice stacks** (costs.md §4.2):

| Stack | Cost per minute | What it is |
|---|---|---|
| **A** (plan of record) | **$0.035** | LiveKit + Deepgram Flux + ElevenLabs Flash + Haiku. Voice output is 48% of the cost, LiveKit 30%, transcription 19%, the AI model 3% |
| **H** (recommended to test) | **$0.018** | Speech recognition on the phone, Haiku through the existing relay, ElevenLabs Flash. Half the cost, raw audio never leaves the phone, and the safety and grounding checks run before Hollis speaks. Unknowns: response delay, interruption handling, Android speech-recognition quality |

Prices here assume stack A, the expensive case. Stack H is upside. Speech-to-speech models (OpenAI realtime, Gemini Live) are cheap but skip the grounding checks, so they are not the default.

**How the meter works.**
- **Plain minutes.** Never credits or tokens.
- **Continuous refill:** about 1 minute a day for Member (holding up to 30) and about 4 a day for Member + Visits (holding up to 120). There is no reset day and nothing to use up before a deadline. A new member starts with a full meter.
- **Checked when a Visit starts,** never mid-sentence. Minutes count while the Visit is connected, because that is how the vendors bill.
- **Kept on the server, one meter per subscription,** so one subscription cannot fund several phones.
- **At zero:** Hollis finishes his reply and gets up to 3 grace minutes to close naturally. The Visit ends only at a turn boundary. A card from the house then offers plain voice or writing, and says when minutes return. Member + Visits appears on that card only as one small dismissible line, at most once per refill cycle.
- **Hollis never mentions plans, minutes or money.**
- **Crisis is never metered** and a crisis Visit is never cut.

---

## 5. The numbers

Net income per subscriber is the price minus the 15% store fee and 1% RevenueCat fee. Margin = (net − running cost) / net.

### 5.1 Cost per user per month (costs.md §7, E)

| User type | Usage | Text only | With voice, stack A | With voice, stack H |
|---|---|---|---|---|
| Free, active | 60 messages a week | $0.27 | — | — |
| Light | 5 messages a day, no voice | $0.34 | $0.34 | $0.34 |
| Median | 15 a day, 30 voice min | $0.64 | $1.68 | $1.17 |
| Heavy | 50 a day, 150 voice min | $1.69 | $6.89 | $4.34 |
| Top 5% (p95) | 100 a day, 300 voice min | $3.17 | $13.56 | $8.46 |
| Top 1% (p99) | 200 a day, 600 voice min | $6.09 | $26.88 | $16.68 |

Those are **uncapped** costs. One text message costs about $0.00094; the 7-day preview costs about $0.25 per install, or $0.59 with a 10-minute Visit on stack A.

### 5.2 Margin per user type, with the recommended caps (E)

Caps: the chat budget in section 8 (about 1,870 messages a month at today's prices), the house budget, and the voice allowance. "Worst case" means every meter emptied every month plus the 3 grace minutes: $3.36 a month for Member and $6.48 for Member + Visits on stack A.

| Plan (stack A) | Net/mo | Light | Median | Heavy | p95 | p99 | **Worst case** |
|---|---|---|---|---|---|---|---|
| Member $9.99/mo (30 min) | $8.39 | 96% | 80% | 62% | 62% | 62% | **60%** |
| Member $79.99/yr (30 min) | $5.60 | 94% | 70% | 44% | 43% | 44% | **40%** |
| Member + Visits $19.99/mo (120 min) | $16.79 | 98% | 90% | 64% | 63% | 63% | **61%** |
| Member + Visits $179.99/yr (120 min) | $12.60 | 97% | 87% | 52% | 50% | 50% | **49%** |

| Plan (stack H) | Median | Heavy to p99 | Worst case |
|---|---|---|---|
| Member monthly / annual | 86% / 79% | 69% / 54% | 67% / 50% |
| Member + Visits monthly / annual | 93% / 91% | 75% / 67% | 74% / 65% |

| v1, text only (before voice ships) | Light | Median | Heavy to p99 |
|---|---|---|---|
| Member monthly / annual | 96% / 94% | 91% / 87% | 76% / 64% |

In the Member + Visits rows the "median" user is still talking 30 minutes. A subscriber who uses all 120 minutes leaves 71% on monthly and 62% on annual (stack A).

These worst cases are a little lower than the margin-first proposal's (66% and 49% for Member) because this model also assumes the house budget and the safety-check cost are fully used. No user type loses money on any plan.

### 5.3 Break-even (E)

| Question | Answer |
|---|---|
| How many full-voice minutes before a text-maxed member costs more than they pay? | Member monthly 178 min, Member annual 98 min, Visits monthly 420, Visits annual 299 (stack A). The allowances are 30 and 120 |
| How many members cover the fixed bills? | Text only: fixed bills are about $14 a month (Workers $5, Apple $99 a year, domain), so **2 members**. With stack A, LiveKit's $50 a month plan brings it to about $64, so **about 10 members** |
| What share of installs must pay for the app to cover its free users and previews? | About **2.3%** with voice in the preview, **1.6%** text only. Each install costs about $0.42 in preview and $0.49 in free-tier use over a year; each payer earns about $39 gross profit in year one |
| Contribution per install, year one | $0.26 at 3% paying, $1.42 at 6%, $2.20 at 8% |

The assumptions behind the last two rows: 45% choose annual, a monthly payer stays about 4.5 months, annual refunds 4%, annual payers are 75% as active, 15% of installs stay active on free. Paid advertising only works below roughly $1–2 per install; character-led organic growth has to carry it.

### 5.4 Sensitivity: what if prices move 50%? (stack A, E)

"Claude" is the text model's price; "voice" is the voice vendors' prices. The worst-case column assumes the 1,500-message promise is still honoured.

| Scenario | Member monthly: median / worst | Member annual: median / worst | Visits monthly: median / worst | Visits annual: median / worst |
|---|---|---|---|---|
| Today | 80% / 60% | 70% / 40% | 90% / 61% | 87% / 49% |
| Claude −50% | 84% / 75% | 76% / 63% | 92% / 69% | 89% / 59% |
| Claude +50% | 76% / 53% | 64% / 30% | 88% / 58% | 84% / 44% |
| Voice −50% | 86% / 67% | 79% / 50% | 93% / 74% | 91% / 65% |
| Voice +50% | 74% / 53% | 61% / 30% | 87% / 49% | 83% / 32% |
| Everything +50% | 70% / 46% | 55% / 19% | 85% / 45% | 80% / 27% |
| Everything −50% | 90% / 82% | 85% / 73% | 95% / 82% | 93% / 76% |

Every cell stays positive. Other shocks worth knowing:

| Shock | Effect |
|---|---|
| Everyday chat moved from Haiku to Sonnet (median text cost goes from $0.64 to $5.15) | Member monthly median falls to 26%; **Member annual goes to −11%**. This is the one change that breaks the plan, so any model swap needs a cost check as part of its eval gate |
| EU/UK VAT (20%) plus 4% refunds | Member annual: median 62%, worst 25%. Member monthly: 75% / 50% |
| Apple's 30% first-year fee (only above $1M a year) | Member annual: median 63%, worst 27% |
| LiveKit at very small scale | The $50 plan includes 5,000 minutes, so below that volume a stack A minute effectively costs more. Not in the tables |

---

## 6. Answers to each user pain point

| Pain point (source) | Slowglass answer |
|---|---|
| Forgetful, repetitive memory (Tolan's top review complaint; staff admitted it) | A visible, editable notebook. Memory is free on every tier and has its own budget |
| Paying before you meet the character (Tolan teardown, paywall at the bonding moment) | Price on the Door first. The ask comes after 7 free days, from the house |
| Price hikes (Tolan roughly doubled; Plus annual reported at $199.99) | Price Lock on the price and on what the plan includes. Rises apply to new subscribers only |
| Hard daily caps and paid "boosts" (Tolan: 250 messages a day, $2.99 for 200 more) | A weekly well with continuous refill, grace turns, no boosts, nothing sold per message |
| Voice in opaque credits or tiny caps (Kindroid's 400 credits a minute; ChatGPT's 15 minutes) | Plain minutes, refilling daily, a soft wind-down, then free plain voice |
| Features removed after paying; lifetime retired (Replika) | Allowances only go up. No lifetime plan until it can be kept |
| Trial traps, charges after cancelling, refused refunds (Replika) | No-card preview, no store trial, day-6 notice, two-tap cancel through the store, renewal reminders, plain refund links |
| Can't pause or downgrade (40% of cancellations) | Play pause, iOS drop-to-free, and the old price back within 6 months |
| Different prices on iOS and Android (Finch) | One price per region on both stores |
| Memory sold as an add-on (several apps) | Never |
| Privacy fears (Character.AI's bankruptcy and chat data) | Local-first, no accounts. On stack H raw audio never leaves the phone |
| Subscription fatigue | Annual at $6.67 a month, a free tier worth using, no nagging: one paywall moment, then Settings |

---

## 7. What to test after launch (within store rules)

1. **Annual price: $79.99 against $69.99,** new users only. If the lower price wins, everyone who paid more moves down at renewal. Measure purchases per paywall view, annual share and first-month annual cancellations.
2. **Paywall layout:** monthly preselected (as in the concept doc) against two equal buttons with nothing preselected. Billed amount largest in both.
3. **Preview Visit:** on or off, and 10 against 5 minutes, measured against its $0.18–0.35 cost per install.
4. **Free allowance:** 60 against 80 messages a week. Only test upward, since lowering it later would break trust.
5. **Voice stack A against H** on response delay and interruptions. This is an engineering test, and it decides whether minutes can double.
6. **Visits allowance:** raise 120 towards 180 if H ships.

Watch every week: full-voice minutes per member (middle and top 5%), how often chat escalates to Sonnet (about 23% of text cost), the share of members hitting the chat cap, margin by plan, refunds (alert above 5%), and free users per payer (alert above 10). Warning sign: fewer than 4% of preview users paying by day 14.

Not allowed in any test: countdowns, intro prices that later jump, default-on toggles, upsell from Hollis, or anything keyed to streaks, weight or dose.

UNVERIFIED: whether RevenueCat's price-testing feature needs a paid plan. If it does, it is queued for you, not spent.

---

## 8. The `limits.ts` numbers (proposed; the file is orchestrator-owned)

These are proposals to go through a SPEC-006/007 amendment and a new Visits metering spec. Nothing was edited. Amounts are micro-dollars (1,000,000 = $1) and milliseconds.

```ts
const MIN_MS = 60_000;

tiers: {
  probation: { capMicros: 30_000,  ratePerDayMicros: 30_000 },  // unchanged
  free:      { capMicros: 50_000,  ratePerDayMicros: 30_000 },  // was 100_000/100_000. Abuse ceiling only; the ink-well is the product limit
  preview:   { capMicros: 100_000, ratePerDayMicros: 60_000 },  // NEW: 7-day preview, about Member use
  member:    { capMicros: 200_000, ratePerDayMicros: 50_000 },  // was 300_000/300_000 = $9.12/mo, more than the $8.39 a member brings in.
                                                                // $0.05/day = $1.52/mo, about 1,870 chat turns
},
// NEW: Free-tier ink-well (06 §5.3 INK_RATE / INK_CAP), checked at session start
ink:   { capMicros: 32_000, ratePerDayMicros: 7_000 },          // about 60 messages a week, about 39 on one rough day
// NEW: background memory and letter jobs (extraction, consolidation, proactive drafts, Sunday Letter).
// Never paid from chat. Empty means the job waits; it is never dropped.
house: { capMicros: 100_000, ratePerDayMicros: 15_000 },        // ceiling $0.46/mo; a median member needs about $0.21
// NEW: full-voice meter, per subscription, checked at Visit start
voice: {
  member: { capMs: 30 * MIN_MS,  ratePerDayMs: 59_211 },        // 30 min a month
  visits: { capMs: 120 * MIN_MS, ratePerDayMs: 236_842 },       // 120 min a month
  previewTasteMs: 10 * MIN_MS,                                  // one Visit in the preview
  previewTasteAfterMs: DAY_MS,                                  // offered from day 2
  minStartMs: 1 * MIN_MS,                                       // needed on the meter to start a Visit
  graceMs: 3 * MIN_MS,                                          // wind-down past zero; repaid by refill
},
safety: { capMicros: 1_000_000, ratePerDayMicros: 1_000_000, maxTurnsPerDay: 200 }, // unchanged; never tied to price; also skips the voice meter
graceTurns: 8,  // unchanged
// unchanged: sessionIdleMs, minStepMicros, stepHoldCapMicros, holdTtlMs, coldStartMicros, registration, token,
// installRetentionDays, crisisTtlMs
```

What else these numbers need:
1. **Model prices in `relay/config/models.ts`.** No model has a price there yet, so the pools measure nothing until one is set. Published rates per million tokens: Haiku 5.5 input $0.10, output $0.50, cache read $0.01, cache writes $0.125 (5 min) and $0.20 (1 h); Sonnet 5.5 input $2, output $10, cache read $0.10, cache writes $2.50 and $4.
2. **A verified membership check.** The relay must learn the tier from a verified entitlement (RevenueCat), never from a field the phone sends. Every paid pool depends on this W5 work.
3. **Pools follow the subscription, not the phone.** Today up to 3 phones can share one subscription (`HOUSEHOLD_MAX`, 06 §5.3) with a full chat pool each: up to about $7.80 a month of cost against $5.60 from an annual member. Split the chat pool across a subscription's phones and keep one voice meter in HouseholdDO.
4. **A persona prefix of at least 512 tokens,** or prompt caching does not apply (the current stub is about 330).
5. **A spend breaker** at about 1.5 times the trailing 7-day average daily spend, alerting at 1.2 times.

---

## 9. Decisions still needed from the founder

1. **Confirm Member at $9.99 / $79.99,** with 30 full-voice minutes from v1.1.
2. **Confirm Member + Visits at $19.99 / $179.99 with 120 minutes** (the concept doc says $19.99 with 150).
3. **No lifetime plan at launch;** revisit text-only after 12 months of data.
4. **Free plain voice** (the phone's voice, presented as the house) as the landing after the cap and for free users: yes or no.
5. **Price Lock wording:** does it also lock the included minutes and about 1,500 messages? Return window 6 months (recommended) or 12?
6. **Paywall layout to launch with:** monthly preselected, or two equal buttons.
7. **Fund the stack H voice test** before v1.1 locks its vendors (engineering time, no spend).
8. **Family Sharing off;** Household and gifts wait for their own specs. Gifts should use Apple offer codes and Play promo codes if they can (UNVERIFIED), to avoid keeping gift codes on our server.
9. **Regional pricing.** Recommended shape: three bands (full, 0.7×, 0.5×), same price on both stores, same text everywhere, full-voice minutes scaled (30 / 15 / 0). The 0.5× band gets plain voice only on the base plan and keeps 21% in the worst annual case. Decide whether to launch it or wait.
10. **Optional trust extras, each with a cost:** a "you haven't visited in a month, here is how to pause or cancel" notice (about 3–7% of revenue, E); a "Free never gets smaller" pledge; passing any future price cut to existing members. Recommended: the notice yes, the other two only after 12 months of data.
11. **Approve the section 8 numbers** going to the orchestrator as a spec amendment, and commission the Visits metering spec.

All paywall, plate and cap-card wording goes through the hollis-voice and ux-copy review before it ships.

---

## 10. Sources

All web sources were read on 2026-12-07; full links are in the two research files.

- **Unit costs:** `C:\tmp\slowglass-pricing\costs.md` (§10 lists the Anthropic, Deepgram, ElevenLabs, Cartesia, LiveKit, OpenAI, Gemini, Cloudflare, Apple, Google Play and RevenueCat price pages), with `model.py` and `model-out.json`.
- **Market, competitor prices, complaints, store rules, RevenueCat 2026 benchmarks:** `C:\tmp\slowglass-pricing\market.md`. Most competitor prices are from review and price-tracker sites, not the vendors.
- **Tolan teardown:** `C:\tmp\tolan-pdf\tolan.txt`.
- **The three proposals:** `proposal-margin.md`, `proposal-growth.md`, `proposal-fair.md` in the same folder.
- **This document's model:** `C:\tmp\slowglass-pricing\scripts\recommendation_model.py`, output `C:\tmp\slowglass-pricing\recommendation-out.json`.
- **Repo:** `relay/config/limits.ts`, `relay/config/models.ts`, `docs/specs/006-admission-leases-session-grace.md`, `docs/research/06-local-first-architecture.md` §5.3, `docs/research/02-concept-slowglass.md`, `docs/research/07-gamification-keeping.md`, `docs/PLAN.md`.

Still unverified and to re-check before store setup: ElevenLabs Flash at $0.04 per 1,000 characters on the plan we would use; Apple win-back offers for the old-price return; Play pause lengths, gifting and family-sharing rules; whether Family Sharing can be switched off once on.
