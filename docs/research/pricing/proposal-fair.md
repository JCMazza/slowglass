# Slowglass pricing proposal: fairness first

Prepared 2026-12-07. **(E)** marks an estimate. Unit costs come from `costs.md` and market facts from `market.md`, both read from public pages on 2026-12-07. No paid calls were made. The new margin and cohort numbers come from `fair_model.py` (output in `fair-out.json`) and `fair_regional.py`, all in `C:\tmp\slowglass-pricing\`.

> **Scope note.** The request that started this run asked for a more colourful, casual UI. This document is pricing work that the workflow script assigned instead. It makes no UI changes. The colour work still needs its own step, with a spec under `docs/specs/` first.

---

## 0. The idea in one paragraph

**The idea:** one membership, priced inside the band people already accept ($9.99/mo or $79.99/yr). Prices are shown before you meet Hollis. Three things are never paywalled: memory, crisis help and Keeping. Voice is sold in plain minutes, never credits. When you run out of minutes, Hollis keeps talking in a plain on-device voice instead of stopping. Prices are locked for as long as you stay, and if the price ever drops, you get the lower price too. Cancelling takes two taps, and an inactive subscriber gets a nudge to pause or cancel.

**How it stays sustainable:** text costs almost nothing, about $0.001 a turn. The only thing that can sink the margin is premium voice, so that is the only thing capped tightly. Everything else gets a generous fair-use limit.

---

## 1. Tiers and prices (US; see §8 for other regions)

| Plan | Price | What you get | When |
|---|---|---|---|
| **Free, forever** | $0 | See §2 | v1 |
| **Member** | **$9.99/mo or $79.99/yr** (the annual plan works out at $6.67/mo, about 33% off) | Everything in Free, plus:<br>• Fair-use chat (about 1,600 messages a month; the meter only shows near the limit)<br>• Proactive notes (0–2 a day, you choose)<br>• The full Sunday Letter<br>• "Hollis noticed" and Week Dial insights<br>• Table Talk, Visit Brief, Step-Off<br>• The quarterly Almanac drop<br>• **Visits: 30 minutes a month in Hollis's full voice** (rising to **60** if stack H passes its spike, §4.4), then the plain voice for as long as you like | v1 (voice from v1.1) |
| **Member + Visits** | **$19.99/mo or $179.99/yr** | Everything in Member, but **90 full-voice minutes** (rising to **180** with stack H). Video Visits when they ship (v1.2) | v1.1 |
| **Gift** (no auto-renew) | 3 months $24.99 · 6 months $44.99 · 12 months $79.99 | A Member plan for someone else. It ends on its own date and never charges the person who receives it | v1.1 |
| **Household** (annual only) | $149.99/yr, up to 6 people | Member for each person, with 20 full-voice minutes each. Each person keeps their own Hollis and their own memory, and nothing is shared | v1.2, only if it can work the same way on both stores (§7) |
| **Lifetime** | **Not offered at launch** | See §1.2 | Decide at month 6 |
| One-time items | $1.99–4.99 objects · $4.99 glasshouse styles · about $49 printed Annual | Owned forever (Ownership Pledge). Never currency, never random, never engraved, never in Keeping drawers | as planned |

### 1.1 Why these prices

- **$9.99/$79.99 is the placeholder already shown on the Door, and it is fair by comparison.**
  - It is below Tolan Lite ($11.99) and well below Tolan Plus ($24.99) and Kindroid ($13.99–15.99 plus add-ons).
  - It matches c.ai+ and Finch ($9.99).
  - $79.99/yr sits inside the $70–100 band that covers Headspace and Finch ($69.99), Replika Pro ($69.99) and Nomi ($99.99).
  - People aged 55+ said they would pay about $9/mo for an AI conversation app (market §5, E).
- **The price can't be raised later, so it has to be sustainable at day one.** Under the Price Lock, a launch price is permanent for everyone who buys it.
  - $79.99 is the lowest annual price that still holds a 70% median margin on the plan-of-record voice stack (A) with 30 minutes fully used.
  - At $69.99 the same check gives 66% (costs §8.4).
  - So we don't launch at $69.99. We can still test it under the lowest-price promise (§9).
- **$19.99 for Visits** sits in the $15–25 voice band, below Tolan Plus and Duolingo Max. It only exists because premium voice really does cost about $0.035 a minute.

### 1.2 Why there is no lifetime plan at launch

- Voice is a cost that recurs every month. A lifetime plan that included voice would turn into a liability that grows with use.
- Replika retired its lifetime plan, and its holders felt cheated (market §3). Breaking a lifetime promise is the most unfair thing a companion app can do.
- **If we add one at month 6**, it would be the **Keeper's Key: $129.99 once, text only, with the scope written on the plate.**
  - It would include all Member text features, the Haiku Sunday Letter and the plain voice. Full voice would be bought separately, as a monthly Visits plan.
  - It would carry a pledge that it is never withdrawn from people who bought it.
  - The money works: $129.99 nets $109. The median user's text costs about $7.70 a year, so it pays for about 14 years of median use, or about 5 years of heavy use (E).

---

## 2. Free forever (and the pledge that it never shrinks)

**Never metered, for anyone:**
- **Memory:** Hollis, the Glasshouse, every Field Note, the notebook, edits, receipts ("Why that?"), and memory extraction itself. Extraction runs on its own "house" pool (§10), so it never competes with chat and never stops because the user is out of messages.
- **Safety and data rights:** crisis help (on the device, offline, never metered), export, erase and backup.
- **All of Keeping:** Tending, Long Shell rings, Cabinet, Almanac, Winter Rest (07 §5).
- **Life Chapters and logging:** GLP-1 chapter logging (shot log, site rotation, Supply Crate alerts) and the culture log.

**Metered on Free:**
- **Chat: 60 messages a week on the ink-well meter.**
  - The allowance is weekly, so a bad day can use more.
  - The ink refills continuously, so there is never a reset-day cliff.
  - Hollis always finishes his thought (8 grace turns).
- **Out loud, from v1.1:** free users can talk to Hollis in the **plain voice**. This uses on-device speech recognition and on-device text-to-speech, and costs about $0.0009 a minute. Each spoken reply uses one message from the same ink well. Voice becomes another way to talk rather than a separate paid feature. Pi and Sesame are the only other apps with free voice, and neither has a business model behind it.
- **The short Sunday Letter,** written by Haiku. Its free section always arrives in full.
- **Shot Day and Supply Crate notes** (opt-in).

**Cost:** an active free user costs about **$0.27 a month** (E).

**The pledge:** "Free never gets smaller." We can raise free allowances later, but we never lower them. That is why Free starts at 60 messages a week and not more.

---

## 3. Preview and paywall

### 3.1 Preview: 7 days of full membership, no card

- **No store trial is involved.** The preview is an app-managed RevenueCat entitlement, not a store free trial, so nothing can turn into a charge.
  - 7 days falls in the 5–9 day band, which converts best for Health & Fitness apps (37–47% for card trials, per RevenueCat). Our no-card preview will convert lower (§9).
- **Voice taste (v1.1+):** one 10-minute Visit in the full voice, then the plain voice. Ten minutes costs $0.35 on stack A or $0.18 on stack H per install. This is the largest acquisition cost, so it stays one Visit, not the full monthly allowance.
- **Day 6:** a plain notice says "Your preview ends tomorrow. Nothing will be charged."
- **Day 7:** the preview ends. Nothing is taken away and the user drops to Free.

### 3.2 Where the paywall sits

1. **The Door (onboarding screen 2): the brass price plate comes before any emotional hook.**
   - It shows Free and Member, the billed amount in the largest type, and "Cancel in two taps".
   - This is the reverse of Tolan, which asks for payment just before you meet your friend (PDF, screen 23).
2. **Day 7, under the first Sunday Letter:** "the house" presents a neutral card. Hollis never presents it.
   - Monthly is preselected, at the same price as the Door.
   - The annual plan says "$79.99 a year ($6.67 a month)", with no fake strike-through price, no countdown and no trial toggle.
3. **After the user says no:**
   - Membership is always available in Settings.
   - At most one line a month appears in a Sunday Letter footer. There are no interstitial screens.
4. **Never shown:** in Keeping screens, during Winter Rest, on Turnabout Days, or in a crisis window (07 §5). It is also never on the out-of-ink card as the main option: that card leads with when the ink comes back.
5. **Apple 3.1.2 checklist:**
   - Plan name, period and price, with the billed amount most prominent.
   - Restore, Privacy and Terms links.
   - The EULA link in the App Store description.
   - Fair-use limits stated. The word "unlimited" is never used.

---

## 4. How voice is packaged and capped

### 4.1 Minutes, not credits

The allowance is in plain minutes ("30 minutes a month in Hollis's full voice"). There are no credits, coins or packs. A minute is counted only while a Visit is connected and the app is in the foreground. The "hold on" grace window and time spent in the plain voice are not counted.

### 4.2 Minutes refill daily, so there's no reset day

The full-voice allowance refills continuously at about one minute a day, up to the monthly cap. This matches how the relay pools already work (`PoolLimits`).

- **Nothing expires unused.** There is no reset day.
- **A cap reached on the 3rd of the month doesn't mean waiting until the 1st.**
- **Cost stays bounded.** At steady state no one can use more than the allowance per month. A new member can use at most one extra full allowance, once.

Plate copy (draft; it still has to pass the hollis-voice and ux-copy review): "30 minutes a month in Hollis's full voice. They come back a little each day, so there's nothing to use up before a deadline."

### 4.3 What happens at the cap: wind down, never cut off

1. **Five minutes left:** a small brass meter appears in the corner of the Visit. Above that, the only time the user sees their minutes is a quiet count at the start of a Visit.
2. **Zero:** the Visit carries on in the full voice for up to **3 more minutes**. The relay adds the `session_wind_down` note, so Hollis brings the conversation to a natural close. Those minutes run on debt that the daily refill pays back, the same way pools work (SPEC-006).
3. **The switch happens only at a turn boundary,** after Hollis has finished his sentence.
   - Hollis offers to "keep going in my plain voice" or to switch to writing.
   - Captions continue throughout.
   - The Visit never ends because of the cap.
4. **The cap card:**
   - It says when the next full-voice minute arrives.
   - For Members, Member + Visits appears only as a secondary link.
   - It is never shown in a crisis.
5. **Crisis:** when there is crisis evidence, the voice meter is not read at all. This matches the crisis bypass in SG-LIMIT-014.
6. **The plain voice is bounded by the text fair-use pool, not by minutes.** Each spoken reply counts as one turn. At about $0.0009 a minute, that pool allows hundreds of hours a month.

### 4.4 Which voice stack the allowance assumes

- **Launch v1.1 with the stack A allowance (30 minutes for Member, 90 for Visits).**
- **If stack H passes its spike, raise them to 60 and 180.** Stack H is on-device speech recognition, Haiku through the existing relay, and cloud TTS. It costs half as much per minute, and raw audio never leaves the phone.
- **Raising an allowance is always fair. Lowering one never is.** So we start low on purpose.

---

## 5. The Price Lock, extended

| Pledge | What it means | What it costs us |
|---|---|---|
| **Price Lock** | Your price never rises while you stay subscribed. If you drop to Free or pause and come back within **12 months**, you get the old price back (02 said 6 months; this proposal says 12). | Nothing until we raise prices. It avoids Apple's price-increase consent (always required in Austria and Germany) and Play's opt-in for existing subscribers |
| **Allowance Lock** | What your plan includes never shrinks while you're subscribed. If a vendor changes, we swap the voice, not your minutes. | Margin buffer only; ADR 0010's model-agnostic swaps make this possible |
| **Lowest-price promise** | If we lower a price, or a price test ends lower, existing members move to the lower price at their next renewal. | Limits A/B testing (§9). App Store and Play both support moving existing subscribers to a lower price (**UNVERIFIED on Play**: check legacy price cohorts) |
| **No intro prices, countdowns or win-back discounts** | One price for everyone in a region. Loyalty is rewarded by the lock, not by deals for new customers. | Gives up a standard conversion lever (§11) |
| **Public fairness ledger** | Part of the planned Trust Report: every price change and allowance change, each with a date, plus the count of dormancy-nudge cancellations. | Staff time |

---

## 6. Cancel, pause and refunds

- **Cancel in two taps:** Settings → "Cancel membership" opens the store's own management page (StoreKit `showManageSubscriptions` on iOS, the Play subscriptions deep link on Android).
  - There is no retention gate. A one-question survey comes afterwards and can be skipped.
  - The screen says plainly that every note, ring, plant, keepsake and page stays.
  - Banned words on that screen: "lose", "forget", "your progress", "Hollis will miss", "streak".
- **Pause:**
  - **Android:** Play's native pause, from 1 week to 3 months.
  - **iOS:** iOS has no pause, so the equivalent is drop to Free and keep the Price Lock for 12 months.
  - The 40% of people who cancel because they "couldn't pause or downgrade" (Bango) have a way out either way.
- **Winter Rest:** when a monthly member starts a rest longer than 2 weeks, the straw box shows one quiet line: "Resting a while? You can pause your membership too."
  - It is offered once and is never a paywall.
  - It needs a review against the slowglass-gentle-play checklist.
- **Dormancy nudge (founder decision; recommended on by default):**
  - Every time the app opens, it schedules a local notification 30 days ahead. If the user hasn't been back by then, it fires once.
  - It reads, roughly: "You haven't visited in a month, and the membership is still running. Here's how to pause or cancel, if you'd like." No guilt and no Hollis framing.
  - It answers the top cancellation driver among people who say they "never use it" (29%). It costs an estimated **3–7% of revenue (E)**.
- **Refunds:**
  - **Android:** we refund an accidental renewal on request within 14 days, through Play Console.
  - **iOS:** we link to Apple's refund page, and when Apple asks for usage information we answer in the user's favour (consumption info supports the refund).
  - **No surprise renewals:**
    - A local reminder 7 days before every annual renewal (California auto-renewal law also requires one).
    - The next billing date is always visible in Settings.

---

## 7. Family and gifts

- **Gifts (v1.1, both stores):**
  - Apple 3.1.1 allows gifting IAP-eligible items, refundable only to the buyer. The gift is a non-renewing product, and the recipient redeems a code in the app.
  - No account and no card are needed from the recipient, and nothing renews. Seven days before the end there is a reminder, then the recipient drops to Free with everything kept.
  - **Engineering cost:** redemption needs a small store of gift codes (the code and the number of months, with no personal data). It could be a Worker plus KV, granting a RevenueCat promotional entitlement. Apple offer codes or Play promo codes are an alternative (**UNVERIFIED** for per-purchase automation). Either way it needs a spec and a privacy review, because it is state outside the content-free relay.
  - **Mother's Day** is the natural push (02 roadmap).
- **Household (v1.2): $149.99/yr for up to 6 people, each with their own private Hollis.**
  - Apple Family Sharing works per product, so Household can be its own product, with Family Sharing off on Member. Once Family Sharing is enabled on a product it can't be turned off.
  - Google Play's support for family sharing of subscriptions is **UNVERIFIED**. Finch's top complaint is prices that differ between iOS and Android, so **we ship Household only if both stores can do it the same way.** Otherwise we skip it and let gifts do this job.
  - **Margin (E):** with an average of 2 active people per household it is 74% at the median; with 3, it is 62% (stack A).

---

## 8. Regional pricing (4 tiers; prices match on both stores within a region)

| Tier | Examples | Member monthly / annual | Full-voice minutes (A → H) | Text fair use (turns per month) | Median margin, annual (A) |
|---|---|---|---|---|---|
| T1 (1.0×) | US, CA, UK, AU, DE, Nordics, CH, JP | $9.99 / $79.99 (local equivalents, VAT included) | 30 → 60 | ≈1,600 | 70% |
| T2 (0.8×) | Other W. Europe, KR, NZ, IL | $7.99 / $64.99 | 24 → 48 | ≈1,450 | 68% |
| T3 (0.6×) | BR, MX, PL, TR, ZA | $5.99 / $47.99 | 15 → 30 | ≈1,130 | 65% |
| T4 (0.4×) | IN, ID, PH, VN | $3.99 / $31.99 | 10 → 20 | ≈800 | 55% |

**How the tiers work:**
- **Every feature is identical in every region.** Only the premium-voice minutes and the text fair-use ceiling scale with price, because they are the two things that cost the same everywhere.
- **The regional numbers are printed on each storefront's plate.** Being open about it is what keeps this fair.
- **Every persona stays above zero margin in every tier** (`fair_regional.py`: T4 annual p99 at 25%).
- **The plain voice is effectively unlimited everywhere.**

**Caveats:**
- In the EU and UK, VAT is included in the shelf price, so net proceeds are about 17–20% lower. Those markets are still above 60% at the median (E).
- India and Southeast Asia see about 7.7% refunds (RevenueCat), so expect weaker results in T4.

---

## 9. Projections

### 9.1 Gross margin per paying persona

Margins are after the 15% store fee and 1% RevenueCat fee. The member pool proposed in §10 caps text, and voice is capped at the plan's allowance. Personas are from costs §7.

| Plan (stack, minutes) | Light | Median | Heavy | p95 | p99 | Median, using the whole allowance |
|---|---|---|---|---|---|---|
| Member monthly $9.99 (A, 30) | 96% | 80% | 66% | 62% | 61% | 80% |
| Member monthly $9.99 (H, 60) | 96% | 86% | 66% | 61% | 61% | 80% |
| Member annual $79.99 (A, 30) | 94% | 70% | 49% | 42% | 41% | 70% |
| Member annual $79.99 (H, 60) | 94% | 79% | 50% | 42% | 41% | 70% |
| Visits monthly $19.99 (A, 90) | 98% | 90% | 71% | 68% | 68% | 78% |
| Visits annual $179.99 (A, 90) | 97% | 87% | 61% | 58% | 57% | 70% |
| Visits annual $179.99 (H, 180) | 97% | 91% | 66% | 57% | 57% | 70% |

**Fixing the text cap is what turns p99 from a loss into a profit.** Uncapped, p99 costs $26.88 a month on stack A (costs §7.2).

### 9.2 Conversion and retention assumptions (all E)

| Assumption | Low | Base | High | Basis |
|---|---|---|---|---|
| Installs that finish the Sitting | 60% | 60% | 60% | Onboarding target |
| Installs that pay by day 14 (no-card preview) | 3% | **6%** | 10% | Plan target ≥8%. No-card opt-in converts well below card trials (37–47%), and hard paywalls convert about 5× better than freemium (RevenueCat). Base is set below the plan target on purpose |
| Free users who pay later, by month 12 | +0.5% | +1.5% | +2.5% | A generous free tier plus the voice upsell in v1.1 |
| Share choosing annual | 40% | 45% | 50% | Between AI apps (24%) and Health & Fitness (68%). Monthly is preselected |
| Monthly: still paying in month 2 | 60% | 60% | 60% | Then 83% a month, which leaves 8% at month 12 (RevenueCat: 8% overall, 6.1% for AI). Works out to 4.1 paid months in year one |
| Annual: renews at year one | 25% | 25% | 25% | Between AI apps (21.1%) and cheap annual plans (36%) |
| Annual refunds | 4% | 4% | 4% | AI apps 4.2% |
| Free monthly actives (share of installs, averaged over the year) | 15% | 15% | 15% | Each costs $0.27 a month |

**Two effects not in the model:**
- About 20% of people who cancel a monthly plan come back (RevenueCat), and the 12-month Price Lock makes coming back easier. This is upside that isn't counted.
- The dormancy nudge (§6) takes an estimated 3–7% off revenue. It isn't in these numbers either.

### 9.3 Year one, per 10,000 installs (Member only; Visits, gifts and one-time items not counted; E)

| Scenario | Payers | Net revenue | Payer variable cost | Free-tier cost | Preview and Sitting | **Contribution** | Payer gross margin |
|---|---|---|---|---|---|---|---|
| Low, stack A | 350 | $16.3K | $3.9K | $4.9K | $4.6K | **$2.9K (18%)** | 76% |
| Base, stack A | 750 | $36.0K | $8.7K | $4.9K | $4.6K | **$17.8K (49%)** | 76% |
| Base, stack H | 750 | $36.0K | $7.4K | $4.9K | $3.6K | **$20.0K (56%)** | 79% |
| High, stack A | 1,250 | $61.9K | $15.2K | $4.9K | $4.6K | **$37.1K (60%)** | 75% |

**Reading the table:**
- **Net revenue per payer is about $48 in year one.** That is above RevenueCat's AI median year-one revenue per payer ($30), helped by the 45% annual share. Treat it as optimistic until real data arrives.
- **The low scenario is the real risk.** At 3% conversion, the free tier and the preview eat most of the margin. Early warning signs:
  - Preview-to-paid below 4% at day 14.
  - More than 8 free monthly actives for every payer.
- **What to do first if those signs appear:**
  - Shorten the voice taste in the preview, from 10 to 5 minutes.
  - Move the free Sunday Letter to the batch API.
  - Do **not** cut the free allowance (it is pledged).
- **Price testing:** test $69.99 against $79.99 annual only under the lowest-price promise.

---

## 10. Numbers for `relay/config/limits.ts`

This is a proposed change only. The file belongs to O (frozen interface), so it should go through SPEC-007 (tier pools) and W5-S2. Amounts are in micro-dollars and milliseconds.

```ts
tiers: {
  probation: { capMicros: 30_000,  ratePerDayMicros: 30_000 },  // unchanged
  free:      { capMicros: 84_000,  ratePerDayMicros: 12_000 },  // was 100k/100k. 60 msgs/wk × ~$0.0011 × 1.3 headroom.
                                                                // The device ink-well (60/wk) binds first; the pool is
                                                                // only the abuse ceiling. Cap = one week, so a bad day can use it all.
  member:    { capMicros: 350_000, ratePerDayMicros: 50_000 },  // was 300k/300k ($9.12/mo > $8.39 net).
                                                                // ≈1,600 turns/mo steady; worst month ≈ $1.87.
                                                                // Shared by chat and plain-voice replies.
  // NEW, regional scaling (needs the storefront tier in the entitlement claim; open item):
  memberT2:  { capMicros: 300_000, ratePerDayMicros: 45_000 },
  memberT3:  { capMicros: 250_000, ratePerDayMicros: 35_000 },
  memberT4:  { capMicros: 180_000, ratePerDayMicros: 25_000 },
},
// NEW: background memory and letter jobs (extract.notes, consolidation, proactive.draft, letter.sunday) are paid
// from here, never from chat ink, so memory is never metered. Empty → the job is deferred, never dropped.
house: { capMicros: 100_000, ratePerDayMicros: 15_000 },        // median member needs ≈ $0.007/day (Sonnet letter included)
// NEW: full-voice minutes are a separate meter in milliseconds, with continuous refill and debt allowed for the wind-down.
voiceFull: {
  member:  { capMs: 1_800_000,  ratePerDayMs: 59_211 },   // 30 min/mo (stack A); → 3_600_000 / 118_421 on stack H
  visits:  { capMs: 5_400_000,  ratePerDayMs: 177_632 },  // 90 min/mo (A); → 10_800_000 / 355_263 on stack H
  memberT2:{ capMs: 1_440_000,  ratePerDayMs: 47_368 },   // 24 min
  memberT3:{ capMs: 900_000,    ratePerDayMs: 29_605 },   // 15 min
  memberT4:{ capMs: 600_000,    ratePerDayMs: 19_737 },   // 10 min
  preview: { capMs: 600_000,    ratePerDayMs: 0 },        // one 10-minute taste
  household:{ capMs: 1_200_000, ratePerDayMs: 39_474 },   // 20 min per person
  windDownMs: 180_000,                                    // up to 3 min past zero, at a turn boundary; repaid by refill
  warnAtMs: 300_000,                                      // show the brass meter at 5 min left
},
safety: { capMicros: 1_000_000, ratePerDayMicros: 1_000_000, maxTurnsPerDay: 200 },  // unchanged; also skips voiceFull
graceTurns: 8,               // unchanged (Hollis always finishes his thought)
// unchanged: sessionIdleMs, minStepMicros, stepHoldCapMicros, holdTtlMs, coldStartMicros, registration, token,
// installRetentionDays, crisisTtlMs
```

**Rules these numbers have to keep:**
- A preview install gets the `member` pools plus `voiceFull.preview`.
- Plain-voice replies are metered as text turns.
- Crisis evidence bypasses both the pool and the voice meter.
- Running out of `house` never blocks extraction. It only delays it.

**Open items:**
1. How the relay learns the tier and storefront: a signed entitlement claim from `/bootstrap` or RevenueCat, owned by W5-S2.
2. Whether `voiceFull` belongs in limits.ts or in a voice-relay config once v1.1 picks its stack.

---

## 11. Each pain point and the answer

| Pain point (market §3) | Answer here |
|---|---|
| Paying to meet a friend (Tolan's paywall at screen 23) | The price comes first, on the Door. The ask comes after 7 free days, and Hollis never makes it |
| Forgetful, repetitive memory; memory sold as a product | Memory and extraction are free forever and never use chat ink. The notebook is visible and editable |
| Price hikes ("$40 became nearly $100") | Price Lock, Allowance Lock, lowest-price promise and a public ledger |
| Caps resented on the day you hit them | A weekly ink well with refill. Hollis finishes his thought. The fair-use meter shows only near the limit |
| Voice metered in opaque credits (Kindroid) or limited to 15 minutes (ChatGPT) | Plain minutes that refill daily, a 3-minute wind-down, and the plain voice after that. A Visit never stops |
| Features removed after paying; lifetime retired (Replika) | Allowance Lock. Owned items stay owned. No lifetime until we can promise to keep it |
| Billing traps, charges after cancelling, refused refunds (Replika) | No-card preview. No store trial. Two-tap cancel through the store. Renewal reminders. A favourable refund stance |
| Can't pause or downgrade (40% of cancellations) | Play pause, iOS drop to Free with a 12-month lock, and a pause offer when Winter Rest begins |
| Paying for something you don't use | Dormancy nudge |
| Different prices on iOS and Android (Finch) | Same price on both stores within a region |
| Different prices for different users through A/B tests (Duolingo) | A test only under the lowest-price promise |
| Free tiers stripped or made useless (Kindroid, Character.AI) | "Free never gets smaller". Free voice (plain). All of Keeping is free |
| Privacy fears (Character.AI's bankruptcy data sale) | Local-first, no accounts. Under stack H, raw audio never leaves the phone |

---

## 12. Risks

1. **No-card preview conversion.** It could land at 3% rather than 6%, which would leave year-one contribution at about 18%. This is the cost of refusing card trials. Mitigation: make the first session prove Hollis and the notebook, because 40–55% of trial decisions happen on day 0.
2. **Stack H may not pass the spike.** Latency, barge-in and the quality of Android manufacturers' on-device speech recognition are all unknown. If it fails, allowances stay at 30 and 90 minutes, which is weaker against Tolan Plus. Nothing promised has to be taken back, because we launched with the lower numbers.
3. **The plain voice may feel like a punishment.** System voices and Kokoro on RefDevice-A are UNVERIFIED. It needs a register Hollis owns ("my indoor voice"), copy reviewed by hollis-voice, and a user test. Fallback: a cheaper cloud TTS (Aura-2, $0.0126 a minute) with its own cap.
4. **The locks remove flexibility.** If a vendor raises prices, margins absorb it. The buffer is the 70% median target and model-agnostic swaps. A move to Sonnet for everyday chat (8× the text cost) would break the plan, so it has to stay behind evals.
5. **The fairness features cost revenue:** about 3–7% from the dormancy nudge, plus no intro discounts or win-back offers. These are the price of the positioning, and they need the founder's sign-off.
6. **Store fees.** Above $1M a year in Apple proceeds, first-year fees go to 30%. Budget for about 25% blended on Apple at that point.
7. **Gift and Household plumbing** needs state outside the relay (gift codes) and Play parity for Household (UNVERIFIED). Both need a spec and a privacy review.
8. **Regional fairness perception.** Fewer minutes in cheaper regions has to be printed openly, or it reads as a hidden downgrade.
9. **Weak T4 economics.** India and Southeast Asia refunds run at 7.7%, and the T4 annual margin is only 55% at the median.
10. **Free-to-paid ratio.** At more than 10 free monthly actives per payer, free cost reaches about $2.70 per payer per month. Watch it monthly.
11. **App Review (3.1.2).** Minutes, the fair-use limit and the regional allowances must be on the plate. The word "unlimited" is never used.

---

## 13. Founder decisions this proposal needs

1. $9.99/$79.99 confirmed (with $69.99 tested under the lowest-price promise), or another price.
2. Launch voice allowances at 30 and 90 minutes, then raise them on stack H.
3. Extend the Price Lock return window from 6 to 12 months, and add the Allowance Lock and the lowest-price promise.
4. Dormancy nudge on by default.
5. No lifetime plan until month 6.
6. Household only if Play has parity.
7. The limits.ts numbers in §10 (O-owned) and the open item on the entitlement claim.

**Next step:** if approved, this becomes a spec under `docs/specs/` (paywall, meters and pledges, with EARS requirements). All plate and cap-card copy goes through the hollis-voice and ux-copy review before any code.
