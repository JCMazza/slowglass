# Slowglass pricing and packaging: growth-first proposal

Date: 2026-12-07. Inputs: `costs.md`, `market.md` and `model-out.json` in this folder, the Tolan teardown (`C:\tmp\tolan-pdf\tolan.txt`), `docs/PLAN.md` with its amendments, `docs/research/02-concept-slowglass.md`, `07-gamification-keeping.md`, `04-launch-readiness.md`, `relay/config/limits.ts` and SPEC-006. All numbers in this document come from `proposal_growth_model.py`, which writes `proposal-growth-out.json`. **(E)** marks an estimate. **UNVERIFIED** marks a store or vendor mechanic that must be checked against current docs before it is built. No paid API calls were made.

> **Scope note.** The request that started this workflow asks for a more colourful, casual UI. This file answers a different question: pricing, which is what the workflow step asked for. It makes no UI or repo changes. The colour work still needs its own step and spec.

The angle: **growth first.** The goal is the most preview-to-paid conversions and the most members still paying after 12 months. The price beats Tolan where users feel it, and every tier stays profitable at the median user.

---

## 1. The offer at a glance

| | **Free** | **Member** | **Member with Long Visits** (v1.1) | **Household** (launch + ~60 days) |
|---|---|---|---|---|
| Monthly | $0 | **$9.99** | **$17.99** | $14.99 |
| Annual | — | **$59.99** ($5.00 a month); A/B arm $69.99 | **$149.99** | $119.99 |
| Lifetime | — | none (see §8) | none | none |
| Chat | ~60 messages a week, as a weekly ink-well | Fair use: about 100 a day on average, as a 7-day well; no daily cap | same as Member | same as Member, per person |
| Hollis's full voice (Visits) | 10-minute taste in the preview | **40 min a month** | **120 min a month** | 30 min a month per person |
| After the voice minutes run out | Plain voice, drawing on the weekly ink | Plain voice, unmetered (fair use) | same | same |
| Memory, notebook, receipts, export, erase | ✔ always | ✔ | ✔ | ✔ |
| Crisis support | ✔ always, offline, never metered | ✔ | ✔ | ✔ |
| All of Keeping (rings, plants, Cabinet, Almanac, Winter Rest) | ✔ identical | ✔ | ✔ | ✔ |
| Sunday Letter | Short letter (Haiku) | Full letter (Sonnet) | Full letter | Full letter |
| Proactive notes, "Hollis noticed", Week Dial insights, Table Talk, Visit Brief | Shot Day and Supply Crate alerts only | ✔ | ✔ | ✔ |

**Plain voice** means on-device speech recognition and the phone's own voice (cost stack J, $0.001 a minute). Hollis's words still come from the same grounded text pipeline. **Full voice** means Hollis's character voice from cloud TTS (stack H at $0.018 a minute, or stack A at $0.035).

**The headline: "$5 a month, billed yearly."** That is under half of Tolan Lite ($11.99 a month). Voice is in the base plan, where Tolan keeps it in Plus, and the price is locked for as long as you stay.

---

## 2. Tiers and prices: the reasoning

### 2.1 Member: $9.99 a month or $59.99 a year

- **The monthly price stays at the $9.99 placeholder.** It is $2 under Tolan Lite, matches c.ai+ and Finch, and sits right at the ~$9 a month that people 55+ say they would pay for an AI conversation app (market.md §5). It gives an 80% median margin with voice on stack A and 86% on stack H. The monthly plan's job is the margin, and it keeps a way in for people who won't commit to a year.
- **The annual price drops from $79.99 to $59.99.** This is the main growth lever:
  - **Retention.** After a year, 28% of annual subscribers are still paying against 8% of monthly; for AI apps it is 21% against 6%. Cheap annual plans keep the most people: 36% at low prices, 23% at high (RevenueCat SOSA 2026, market.md §6).
  - **Revenue.** One annual payer at $59.99 brings in $48.38 net after store fees, RevenueCat and refunds. A monthly payer brings in about $34 net in year one (E: about 4.2 paid months on an AI-app survival curve).
  - **Position.** $59.99 is under Finch, Headspace and Replika ($69.99), c.ai+ ($94.99), Nomi ($99.99) and Tolan Plus annual ($199.99, reported).
  - **The A/B arm at $69.99** (the concept doc already plans an annual price test). It adds about $8.40 net per annual payer and lifts the median annual margin on stack A from 60% to 66%. Keep $59.99 unless $69.99 loses less than ~14% of annual conversions (the revenue break-even, before any retention gain at the lower price); see the risk in §13.
- **Annual users get the same 40 minutes.** One allowance for everyone is easier to understand than a smaller one for annual. That allowance is why the annual margin depends on the voice stack (§10).

### 2.2 Member with Long Visits: $17.99 a month or $149.99 a year

- This is for people who mostly talk out loud. Voice is where willingness to pay rises: Tolan Plus is $24.99, Duolingo Max $29.99, and ChatGPT users complained the 15-minute cap was "almost useless" (market.md §2–3).
- **It costs $7 a month less than Tolan Plus, and $50 a year less than the Plus annual.**
- **The allowance is 120 minutes, not the concept doc's 150.** At 150 minutes on stack A the median margin drops below 70% (costs.md §9.3). On stack H the plan could later grow to 150–180 minutes without a price change. That would be an upgrade, which the Price Lock allows.
- **It launches with voice Visits in v1.1.** v1 ships text only, so this tier does not exist at v1.

### 2.3 What we deliberately do not do

- **We don't drop to the teardown clone's $5.99 a month or $39.99 a year.** At $39.99 a year a member nets $2.80 a month, which pays for about 6 voice minutes on stack A. That price only works for a text-only app, and Slowglass will have voice.
- **No weekly plans.** They earn 55% of subscription revenue in some categories, but only about 1% are still paying after a year, and they read as a trap to people 35 and over.
- **No intro discounts** such as "first month $1". The 7-day preview is the introduction. A cheap first month makes the real price look like a hike later, which is Tolan's #1 complaint.
- **No credits, boosts, coins or add-on stacking.** Kindroid and Tolan are criticised for exactly this. Allowances are shown in minutes and messages, never in tokens.

---

## 3. Free forever

Free is generous enough to enjoy and to come back to. It is also where the trust story lives. Finch's generous free tier helps explain its 4.9★ from 744K ratings.

- **Hollis himself:** the character, his look, the Temperament Studio and the Sitting.
- **All memory:** Field Notes, Amend, Strike and Press, Memory Receipts, search, forget, topic wipe, export, full wipe and backup. Memory is never paywalled.
- **All of Keeping, identical to Member:** the Long Shell and rings, plants and cultivars, the Cabinet, the Almanac, Winter Rest, and Errand Finds from free errands (07 §5).
- **Chat:** about 60 messages a week, as an ink-well that refills continuously, so a bad day can use more (02, "Plain Talk"). Hollis always finishes his thought, and each conversation gets 8 grace turns (SG-LIMIT-005).
- **Voice:** plain voice, drawing on the same weekly ink. Free users can still speak to Hollis and hear him.
- **The short Sunday Letter, every week.**
- **The Supply Crate** and Shot Day alerts, in the GLP-1 chapter.
- **Crisis support:** on-device, available offline, never metered, never behind the paywall (SG-LIMIT-014).

Cost: **$0.27 a month per active free user** (costs.md §7.4). Plain voice draws on the same ink, so it adds almost nothing.

---

## 4. Voice: packaging, the cap, and the soft landing

### 4.1 Packaging

- **Plain minutes, shown as a lamp on the Visit screen.** Members get 40 minutes a month; Long Visits members get 120. The working copy is "about four 10-minute Visits a month", with final wording to go through hollis-voice and ux-copy.
- **The clock runs only while you're actually talking.** It stops after 20 seconds of silence on both sides. On stack H a silence costs almost nothing. On stack A it costs $0.01 a minute in LiveKit fees, which we absorb.
- **Unused minutes carry over one month, up to one extra month's allowance.** A use-it-or-lose-it month is a quiet pressure tactic, and rollover removes it. Average cost doesn't change, and the worst case is a single month at double the allowance.
- **Minutes refill on the date you joined each month.** The app always shows that date.
- **Plain voice after the cap is the out-of-the-box move.** Voice doesn't stop at a wall: Hollis keeps talking in the phone's own voice, from the same grounded text pipeline. It costs $0.001 a minute (stack J). Members get it on fair use; free users draw on their ink.

### 4.2 What happens at the cap (never mid-sentence)

1. **10 minutes left:** the lamp on screen dims one step. Nothing is said aloud.
2. **2 minutes left:** one quiet line of text on screen. Hollis says nothing about minutes or money.
3. **At zero, mid-Visit:** Hollis finishes the reply he is giving. The Visit then gets up to **3 grace minutes** so the conversation can close naturally. The relay adds a wind-down note to his prompt, the voice version of `session_wind_down` (SG-LIMIT-006). Hollis never mentions plans, minutes or money.
4. **After the Visit:** a card from "the house", never from Hollis, offers:
   - **Continue in plain voice now** (default)
   - **Continue in writing**
   - **Long Visits** (Members only, at most once a month, the smallest of the three)

   It also says when full-voice minutes are back.
5. **Never:** audio countdowns, cutting a word off, Hollis asking anyone to upgrade, or the card appearing during a crisis window, Winter Rest or a Turnabout Day (07 §5).
6. **Crisis:** a turn with crisis evidence never counts against minutes, and a crisis Visit is never cut off at the cap. This is the voice equivalent of SG-LIMIT-014.
7. **A dropped connection:** the clock stops when the audio stops, so a dropped call costs no minutes.

### 4.3 Voice stack

Price the plan as if voice runs on stack A (LiveKit + Deepgram Flux + ElevenLabs Flash, the plan of record), but make **stack H the target**: on-device speech recognition, then Haiku through the existing relay, then ElevenLabs Flash. Stack H:
- halves the cost per minute;
- keeps raw audio on the phone;
- runs grounding and the claim checker before Hollis speaks.

Run a latency and barge-in spike before v1.1 locks its vendors (costs.md §9.4). The annual price in §2 is safe on H and thin on A (§10).

---

## 5. Preview, trial and paywall

### 5.1 The 7-day preview (kept, with one addition)

- **The full Member experience for 7 days, with no card.**
  - It is an app-managed entitlement: nothing renews and nothing is charged by surprise. "Forgotten trial" charges cause 16% of cancellations (E), and Replika's biggest problem is billing.
  - 5–9 days is the best-converting trial length, at 37–47% (market.md §6).
- **Addition from v1.1: one full-voice Visit of up to 10 minutes.**
  - Cost: $0.35 per install on stack A, $0.18 on stack H.
  - It is a taste, not the full allowance (costs.md §7.4).
- **The relay checks preview status itself.** It counts the preview from the InstallDO's own creation time, not a flag from the device. Farming previews by reinstalling is limited by attestation and the cold-start rules (SG-LIMIT-011, SG-LIMIT-030). The worst case per farmed install is about $1.
- **Day 0 carries the decision.**
  - Most trial decisions happen on the first day: 40% of 7-day trials are cancelled on day 0.
  - The Sitting has to prove memory in minute one, which it already does: Field Notes drop onto the bench and the Field Card appears.
  - The first Hollis-written note the next day shows its "because…" line.

### 5.2 Where the paywall sits

| Place | When | Who presents it |
|---|---|---|
| **The Door / Plain Talk** (onboarding screen 2) | Before any emotional hook: the brass price plate with both prices, what stays free, and "cancel in one tap" | The house |
| **Beneath the first Sunday Letter, on day 7** | The letter's free section arrives in full first. Then a neutral, magazine-style card | The house, never Hollis |
| Beneath later Sunday Letters (free users) | At most once a week, collapsed to a single line. A Settings switch hides it for good | The house |
| The ink-well soft landing | One of two options: "wait until <time>" or Membership | The house |
| The Visit-cap card | §4.2 | The house |
| Settings → Membership | Always | — |

**Suppression.** If day 7 falls inside a crisis window (`crisisUntil`, 72 h), Winter Rest or a Turnabout Day:
- the paywall card waits for the next Letter;
- the preview **extends to that Letter**, so nobody loses access for having had a hard week.

The paywall never opens from a Keeping screen or mid-conversation (07 §5).

**The paywall layout, growth-first and honest.**
- **Two equal buttons with nothing preselected:** "Join for a year, $59.99" and "Join monthly, $9.99". Annual is listed first, with "$5.00 a month" under it. In every case the **billed amount is the largest figure** (02).
- This replaces the concept's monthly-preselected default. That default is a founder decision: see §14, decision 2.
- With two buttons, nobody ends up on a plan they didn't choose, and annual (the retention lever) gets the most visible spot.
- **Apple 3.1.2 requirements:** plan name, period, price, Restore, and Terms and Privacy links, with the EULA link in the store description (04-launch-readiness §3).
- **Banned copy:** "lose", "forget", "your progress", "Hollis will miss", "streak". Also banned: countdowns, fake strike-through prices, and a trial toggle that is on by default.

---

## 6. Family and gifts

### 6.1 Household: $14.99 a month or $119.99 a year, about 60 days after launch

- **Up to 6 people**, each with their own private Hollis on their own phone. Nothing is shared between them, because the app is local-first.
- **Each person gets 30 full-voice minutes.**
- **Price.** It matches Calm's family plan ($119.99) and is close to Headspace's ($99.99). Tolan shares every plan with 5 people, so a household option is expected.
- **Margin** (E: 2.5 active people on average): monthly 67% on stack A and 77% on H; annual 50% on A and 65% on H.
- **It is a separate product.** Family Sharing must stay off on the $9.99 Member plan. Six voice users on one $8.39 net is a loss.
- **Mechanics.**
  - **iOS:** Apple Family Sharing on that product only. **UNVERIFIED:** whether it can be switched off again once switched on, and how it shows in RevenueCat.
  - **Android:** Play support for family sharing of subscriptions is **UNVERIFIED**. If Play doesn't support it, sell Household on Android as 5 gift codes.
- **Why it helps growth:** every person invited is a new install, brought in by someone they trust.

### 6.2 Gift a membership

- **The gifts:** 3, 6 or 12 months (concept doc), at $24.99, $39.99 and $59.99, sold as one-time in-app purchases.
- **How it works:**
  - The buyer gets a single-use code.
  - The recipient redeems it in the app.
  - Redeeming gives a **non-renewing** membership: it doesn't auto-renew and never charges the recipient.
  - When it ends, the recipient goes back to free and keeps everything.
- **Why non-renewing:** a gift that silently turns into a charge is the Replika failure mode.
- **Apple rules.** Guideline 3.1.1 allows gifting items that are eligible for in-app purchase, with refunds only to the original buyer. **UNVERIFIED:** check the current wording.
- **Server cost of privacy.** The relay must store a code hash and a term. That is server-side state, so it needs a spec and a privacy-inventory entry; the relay stores no content.
- **Timing:** aim for Mother's Day (concept doc launch plan).

---

## 7. Regional pricing

- **Use 4 tiers, not 175 exchange-rate prices.** Apple converts the base price by exchange rate, not by local purchasing power (market.md §7).

| Tier | Example storefronts | Multiplier | Member monthly | Member annual | Full-voice minutes |
|---|---|---|---|---|---|
| T1 | US, CA, UK, AU, NZ, DE, NL, Nordics, CH | 1.00× | $9.99 | $59.99 | 40 |
| T2 | Rest of EU, JP, KR, IL, Gulf | 0.85× | ~$8.49 | ~$49.99 | 35 |
| T3 | BR, MX, PL, TR, CL, ZA | 0.55× | ~$5.49 | ~$32.99 | 20 |
| T4 | IN, ID, PH, VN, EG | 0.35× | ~$3.49 | ~$20.99 | 15 |

- **The rule: full-voice minutes scale with the local price. Everything else is the same everywhere** (text, memory, Letters, plain voice).
- **Why:** voice is the only cost that is the same in every country. If minutes didn't scale, a T4 Member using all 40 minutes would leave a 43% median margin on stack A. With 15 minutes it is 61%, and 69% on H.
- **One price per region on both iOS and Android.** Different prices on the two stores are Finch's top complaint.
- **EU and UK prices include VAT,** so net proceeds there are about 17–20% lower. Set round prices that include tax (€9.99, £8.99) and accept the lower margin in T1 Europe.
- **Higher refund rates in T4 (7.7%)** are already absorbed by the lower minutes.

---

## 8. Price Lock, cancel, pause, refunds, lifetime

**The Price Lock.**
- Your price never rises while you stay subscribed.
- **It also locks what the plan includes: minutes and features never shrink while you're subscribed.** Replika removing features from paying users is the failure to avoid.
- Leave for up to 6 months (cancelled, dropped to free, or paused) and you come back at your old price.
- **How it works:**
  - Existing subscribers keep their price through Apple's "preserve current price" and Google's legacy price cohorts. That avoids the store consent flows entirely (market.md §8).
  - The 6-month return price would use Apple win-back or promotional offers and Play developer-determined offers. **UNVERIFIED:** confirm with the RevenueCat docs.
- **Public notice.** Any change to the price for new members is announced 30 days ahead in the public Trust Report.

**Cancel.**
- **One tap:** a deep link to the store's subscription management page, from Settings and from the paywall's own text.
- **One screen before the link.** It lists what stays (every ring, plant, keepsake, page and memory, plus the weekly chat and plain voice) and gives the date paid access ends.
- **Pause and drop-to-free sit on the same screen, in the same style, and are never in the way.** An optional, skippable one-question survey. No "save" discounts.
- **Cancel never takes more steps than joining did.**

**Pause.**
- **Android:** Play's native subscription pause. **UNVERIFIED:** current pause lengths.
- **iOS:** drop to free, with the Price Lock return window.
- **Winter Rest offers the pause in its own flow,** as plain information and never as a nudge. 40% of people who cancel say they couldn't pause or downgrade (market.md §3).

**Idle notice (a trust move with a small revenue cost).**
- If a paying member hasn't opened the app for 30 days, a local notification says plainly how to pause or cancel.
- It is rescheduled every time the app opens and needs no server.
- Cost: about 2–4% of monthly revenue (E). Benefit: fewer refunds, fewer chargeback disputes and more word of mouth among buyers aged 35–60.

**Refunds.**
- **Android:** any request within 14 days is approved through the Play Console.
- **iOS:** link to Apple's refund form. Apple decides, so we can't promise more.

**Recovering failed payments (the cheapest retention there is).**
- Billing failures cause 32% of Google Play cancellations (market.md §6).
- **Turn on:** Play's grace period and account hold, and Apple's Billing Grace Period. **UNVERIFIED:** current durations.
- **During a grace period,** the app keeps full access and shows a quiet "your store needs a payment update" line.

**Lifetime: no, not at launch.**
- Voice is a cost that recurs for as long as it is used. Replika retired its lifetime plan and upset its holders.
- **Revisit at month 6.** Possible shape: a text-only "Lifetime Pane" around $149.99, with plain voice included and full voice excluded, stated plainly.
- **Condition:** offer it only if measured p90 text cost stays under $1.50 a month. At the median $0.64 text cost, $149.99 pays for about 16 years.

---

## 9. Where we undercut Tolan, and where we don't

| What users feel | Tolan (PDF and market.md) | Slowglass growth proposal |
|---|---|---|
| Entry monthly | Lite $11.99 | **$9.99** (−17%) |
| Annual | Plus annual reportedly $199.99, up from $79.99 | **$59.99** Member, $149.99 Long Visits |
| Voice | Video and higher caps need Plus ($24.99) | **40 min in the base plan.** Long Visits $17.99 (−28% vs Plus). Plain voice after the cap |
| Caps | 250 messages a day, hard; $2.99 boost for 200 more | 7-day ink-well with ~100 a day on average and **no daily cap**. 8 grace turns. **No boosts** |
| Paywall timing | Before you meet your Tolan, after the bonding "reading" | **Price on the first screen.** Paywall after 7 days, beneath the first Letter |
| Trial | 24–72 h, converts to paid automatically | **7 days, no card,** nothing renews |
| Memory | "Forgetful and repetitive"; staff admitted it | **Visible, editable, never paywalled** |
| Price rises | Prices roughly doubled since 2025 | **Price Lock,** including what the plan includes |
| Platform | iOS only | iOS and Android on the same day |
| Family | Plans shared with up to 5 people | Household, ~60 days after launch |

**Where we deliberately don't undercut:** the $5.99/$39.99 clone price. It only holds for a text-only app, and the plan's margin depends on voice staying above cost.

---

## 10. Projected gross margin per persona

Personas and costs are from costs.md §7. Gross margin = (net − variable cost) / net, where net = price × 0.84 (15% store fee plus 1% RevenueCat). Text is capped by the proposed member pool ($0.10 a day, at most $3.04 a month of chat). Full-voice minutes are capped at the allowance, and anything above it is plain voice at $0.00085 a minute. Voice use per month: light 0, median 30, heavy 150, p95 300, p99 600.

### 10.1 Stack A (LiveKit + Flux + ElevenLabs Flash, $0.035/min)

| Plan | Net/mo | Light | Median | Heavy | p95 | p99 |
|---|---|---|---|---|---|---|
| Member monthly $9.99 (40 min) | $8.39 | 96% | **80%** | 62% | 43% | 37% |
| Member annual $59.99 (40 min) | $4.20 | 92% | **60%** | 25% | **−14%** | **−26%** |
| Member annual $69.99 (A/B) | $4.90 | 93% | 66% | 35% | 3% | −8% |
| Long Visits monthly $17.99 (120 min) | $15.11 | 98% | 89% | 61% | 51% | 47% |
| Long Visits annual $149.99 (120 min) | $10.50 | 97% | 84% | 44% | 29% | 24% |
| Household monthly $14.99 (2.5 people) | $12.59 | — | 67% | — | — | — |
| Household annual $119.99 (2.5 people) | $8.40 | — | 50% | — | — | — |

### 10.2 Stack H (on-device STT + relay Haiku + ElevenLabs Flash, $0.018/min)

| Plan | Light | Median | Heavy | p95 | p99 |
|---|---|---|---|---|---|
| Member monthly $9.99 | 96% | **86%** | 70% | 51% | 45% |
| Member annual $59.99 | 92% | **72%** | 41% | 3% | −10% |
| Member annual $69.99 (A/B) | 93% | 76% | 49% | 16% | 6% |
| Long Visits monthly $17.99 | 98% | 92% | 75% | 64% | 61% |
| Long Visits annual $149.99 | 97% | 89% | 64% | 48% | 43% |
| Household monthly / annual | — | 77% / 65% | — | — | — |

### 10.3 v1 at launch (text only, no voice yet)

Every Member plan has a margin of about **85% or more at the median** ($0.64 a month of cost against $4.20–8.39 net). The p99 member costs at most $3.43 a month with the pool cap, which is 18% margin on the $59.99 annual and 59% on monthly.

### 10.4 What the tables say

- **Monthly plans are healthy at every persona, on both stacks.**
- **The $59.99 annual is the one thin spot.**
  - On stack A it is 60% at the median and negative from p95 up. Those users are heavy voice and heavy text, and on annual plans they are probably under 5% of members (E).
  - **Worst case:** a member who empties both the text pool and the voice allowance every month costs $4.81 against $4.20 net on stack A (−15%), and $4.13 on H (+2%).
- **This is the growth bet:** accept a thin tail on the annual plan, in exchange for annual retention that is about 3.5× monthly.
- **If stack H fails its spike and voice ships on stack A,** move new members' annual price to $69.99 at the v1.1 launch. Existing members keep $59.99 under the Price Lock.

---

## 11. Projected conversion and retention

### 11.1 Assumptions (all E unless cited)

| Assumption | Conservative | Base | Stretch | Basis |
|---|---|---|---|---|
| Install → paid within year one | 3.5% | **6.0%** | 8.5% | AI apps typically get 8.5% download-to-trial × ~37% trial-to-paid, about 3.1% (RevenueCat). Here every install gets the preview, and the Letter paywall lands at a high point. costs.md used 8% |
| Annual share of new payers (two-button paywall) | 35% | **45%** | 55% | AI apps 24%; Health & Fitness 68% |
| Annual renewal at month 12 | 21% | **28%** | 34% | AI-app median 21.1%; all apps 28%; cheap annual plans 36% |
| Monthly survival | AI-app curve × 0.85 | AI-app curve: 100, 62, 48, 40, 34, 29, 25, 21, 18, 15, 13, 11% | × 1.15 | AI-app median 6.1% at 12 months; all apps 8% |
| Refunds | 4% | 4% | 4% | AI-app median 4.2% |
| Active free-user months per install, year one | 0.45 | 0.45 | 0.45 | — |
| Preview cost per install | $0.25 text, + 10 min of voice for 50% of installs | same | same | costs.md §7.4 |
| Paid users' cost | Median persona: $0.64 text only; $1.68 on stack A; $1.17 on stack H | same | same | costs.md §7.2 |

### 11.2 Results per 1,000 installs, year one, Member $9.99 / $59.99

| | Conservative | **Base** | Stretch |
|---|---|---|---|
| Payers (annual / monthly) | 35 (12 / 23) | **60 (27 / 33)** | 85 (47 / 38) |
| Net revenue | $1,268 | **$2,412** | $3,689 |
| Net revenue per install | $1.27 | **$2.41** | $3.69 |
| **Still paying at month 13, % of payers** | 12.8% | **18.0%** | 23.8% |
| Benchmark: blended AI-app mix | 8.9% | 8.9% | 8.9% |
| Payer gross margin, text only (v1) | 88% | 88% | 87% |
| Payer gross margin, stack A | 69% | 68% | 66% |
| Payer gross margin, stack H | 79% | 78% | 77% |
| After preview and free-tier costs, text only | 59% | 72% | 77% |
| After preview and free-tier costs, stack A | 27% | 45% | 52% |
| After preview and free-tier costs, stack H | 42% | 59% | 64% |

**At $69.99 annual,** assuming the same conversion: base net revenue is $2,630, or $2.63 per install. Payer margin is 71% on A and 80% on H. The A/B test shows whether the conversion really holds.

**What the base case claims:** about **2× the AI-app benchmark** for payers still paying at month 13 (18% against about 9%). It rests on four things:
- an annual share pushed up by the two-button paywall and the $5-a-month headline;
- cheaper annual plans retaining better;
- the reasons people stay that market.md §4 names: memory that holds, flat pricing, trust;
- pause, drop-to-free and the Price Lock bringing people back (20% of people who cancel a monthly plan come back).

The 2× is a target to measure, not a forecast.

**What must hold for the base case.**
- **Retention through the day-7 Letter.** At least 40% of installs are still active when the day-7 Letter arrives, and at least 15% of the people who see that paywall buy.
- **The free-to-payer ratio.** It stays under 10 active free users per payer. Each one adds $0.27 a month to the cost of each payer.

### 11.3 What to measure and test (growth loop)

1. **Annual price:** $59.99 vs $69.99. Measure conversions per paywall view, annual share and month-1 annual cancellations. **UNVERIFIED:** whether RevenueCat Experiments needs a paid plan. If it does, queue it for the founder (zero spend until then).
2. **Paywall layout:** two buttons vs monthly preselected.
3. **Preview Visit (v1.1):** the 10-minute taste on vs off. Measure the change in conversion against the $0.18–0.35 it costs per install.
4. **Free allowance:** 60 vs 80 messages a week. Measure the effect on conversion from free to paid in months 2–6.
5. **Guardrail metrics, watched every week:**
   - refund rate (alert above 5%);
   - full-voice minutes per member at p50 and p95;
   - the Sonnet escalation rate (about 23% of text cost);
   - the share of members hitting the text pool;
   - gross margin by plan and region.

---

## 12. Numbers for `relay/config/limits.ts`, and a new voice meter

`limits.ts` is owned by the orchestrator. These are **proposed diffs** for the founder and orchestrator to apply under SPEC-006 §7, not edits. Prices are in integer micro-dollars. One text turn costs about 940 micros all in (costs.md §3.2).

### 12.1 Text pools

```ts
tiers: {
  probation: { capMicros: 30_000,  ratePerDayMicros: 30_000 },  // unchanged
  preview:   { capMicros: 300_000, ratePerDayMicros: 100_000 }, // NEW: InstallDO age < 7 d, or until the first Letter if the paywall was deferred (§5.2)
  free:      { capMicros: 60_000,  ratePerDayMicros: 8_600 },   // was 100_000/100_000 (≈106 turns a day). Now ≈60 turns a week; the cap is one week of ink, so a bad day can use more
  member:    { capMicros: 700_000, ratePerDayMicros: 100_000 }, // was 300_000/300_000. ≈106 turns a day on average, 7-day well, at most $3.04 a month of chat (covers p95 text, $2.85)
},
safety: { capMicros: 1_000_000, ratePerDayMicros: 1_000_000, maxTurnsPerDay: 200 }, // unchanged
graceTurns: 8,            // unchanged (SG-LIMIT-005); also used by free (≈13% of a week's ink)
minStepMicros: 50,        // unchanged
stepHoldCapMicros: 10_000,// unchanged
coldStartMicros: 3_000,   // unchanged (bounds preview farming with SG-LIMIT-030)
```

**Why these numbers:**
- **The current member pool is too generous.** At $0.30 a day it allows $9.12 a month, more than a $9.99 member's $8.39 net. The current free pool, at $0.10 a day, allows about 106 turns a day, 12× the free allowance shown on the Door.
- **Pools are priced in dollars, not turns.** A model price change moves the turn count automatically and protects the margin. The ink-well should draw the pool, not a message count.
- **Background jobs are not charged to the pool:** the Sunday Letter, extraction, proactive drafts and consolidation. They are scheduled work, about $0.19–0.38 a month per user, and nobody should lose chat because a Letter was written.
- **Long Visits and Household use the member text pool,** per person for Household.
- **Prerequisite:** the relay must learn the tier from a verified entitlement, such as a RevenueCat webhook or receipt keyed by the anonymous app user ID, never from a field the device sends. The gift code store needs the same. **Open item** for W5, needing a spec and a privacy-inventory entry.

### 12.2 New voice meter (proposed `relay/config/voice.ts`, needs a Visits metering spec)

```ts
export const VOICE_LIMITS = {
  fullVoiceMinutesPerMonth: { probation: 0, preview: 10 /* once */, free: 0, member: 40, longVisits: 120, householdPerPerson: 30 },
  rolloverMaxMinutes:        { member: 40, longVisits: 120, householdPerPerson: 30 }, // one month, up to +1× allowance
  quietPauseMs: 20_000,                         // the clock stops after 20 s of silence on both sides
  capGraceMs: 3 * 60_000,                       // finish the Visit naturally; wind-down note on
  warnAtRemainingMs: [10 * 60_000, 2 * 60_000], // visual only
  regionalScaleByPriceTier: { T1: 1.0, T2: 0.85, T3: 0.55, T4: 0.35 }, // rounded to 5 min
  costBackstopMicrosPerMinute: { A: 35_000, H: 18_000 }, // relay-side backstop
  backstopHeadroom: 1.5,                        // backstop = allowance × per-minute × 1.5; errs toward the user
  plainVoice: { member: 'fair-use', free: 'draws-text-pool' },
  crisisExempt: true,                           // crisis-evidenced voice turns never count and are never cut (cf. SG-LIMIT-014)
} as const;
```

**How minutes are counted and enforced:**
- Minutes are counted on the device for display. The relay enforces the cost backstop, because it sees every turn and every TTS request on stack H.
- When the device count and the relay count disagree, the user wins.
- On stack A the minutes would be enforced on the LiveKit agent worker. That is one more reason to prefer stack H.

---

## 13. Risks

| # | Risk | Size | Mitigation |
|---|---|---|---|
| 1 | **The $59.99 annual is thin on stack A:** 60% at the median, negative from p95 up | High if voice ships on A | Stack H spike before v1.1. Move new members to $69.99 if A ships. The member pool caps text at $3.04 a month. Plain voice after the cap costs about nothing |
| 2 | **The Price Lock pins cheap cohorts** (price *and* contents) if vendor prices rise | Medium | The lever is an eval-gated stack swap: H, lean TTS, cheaper TTS vendors. Never shrinking plans. A change to Hollis's voice gets the Same Friend Pledge's 14 days' notice |
| 3 | **A no-card preview converts below card-required trials** | Medium | The Letter paywall lands at a high point, the Sitting proves memory on day 0, and a free tier people enjoy feeds later conversions. The conservative case (3.5%) still makes 59% contribution margin on text, but only 27% on stack A |
| 4 | **Free-tier and preview costs grow faster than payers** | Medium | Free is $0.27 per active month. Alert if there are more than 10 active free users per payer. The preview Visit is an experiment, not a promise |
| 5 | **Plain voice disappoints** (system voices, Android on-device STT quality) and cheapens Hollis | Medium | Users choose it; it is never forced. Label it honestly. Test open-weight on-device TTS such as Kokoro (UNVERIFIED speed on RefDevice-A) |
| 6 | **Everyday chat moves to Sonnet after evals** (median text cost up 8×) | Low/High | Keep Haiku gated by evals. The dollar-priced pool caps the damage automatically |
| 7 | **Apple proceeds pass $1M a year** and the first-year fee becomes 30% | Later | Budget a blended ~25% fee on Apple beyond that. Margins at the median stay above 70% on the monthly plan |
| 8 | **EU VAT** cuts net by 17–20% | Known | Accept it in T1 Europe; voice minutes are unaffected |
| 9 | **Store mechanics are unverified:** returning at the locked price, Play family sharing, gifting rules, pause and grace lengths, Experiments pricing | Medium | Verify each against Apple, Google and RevenueCat docs before building. The fallbacks are in §6 and §8 |
| 10 | **Minutes that scale by region feel unfair** | Low | Publish the table. Text, memory and plain voice are identical everywhere |
| 11 | **The idle notice and no save-offers lower revenue** | Low, deliberate | It is a trust feature for buyers aged 35–60. It reduces refunds, chargebacks and store complaints |
| 12 | **AI-app retention is poor across the board;** the base case assumes 2× the benchmark | Medium | Treat it as a target. If month-13 retention comes in under 12%, revisit the annual price and voice allowance before changing anything else |

---

## 14. Decisions for the founder

1. **Annual price:** **$59.99**, with an A/B arm at $69.99 (recommended), or keep **$79.99**.
2. **Paywall layout:** two equal buttons with nothing preselected (recommended), or the concept's monthly preselected.
3. **Member with Long Visits:** **$17.99 / $149.99, 120 min**, at v1.1, instead of the concept's $19.99 with 150 min.
4. **Plain voice after the cap,** and for free users: yes or no.
5. **Household** at about launch + 60 days: $14.99 / $119.99.
6. **The Price Lock extends to plan contents:** minutes and features never shrink.
7. **Idle notice** for paying members inactive for 30 days: yes or no.
8. **No lifetime plan at launch;** revisit a text-only lifetime at month 6.
9. **Accept the `limits.ts` diff** in §12.1 and commission a Visits metering spec for §12.2.
10. **Paid tooling for price tests,** if RevenueCat Experiments needs a paid plan. This is queued, not spent.

If the annual price changes, the Door copy changes with it: today it says "$9.99/mo or $79.99/yr". It must go through the hollis-voice and ux-copy review before it ships.

---

## Sources

- Cost inputs and vendor price pages (accessed 2026-12-07): `C:\tmp\slowglass-pricing\costs.md` §10.
- Market, competitor prices, store rules and RevenueCat SOSA 2026 benchmarks (accessed 2026-12-07): `C:\tmp\slowglass-pricing\market.md`, Sources.
- Tolan teardown: `C:\tmp\tolan-pdf\tolan.txt`.
- Repo:
  - `docs/PLAN.md` (amendments A1–A12, Billing)
  - `docs/research/02-concept-slowglass.md` (Plain Talk, preview, paywall, Monetization)
  - `docs/research/07-gamification-keeping.md` §5
  - `docs/research/04-launch-readiness.md` §3
  - `relay/config/limits.ts`
  - `docs/specs/006-admission-leases-session-grace.md` (SG-LIMIT-005, -006, -007, -011, -012, -014, -030)
- Model: `C:\tmp\slowglass-pricing\proposal_growth_model.py`, which writes `proposal-growth-out.json`.
