# Pricing decisions (2026-12-07)

The founder delegated pricing ("optimise, you decide what is best and most appealing where we can retain people and they want to pay", 2026-12-07) and asked that it cover the running cost of live voice plus the LLM, answer user pain points, and use the Tolan teardown. The study is in this folder: [recommendation.md](recommendation.md) (start here), [costs.md](costs.md), [market.md](market.md) and the three proposals. Under fast mode the orchestrator takes the recommendation's defaults below; the founder can overturn any of them.

| # | Question (recommendation §9) | Decision |
|---|---|---|
| 1 | Member price | **$9.99 a month or $79.99 a year.** Text chat from v1; 30 full-voice minutes a month from v1.1 |
| 2 | Member + Visits | **$19.99 a month or $179.99 a year, 120 full-voice minutes**, from v1.1 |
| 3 | Lifetime plan | **None at launch.** Revisit text-only after 12 months of cost data |
| 4 | Free plain voice (phone's own TTS and dictation, presented as "the house") | **Yes**, for free users and as the landing after the full-voice cap |
| 5 | Price Lock scope | **Locks the price and what the plan includes** (minutes and about 1,500 messages a month). Return window **6 months** |
| 6 | Paywall layout | **Two equal buttons**, monthly and annual, annual showing its per-month figure; nothing preselected |
| 7 | Voice stack H test (on-device STT, cheaper TTS) | **Yes**, an engineering spike before v1.1 locks vendors; no spend |
| 8 | Family Sharing, Household, gifts | **Family Sharing off.** Household and gifts wait for their own specs |
| 9 | Regional pricing | **US-only launch prices first**; the three-band shape (1×, 0.7×, 0.5×) is ready for when other regions open |
| 10 | Trust extras | **The "you haven't visited in a month, here is how to pause or cancel" notice: yes.** The other two wait for 12 months of data |
| 11 | `limits.ts` numbers (§8) | **Accepted** as the target; they go into `relay/config/limits.ts` with the W5-S2 slice, still marked PROPOSED until real usage data exists |

Paywall placement: the price is on the Door before meeting Hollis, the 7-day preview needs no card, and the ask comes with the first Sunday Letter. This differs from Tolan's pay-before-you-meet screen on purpose: trust is the selling point against Tolan and Replika (recommendation §6).

Free forever and never metered: memory, crisis help, all of Keeping, health logging, plain voice. Free chat is about 60 messages a week on a continuously refilling well.
