# Slowglass pricing proposal: margin-first

Date: 2026-12-07. Status: proposal for the founder. Nothing here is built and no limit is changed.

> **Scope note.** The request relayed with this workflow asks for a more colourful, casual UI. This step was set up as pricing work instead. I wrote the pricing proposal because it only writes to `C:\tmp`. No UI work was done. The colour refresh needs its own step, starting with a spec under `docs/specs/`.

**Inputs:**
- `costs.md` and `model.py`: unit costs, from published price pages read 2026-12-07.
- `market.md`: competitors, store rules and retention benchmarks.
- The Tolan teardown PDF.
- `relay/config/limits.ts`, SPEC-006, 06 §5.3, 02 §Monetization and 07 §5.

**Model:** `C:\tmp\slowglass-pricing\scripts\margin.py`, with its output in `margin-out.json`. **(E)** marks an estimate. Copy lines are DRAFTS for the staff writer (plain register, spoken by "the house"; hollis-voice rules applied).

---

## 0. The angle in one paragraph

Text costs almost nothing: about $0.001 a turn on Haiku 5.5. Live voice costs about $0.035 a minute on the plan-of-record stack. So the margin-first design is:

- **Every cost lever is capped where the money comes in.** Each subscription carries a bounded worst case.
- **The text pool is cost-denominated and per subscription,** not per phone.
- **Premium voice is a visible allowance in plain minutes.** It refills continuously and is checked when a Visit starts, never mid-sentence.
- **Past the allowance, the conversation never stops.** It carries on in writing, or read aloud by the phone's own voice. That voice is free, on-device and costs us about nothing.

With these caps, the most expensive possible Member stays profitable on every SKU. That includes someone who maxes every meter every month. It also holds if voice vendor prices double. Only one case breaks even, and only roughly: an annual cap-maxer when *all* vendor prices double at once.

**Rule for future changes.** Allowances may only go **up** for existing members (Price Lock). So launch with conservative allowances and raise them once real usage data or the cheaper voice stack (H) arrives.

---

## 1. Tiers and prices (US, before tax)

| Tier | Monthly | Annual | When | What it adds |
|---|---|---|---|---|
| **Free, forever** | $0 | — | v1 | See §2 |
| **Member** | **$9.99** | **$79.99** (about $6.67 a month) | v1 | Fair-use writing (about 1,500 letters a month). Proactive notes (0–2 a day, user-set). "Hollis noticed" and Week Dial insights. The full Sunday Letter. Table Talk and Visit Brief. The quarterly Almanac objects. From v1.1, **30 minutes of Visit time a month**. |
| **Member + Visits** | **$19.99** | **$159.99** (about $13.33 a month) | v1.1, launched with voice | Everything in Member, plus **120 minutes of Visit time a month**. Video Visits (v1.2) are not promised until they are costed. |
| **One-time objects and styles** | $1.99–4.99 | — | as planned | Owned forever. No currency. Never placed in Cabinet drawers. Pure margin after the 15% store fee. |
| **Lifetime** | **not offered** | — | — | See §1.1 |

### Why these numbers
- **Member stays at the placeholder.** $9.99 is under Tolan Lite ($11.99) and matches the stated willingness to pay of people 55+ (about $9). $79.99 a year sits inside the $70–100 band for companion and wellness apps.
- **Member annual still keeps 49% margin for the worst cap-maxer** on stack A. Pricing higher would buy margin we don't need and cost trust we do need.
- **Member + Visits sits in the voice band.** It is under Tolan Plus ($24.99) and Duolingo Max ($29.99), and next to ChatGPT Plus ($20).
- **The 120 minutes is cut from 02's 150 on purpose.** At 150 the annual worst case on stack A falls below 40%. If stack H wins the voice spike, raise it to about 200 (a raise is Price-Lock safe).

### 1.1 No lifetime plan
- **Costs recur.** Text costs $0.34–1.71 a month for every member, every month, and voice is paid per use. A $89.99 lifetime (the teardown clone's price) covers a median text member for about 11 years. It covers a heavy one for about 3.5 years, at today's prices, and only with no voice.
- **It has gone wrong before.** Replika retired its lifetime plan, and lifetime holders still say they feel betrayed (market.md §3).
- **Annual plus the Price Lock already gives what lifetime buyers want:** a price that never rises.
- **Revisit after 12 months of data,** text-only and labelled as text-only. No "founding" or time-limited framing, because that is FOMO.

---

## 2. Free forever (never metered beyond the ink-well, never paywalled)

**Never metered at all:**
- Hollis, the Glasshouse and all of Keeping: rings, plants, Cabinet, Almanac, Winter Rest.
- **All memory.** Field Notes, Amend, Strike, Press, Forget, receipts, search.
- Life Chapters, including the GLP-1 shot log, site rotation, Supply Crate and alerts.
- The culture and taste log.
- **Crisis help.** The card, 988/741741/911, and relay crisis turns on the safety bucket. It works offline and on every tier.
- Export, Keepsake and Spare Key backup, erase.
- **Read-aloud and dictation**, using the phone's own on-device voice and speech recognition. This is an accessibility feature, so it is never paywalled. Spoken letters count as ordinary letters.

**Metered by the ink-well:**
- **Writing to Hollis:** about **60 letters a week** on the meter, refilling continuously. A rough day can draw up to about 40 at once.
- **The Sunday Letter:** the short version, written on Haiku. Its free section always arrives in full.

Cost: an active free user costs about **$0.27 a month** (costs.md §7.4).

---

## 3. How voice is packaged and capped

### 3.1 Two voices, clearly different
| | **Visit time** (metered) | **Read aloud** (free) |
|---|---|---|
| What it is | A live Visit in Hollis's own voice (cascaded stack: server or on-device speech recognition, Haiku through the relay, a premium TTS voice) | Hollis's letters spoken by the phone's own voice; the user dictates with on-device speech recognition |
| Who speaks | Hollis | "The house" reads his letters. It is presented as the phone reading, not as Hollis, so the Same Friend Pledge is not stretched. |
| Cost to us | $0.035/min on stack A, $0.018/min on stack H | About $0.001/min: it is just text turns |
| Limit | The Visit-time meter | Counts as ordinary letters (fair use for Members, the ink-well for Free) |

### 3.2 The Visit-time meter
- **The unit is plain minutes. Never credits, never tokens.** Kindroid's 400 credits per minute is the anti-pattern.
- **It refills continuously,** like the ink-well:
  - **Member:** about 1 minute a day, holding up to 30.
  - **Member + Visits:** about 4 minutes a day, holding up to 120.
  - There is no reset day and no "use it or lose it" cliff. Over a subscription the long-run average can't exceed the refill rate. A new subscriber starts with a full meter, so the worst single month is about double; that is bounded and repaid.
- **Checked only when a Visit starts** (the same rule as session admission, SG-LIMIT-005/007). A Visit needs at least 1 minute on the meter to start.
- **Shown before the Visit,** never as a countdown during it.
  - When less than 10 minutes are left, the Visit's start card says so. DRAFT: *"About 8 minutes of Visit time. Writing is always open."*
- **Crisis is never metered.** If relay crisis evidence appears during a Visit, the Visit carries on and its cost moves to the safety bucket. The crisis card shows as usual.

### 3.3 What happens at the cap: soft landing, never mid-sentence
1. **The meter reaches zero during a Visit.** The relay sets the existing `session_wind_down` note on the next reply. Hollis finishes the reply he is speaking and closes within one or two more replies. A **grace of up to 3 minutes** covers this; it is bounded and repaid from the next refill.
2. **The Visit ends only at a turn boundary,** after Hollis's audio has finished. TTS playback is never cut and a sentence is never truncated. Whatever the user was saying is kept in the Pane as a transcript.
3. **The Pane opens with two choices:** *Carry on in writing* and *Read his letters aloud*. DRAFT (plain, the house): *"That's the Visit time for now. More comes in each day. You can carry on in writing."*
4. **Member + Visits is mentioned only on Member's end-of-time card,** and only as one dismissible line from the house:
   - It appears at most once per refill cycle.
   - It never comes from Hollis and never appears during a Visit.
   - It is never shown during Winter Rest, a Turnabout Day or a crisis window.
   - DRAFT: *"Member + Visits includes about four times the Visit time. $19.99 a month."*

---

## 4. Preview and trial

- **7-day full-membership preview with no card.** It is an app-managed entitlement keyed to first registration (06 §5.3), and reinstall resets are blocked. There is no store trial, so nothing can convert silently and no forgotten-trial charges are possible.
- **Includes one 10-minute Visit** (v1.1+). It is **offered from day 2, not day 0**:
  - 40–55% of trial decisions happen on day 0 (RevenueCat), so this spends voice only on people who come back.
  - Cost: about $0.35 per Visit taken. With about half of installs taking it (E), the preview costs **$0.42 per install**, or about **$5.25 per payer** at 8% conversion.
- **Text in the preview** draws on a new `preview` pool (§9), sized like Member use. That costs about $0.25 per install.
- **The Sitting** (15 Sonnet turns, $0.10) stays a fixed one-off allowance.

## 5. Where the paywall sits

1. **The Door (Plain Talk):** the brass price plate shows before any emotional hook, and the billed amount is the largest figure. This is the opposite of Tolan, whose paywall arrives right before you meet the character. DRAFT: *"Membership: $9.99 a month or $79.99 a year. Cancel from Settings in two taps."*
2. **Day 7, beneath the first Sunday Letter:** a neutral card from "the house", never from Hollis.
   - **Monthly is selected by default,** matching the Door.
   - **The annual price is shown in plain numbers:** "$79.99 a year (about $6.67 a month)". No strike-through prices, no countdowns, no default-on toggles.
3. **Nowhere else, except two places:** the Visit-time page and the Member end-of-time card (§3.3).
   - The paywall is never opened from a Keeping screen.
   - It is suppressed during Winter Rest, Turnabout Days and crisis windows (07 §5).
   - Banned in paywall and cancel copy: lose, forget, your progress, Hollis will miss, streak, unlock, upgrade now, limited, last chance.

## 6. Family and gift

- **Apple Family Sharing: OFF on every SKU.** Once it is turned on for a subscription it cannot be turned off (Apple; UNVERIFIED for 2026 wording). It would let one $9.99 subscription serve up to 6 people, each with their own Hollis and their own costs. Worst case on annual Member: about 6 × $2.86 = $17 a month of cost against $5.60 of net revenue.
- **Household (later, not at launch):** up to 3 people, each with their own Hollis and notebook.
  - **Price:** $17.99 a month or $159.99 a year.
  - **Pools:** text pools per person, plus **one shared 60-minute Visit-time meter**.
  - **Margin:** 52% worst case on monthly and 35% on annual (stack A); about 70–79% for a typical household (E).
  - **Ship it only after** the multi-person isolation and consent design has a spec. Tolan's 5-person sharing shows the demand.
- **Gifts (v1.1+): non-renewing "gift of 3 months" ($29.99) and "gift of a year" ($79.99).**
  - Apple guideline 3.1.1 allows gifting of IAP-eligible items, refundable only to the buyer. Play has prepaid plans. Both need checking against current store terms (UNVERIFIED).
  - **Margin:** the same as the matching paid period. Gifts do not auto-renew, so there is no billing trap for the recipient.
  - **Needs:** a redemption code service, which is server state (a code hash and a used flag, no content). That needs a spec and a privacy-inventory row.
  - **The Mother's Day push** in the plan depends on this.

## 7. Regional pricing (bands, not 175 storefronts)

| Band | Examples (E) | Member | Member annual | Member Visit time | Member + Visits | Margin, median / worst (A) |
|---|---|---|---|---|---|---|
| **Full** | US, CA, UK, EEA, AU, NZ, JP, CH, Nordics | $9.99 | $79.99 | 30 min | $19.99 / $159.99 | 80% / 66% monthly, 70% / 49% annual |
| **Mid (0.7×)** | PL, CZ, PT, GR, MX, BR, CL, KR | $6.99 | $55.99 | 15 min | full-band price | 80% / 60% monthly, 70% / 40% annual |
| **Low (0.5×)** | IN, ID, PH, VN, TR, EG | $4.99 | $39.99 | **0 min** (read-aloud only) | full-band price | 85% / 57% monthly, 77% / 35% annual |

**Rules:**
- **The voice floor.** Never offer premium Visit time anywhere if the allowance would cost more than 30% of net. Member + Visits is never discounted below the full-band price, because live voice is a hard per-minute cost.
- **The same price on both stores** within a band. Finch's top complaint is different prices on Android and iOS.
- **VAT markets.** In the EEA and UK the list price includes VAT (17–20% less net). Price there so that the ex-VAT amount is at least the US net equivalent (for example about €10.99 or £9.99; the exchange rates are UNVERIFIED).
- **Watch refunds.** Refunds run at 7.7% in India and South-East Asia against 3.4% in North America (RevenueCat).

## 8. Price Lock, cancel and pause

### Price Lock
- **The promise:** the price you joined at never rises while you stay subscribed, nor if you come back within 6 months (02).
- **The lock also covers what's included,** in plain units: Visit-time minutes, and a fair-use floor of **at least 1,500 letters a month**. Allowances can only go up for existing members.
- **Price changes apply to new subscribers only.** That avoids Apple's consent flow (always required in AT and DE) and Play's opt-in notice entirely.
- **What it costs us:** margin risk sits in the locked cohort if vendor prices rise. It is bounded in §10, and the lever is changing the stack, not the price. A change to Hollis's voice still follows the Same Friend Pledge: 14 days' notice and 90 days on the old version.

### Cancel
- **Settings has a Cancel link.** It deep-links in one tap to the store's own subscription page, where the store confirms (two taps in total, as the Door says).
- **The paywall says this up front.**
- **The cancel screen states, in plain words, what stays.** DRAFT: *"Every ring, plant, note and keepsake stays. Writing goes back to the ink-well."*

### Pause
- **On Android:** Google Play's native pause (the store sets the length; UNVERIFIED for 2026).
- **On iOS:** drop to Free. Everything is kept, and the Price Lock comes back on return within 6 months.
- **Winter Rest** is free on every tier and is never a paid freeze.
- **Paused or dropped members** cost only the free-tier rate (≤ $0.27 a month).

### Store reminders and refunds
- **Reminders:** California ARL reminders before annual renewal, plus a plain notice before any renewal over $50.
- **Refunds:** a plain link to each store's refund page.

---

## 9. Numbers `relay/config/limits.ts` would need (proposed diff for O; every value PROPOSED)

```ts
const MIN_MS = 60_000;

tiers: {
  probation: { capMicros: 30_000,  ratePerDayMicros: 30_000 },  // unchanged
  free:      { capMicros: 50_000,  ratePerDayMicros: 30_000 },  // was $0.10/day. Abuse ceiling ≈ $0.91/mo; the product limit is the ink-well
  preview:   { capMicros: 100_000, ratePerDayMicros: 60_000 },  // NEW tier: 7-day preview ≈ Member use (~$0.25 per install)
  member:    { capMicros: 200_000, ratePerDayMicros: 50_000 },  // was $0.30/day = $9.12/mo, more than $8.39 net. $0.05/day ≈ 1,500 letters/mo incl. Letter + extraction
},
// NEW product meter (06 §5.3 INK_RATE / INK_CAP), Free only, checked at session start
ink: { capMicros: 32_000, ratePerDayMicros: 7_000 },            // ≈ 60 letters a week; ≈ 40 on one rough day (chat turn ≈ $0.0008 ex-L2)
// NEW Visit-time meter, in milliseconds of Visit, checked at Visit start
voice: {
  member: { capMs: 30 * MIN_MS,  ratePerDayMs: 1 * MIN_MS },    // ≈ 30 min a month
  visits: { capMs: 120 * MIN_MS, ratePerDayMs: 4 * MIN_MS },    // ≈ 120 min a month
  previewTasteMs: 10 * MIN_MS,                                  // one Visit in the preview
  previewTasteAfterMs: DAY_MS,                                  // offered from day 2
  minStartMs: 1 * MIN_MS,                                       // needed on the meter to start a Visit
  graceMs: 3 * MIN_MS,                                          // wind-down past zero; repaid by refill
},
// Household: pools follow the subscription, not the phone
household: { maxInstalls: 2, memberPoolSplit: 'even' },         // was HOUSEHOLD_MAX 3 with a full pool per install
safety: { capMicros: 1_000_000, ratePerDayMicros: 1_000_000, maxTurnsPerDay: 200 }, // unchanged; never tied to price
```

**Also needed:**
1. **Prices in `relay/config/models.ts` caps.** SPEC-006 notes that no model has a `price` yet, so every pool is meaningless until one is set. The published rates per MTok:
   - Haiku 5.5: input 0.10, output 0.50, cache read 0.01, 5-minute write 0.125, 1-hour write 0.20.
   - Sonnet 5.5: input 2, output 10, cache read 0.10, 5-minute write 2.50, 1-hour write 4.
2. **The Visit-time meter lives in HouseholdDO,** one per subscription: a Visit start is rare, so one extra DO call per Visit is acceptable. The text pool stays in InstallDO, with its member rate divided by the household's install count, carried in the install token's tier claim.
3. **SPEC-007 spend breaker.** Set its daily level at about 1.5× the trailing 7-day mean spend, and alert at 1.2×.
4. **Specs.** The `RelayLimits` interface changes (new `preview`, `ink`, `voice` and `household` fields). It is O-owned, so this needs a SPEC-006/007 amendment and a voice spec.

---

## 10. Projected gross margin per persona

Margin = (net − variable cost) / net. Net = price × 0.84 (15% store fee and 1% RevenueCat). Personas are from costs.md §7:

| Persona | Turns a day | Voice minutes a month |
|---|---|---|
| Light | 5 | 0 |
| Median | 15 | 30 |
| Heavy | 50 | 150 |
| p95 | 100 | 300 |
| p99 | 200 | 600 |

Text is capped by the member pool and premium voice by the meter. Minutes beyond the meter become read-aloud, which costs as text inside the pool. "Worst" means every meter maxed every month, plus the grace.

### v1.1 with voice, stack A (LiveKit + Flux + ElevenLabs Flash + Haiku, $0.035/min)

| Plan | Net per month | Light | Median | Heavy | p95 | p99 | **Worst** | Worst cost per month |
|---|---|---|---|---|---|---|---|---|
| Member $9.99/mo | $8.39 | 96% | 80% | 65% | 65% | 65% | **66%** | $2.86 |
| Member $79.99/yr | $5.60 | 94% | 70% | 48% | 48% | 48% | **49%** | $2.86 |
| Member + Visits $19.99/mo | $16.79 | 98% | 90% | 64% | 64% | 64% | **64%** | $5.98 |
| Member + Visits $159.99/yr | $11.20 | 97% | 85% | 46% | 46% | 46% | **47%** | $5.98 |

### Stack H (on-device speech recognition, Haiku through the relay, ElevenLabs Flash, $0.018/min)

| Plan | Light | Median | Heavy to p99 | Worst |
|---|---|---|---|---|
| Member monthly | 96% | 86% | 72% | 73% |
| Member annual | 94% | 79% | 58% | 59% |
| Member + Visits monthly | 98% | 93% | 77% | 77% |
| Member + Visits annual | 97% | 90% | 65% | 65% |

### v1 (text only, before voice ships)

| Persona | Member monthly | Member annual |
|---|---|---|
| Light | 96% | 94% |
| Median | 92% | 89% |
| Heavy | 80% | 70% |
| Worst | 80% | 69% |

### Blended
Assumed mix (E): personas 40% light, 40% median, 15% heavy, 5% p95 and above; 85% Member and 15% Member + Visits; plans 55% monthly and 45% annual. That gives about **80% blended gross margin on stack A and 85% on stack H**.

### Shock tests (the "cannot lose money" claim)

**Voice vendor prices double, with the text pool holding its dollar ceiling:**

| Plan | Worst-case margin |
|---|---|
| Member monthly | 52% |
| Member annual | 29% |
| Member + Visits monthly | 39% |
| Member + Visits annual | 9% |

All stay positive.

**Text and voice prices both double, keeping the 1,500-letter floor:**
- Member annual worst is about −2%: break-even, and only for cap-maxers on annual.
- Monthly stays at 32% or above.
- The lever is the voice stack (H halves the cost of a minute), never the locked price.

**Apple above $1M a year of proceeds** (30% fee in a subscriber's first year):
- Member monthly: median 76%, worst 58%.
- Member annual, year one: worst about 38%.

**Not covered by any price: the safety bucket.** It allows up to $1 a day (about $30 a month) of crisis spend per install. Its expected cost is about $0, and it is bounded by relay-only evidence and 200 turns a day. It is deliberately never tied to revenue.

---

## 11. Projected conversion and retention (all assumptions E unless cited)

| Assumption | Value | Basis |
|---|---|---|
| Install → finishes the Sitting | 60% | (E) |
| Install → paid by day 7–10 | **8%** (range 5–12%) | The plan's target. No-card previews convert below opt-in card trials (RevenueCat's 37–47% is trial starters, not installs). |
| Plan mix | 55% monthly, 45% annual | Between AI apps (60% monthly) and Health & Fitness (68% annual); the older audience leans annual. |
| Member + Visits share of payers (v1.1+) | 15% | (E) |
| Monthly retention | about 81% a month, so 8% still paying at month 12 and **4.85 paid months** in year one | RevenueCat: monthly year-one retention 8%; AI apps 6.1% |
| Annual renewal | 24% | Between AI apps (21.1%) and all apps (28%); cheaper annual plans retain better (36% at low prices) |
| Annual refunds | 4.2% | RevenueCat, AI apps |
| Annual payers' activity | 75% of median cost | (E): annual payers go dormant |
| Free actives per payer | 4, active half the year | (E) |

**Year-one economics per payer** (stack A, voice live):

| Item | Amount |
|---|---|
| Monthly payer gross profit, year one | $32.53 |
| Annual payer gross profit, year one | $49.25 |
| **Blended gross profit per payer** | **$40.05**, against a RevenueCat AI-app median year-one value of $30.16 in gross revenue |
| Free-tier cost carried per payer | −$6.48 |
| Preview cost per payer (at 8%) | −$5.25 |
| **Contribution per payer, year one** | **≈ $28** |
| **Contribution per install** | **≈ $2.27** at 8% conversion ($1.26 at 5%, $3.61 at 12%) |

**What this means:**
- Paid acquisition is affordable only below about $2 per install at the base case. Organic and character-led content (the Tolan lesson) has to carry growth.
- The plan's kill criterion (under 2% clicking a $9.99 pre-order) stays the right early signal.
- Contribution rises with the annual share and with stack H. It does not rise with a higher monthly price, which would cost conversion among the 55+ audience.

---

## 12. Risks

1. **One subscription can serve several people.**
   - Today `HOUSEHOLD_MAX` is 3, with a full member pool per install. One $79.99 subscription across 3 phones could cost up to about $8.60 a month against $5.60 of net.
   - Fix (§9): Visit time per subscription, the text pool split across installs, and a household of at most 2 phones.
   - **Family Sharing must stay off.**
2. **A model swap is the biggest text risk.**
   - If evals move everyday chat to Sonnet, median text cost goes up 8× (costs.md §7.3).
   - The dollar-denominated pool would then shrink the letters a member gets, which collides with the 1,500-letter floor in the Price Lock.
   - **Make cost per member-day an eval gate** for any route swap.
3. **Voice stack not chosen.** Allowances are set on stack A, the expensive case. If stack H passes the latency and barge-in spike, raise the minutes (allowed under the Lock). If neither passes, 30 and 120 minutes still hold.
4. **The Price Lock makes cuts impossible.** That is why launch allowances are conservative. The risk is that 30 minutes feels stingy (ChatGPT's daily cap drew "almost useless" complaints). Free read-aloud and the Visits tier are the answer. Measure complaints in the first 60 days.
5. **No-card preview converts below a hard paywall** (about 5× lower, RevenueCat). The trade is deliberate: trust is the product against Replika and Tolan. Mitigation: the Door price, the day-7 Letter moment, and the A/B of $69.99 vs $79.99 annual in the first 60 days.
6. **Crisis-word gaming.** Someone could trigger relay crisis evidence to get exempt turns. These turns are bounded at $1 a day and 200 turns, use the crisis persona, and are never refused. Monitor anonymous TallyDO counts. This must **never** be fixed with a paywall.
7. **Gifts and Household need server state** (code redemption, member isolation). Each needs a spec and a privacy review before launch. Neither is in v1.
8. **Regional arbitrage and refunds.** Store regions are tied to the store account, so arbitrage risk is low. Refunds are higher in the Low band, so watch refund rates per band.
9. **Store terms drift.** Pause lengths, gifting rules, Family Sharing irreversibility and Play's US fee (15% since 2026-06-30) are as read on 2026-12-07 and partly UNVERIFIED. Re-check before store setup.
10. **Estimates everywhere.** Personas, talk-share per minute, conversion and retention are all (E). Re-run `margin.py` after the closed test (build #1) with measured turns per day, minutes per Visit and cost per turn from settlement receipts.

---

## 13. Decisions for the founder

1. **Member $9.99 a month and $79.99 a year unchanged.** v1.1 adds 30 minutes of Visit time a month.
2. **Member + Visits at $19.99 a month and $159.99 a year,** with 120 minutes. This is down from 150 in 02.
3. **No lifetime plan at launch.**
4. **Free read-aloud and dictation on every tier** as the soft landing past Visit time.
5. **Preview Visit:** one 10-minute Visit, from day 2.
6. **Family Sharing off.** Household later at $17.99 a month or $159.99 a year with shared Visit time. Gifts from v1.1.
7. **Three regional bands** (1.0×, 0.7×, 0.5×), with the voice floor rule.
8. **The `limits.ts` diff in §9,** including the member pool cut from $0.30 to $0.05 a day and the household change.
9. **Price Lock wording** that also locks the included units: the Visit minutes and a 1,500-letter fair-use floor.
