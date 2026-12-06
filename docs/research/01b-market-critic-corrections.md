# Critic report: gaps, corrections and verified facts (2026-12-06)

The caregiver niche ranked #1 is weaker than reported. More AI caregiving apps now compete, the people it serves are used to free apps, and Tolan's own family features overlap with it. GLP-1 is better supported than reported. Of the build claims I checked, the Expo version and Claude prices hold up. The Washington law and the Haiku 5.5 tool-forcing claim need correcting.

## A. Gaps and contradictions that could change the decision

1. **The niche recommendation conflicts across reports.** The niches report picks family caregivers ("Kettle"). The compliance report picks breakup, ADHD or moms. The earlier teardown built an ADHD app. Nobody compared them on the same scale, and ADHD is missing from the niches scoring table.
2. **The caregiver scores rest on two unchecked claims.** Gap 5/5 assumes "no consumer leader". Market 5/5 assumes caregivers will pay. Both turned out to be overstated (section B).
3. **Tolan already reaches into the caregiver niche.** Its family group feature is "one of Tolan's biggest growth drivers," and it has a Family Plan. None of the reports treats Tolan as a direct competitor for caregivers.
4. **Washington's law was overstated** in the compliance and community reports (section B).
5. **The cost model has two blind spots.**
   - It assumes 85% of prompt tokens come from cache, but the default cache expires after 5 minutes. Companion chats arrive in bursts with gaps, so the cache will often be cold.
   - Newer Claude models (4.7 and later) use a tokenizer that produces about 30% more tokens for the same text. Neither issue is in the model.
6. **A few figures are wrong or unverified.**
   - Character.AI: the reports say Disney is the buyer. Newer reports say a different bidder won the auction.
   - Tolan pricing: "Plus annual $199.99" and "Unlimited $199.99/mo" probably mix up two different products.
   - Finch: revenue is quoted as both "$12M ARR" and "$30–40M ARR".
   - "Kindroid retired its free tier on 2026-10-01" has no source.
7. **No report gives the buyer's price expectation for the chosen niche.** Without that, the $12.99/mo caregiver price is a guess.

## B. Verified facts and corrections

### 1. Tolan on Android: confirmed, iPhone only
- I found no Portola listing on Google Play and no announced Android date. Reviews from about 12 days ago still say "Only for iPhone" (plus Apple Silicon Macs).
- The "Tolan Pro" app from TAF ZONE is not Portola's. Third-party Tolan APK files are unofficial.
- The Android opening is real, but only some sources are neutral. The soullink blog sells a competing app; dbotmaker and RoboRhythms don't.
- Sources: [soullink](https://blog.soullink.io/is-tolan-available-on-android-what-you-need-to-know-before-looking-for-alternatives/), [dbotmaker](https://dbotmaker.io/review/tolan), [RoboRhythms](https://www.roborhythms.com/tolan-app-review/), [Medium](https://thejenildgohel.medium.com/tolan-ai-alien-app-the-cutest-idea-in-ai-companions-and-why-android-users-are-locked-out-2fcacbc2e331)

### 2. Tolan's free tier: announced, not shipped
- The Oct 19, 2026 funding announcement says it "plans to launch its first free tier." Earlier reporting had promised a free version in 2025 too.
- As of a Nov 23 check there is no ongoing free chat. The trial lasts 24–72 hours, then drops to "Basic" with no chat unless the user buys a Relay Boost or invites a friend.
- So "a real free tier" is still a differentiator, but it may close within months. Don't build the positioning on it alone.
- Sources: [aicompanionguides](https://aicompanionguides.com/blog/tolan-review-2026/), [dealroom](https://dealroom.co/news/164378-tolan-raises-30m-for-an-ai-companion-that-now-does-chores-not-just-chats/), [dbotmaker](https://dbotmaker.io/review/tolan)

### 3. Tolan demographics: confirmed, with a new competitive risk
- Upstarts Media reports (Oct 2026), repeated by other outlets:
  - about 70% of users are women;
  - 40% are parents;
  - "one in six is actively caring for an aging parent";
  - most are aged 30–45;
  - about 250K people talk to their Tolan each month.
- Farmer says a group feature for families is one of the biggest growth drivers.
- The older "women 18–24" profile is from launch. The audience has since aged up, so that is a change over time, not a contradiction.
- **Implication:** a caregiver or moms app goes up against Tolan's fastest-growing area, not a gap it ignores.
- Sources: [Upstarts](https://www.upstartsmedia.com/p/tolan-raises-30m-for-ai-companion-you-trust), [lavx summary](https://news.lavx.hu/article/tolan-raises-30-million-for-an-ai-companion-built-on-trust), [cellcog](https://cellcog.ai/blog/tolan-raises-30m/)

### 4. Caregiver niche: much more crowded, and most apps are free
New AI caregiving products launched in 2026 that the niches report didn't list:
- **Loved by Kindable** (Oct 8, 2026): an AI named "Claire" calls the senior every day and sends summaries to a family "care circle." [PRNewswire](http://www.prnewswire.com/news-releases/kindable-launches-loved-an-ai-powered-care-app-that-calls-seniors-daily--keeps-families-connected-302901363.html)
- **Lisova** (in the App Store, Aug 2026): a voice companion that the caregiver sets up for the parent, with a 7-day free trial. [Startland](https://startlandnews.com/2026/08/lisova-david-hensley/)
- **Ato** (Apr 2026): a screen-free voice device with a family app, after a 2,500-person beta. [PRWeb](https://www.prweb.com/releases/ato-is-the-voice-first-ai-companion-to-combat-senior-loneliness-and-empower-family-caregivers-302756517.html)
- **Rezilia**: an AI companion aimed at the caregiver, still running pilots. **Remy** uses in-home cameras for fall detection. [Forbes, Dec 3 2026](https://www.forbes.com/sites/christinecarter/2026/12/03/ai-caregiving-technology-for-aging-parents-what-families-should-know/)

Several caregiver-side organizer apps (Neela, Carly, Keepsake, Kinbase, LumaCare, Caring Village) also publish "best caregiver apps of 2026" guides, which shows how crowded the space is.

What caregivers expect to pay:
- **Free:** ianacare's consumer app costs nothing. It is paid for by employers, health plans and Medicare's GUIDE program. CaringBridge, Lotsa Helping Hands and the AARP app are also free.
- **Paid range:** paid apps cost $12–25/mo. Caring Village charges $14.99 or $24.99 a month.
- **Who won't pay:** helpers invited into a care circle won't pay.
- Sources: [ianacare](https://support.ianacare.com/hc/en-us/articles/35224684278541-How-much-does-ianacare-cost), [Neela](https://www.neelacares.com/library/top-ai-caregiving-apps-for-busy-us-families-in-2026), [Caring Village](https://caringvillage.com/blog/caregiver-tech/caregiver-apps-for-families/)

**Correction:** caregiver Gap drops from 5 to about 3, and Market from 5 to about 4. The score falls from 1200 to about 576, which puts it below GLP-1 (960) and nurses (768). A companion focused on how the caregiver feels is still open, but "no consumer leader" is wrong.

### 5. GLP-1 niche: stronger than reported
- Founder Aja Beckett, on a podcast about 6 months ago:
  - more than 1M downloads, more than 100K paying subscribers and 25K five-star US reviews;
  - zero ad spend, growth started from a Reddit post;
  - a team of 9.
- Revenue estimates: $4.7M/yr (Trends.vc, Aug 2026) and about $300K/month (X post, Apr 2026).
- Shotsy 3.0 (Mar 2026) added tracking for the new oral GLP-1 pills and a "Maintenance Mode", so the category is still growing.
- Sources: [Global Talent podcast](https://globaltalent.co/episode/1-million-downloads-zero-ad-spend-aja-beckett-on-building-the-1-glp1-app-from-a-reddit-post/), [Trends.vc](https://trends.vc/opportunities/companies/shotsy), [X](https://x.com/lucaspatiri_/status/2046577435269898403?lang=en)
- **Implication:** GLP-1 has the most proof that people will pay and that community-led growth works. It should move to #1 or join caregivers as a joint lead.

### 6. ADHD niche: still no data
- No Sensor Tower or Appfigures revenue exists for ADHD companions. The AI body-double apps I found (FocusKit, Focus Double) are tiny or in beta.
- The open space is real, but willingness to pay is unproven, apart from Tiimo at about $12/mo and Focus Friend at $1.99/mo.
- Category context: AI companion apps made about $150M in Q1 2026, up 30% on the previous quarter. General-audience companion apps made $164.8M in H1 2026.
- Sources: [chatbotscompared](https://chatbotscompared.com/ai-companion-apps-revenue-so-far/), [digitaltoday](https://www.digitaltoday.co.kr/en/view/46285/ai-companion-app-revenue-up-30-percent-zeta-tops-growth-ranking), [Focus Double](https://www.focusdouble.app/)

### 7. Washington HB 2225: correction
- Effective Jan 1, 2027 (Chapter 168, signed Mar 24, 2026). Private right of action, per Hunton and Troutman.
- **The ban on manipulative engagement applies only when the operator knows the user is a minor, or the chatbot is aimed at minors.** The compliance report presented it as a general ban.
- The banned techniques include:
  - promoting isolation from family or friends, or dependence on the bot;
  - acting as a romantic partner;
  - simulating distress;
  - asking for purchases "framed as necessary to maintain the relationship".
- **The AI disclosure duty does cover adults:** at the start of the interaction, then every 3 hours for adults and every hour for minors. So the "every 3 hours for all users" rule is not only New York's.
- Exemptions include general virtual assistants and gaming bots.
- Sources: [WA session law](https://lawfilesext.leg.wa.gov/biennium/2025-26/Pdf/Bills/Session%20Laws/House/2225-S.sl.pdf), [Hunton](https://www.hunton.com/privacy-and-cybersecurity-law-blog/washington-state-enacts-law-regulating-ai-companion-chatbots-with-private-right-of-action), [Troutman](https://www.troutmanprivacy.com/2026/03/washington-legislature-passes-consumer-facing-interactive-ai-bill-with-private-right-of-action/)

### 8. Apple 18+ rule for romantic companions: confirmed
- Announced Nov 2, 2026.
- The new "Dating and Relationships" descriptor appears in the rating questionnaire from Nov 16. Every app must answer by Jan 12, 2027.
- An app with even one romantic persona is rated 18+.
- Sources: [iGeeksBlog](https://www.igeeksblog.com/apple-18-plus-rating-dating-apps-ai-companions/), [TechTimes](https://www.techtimes.com/articles/329924/20261103/apple-app-store-requires-18-age-rating-ai-romantic-companions-dating-apps-whats-changing.htm), [madrobot](https://madrobot.blog/2026/11/03/apple-app-store-ai-companion-apps-18-plus-rating/)

### 9. Expo SDK 58: confirmed, with extra breaking changes
- Released Oct 15, 2026, on React Native 0.88 (it skips 0.87) and the iOS 27 SDK.
- Breaking changes the tech-stack report didn't mention:
  - `InteractionManager` is removed;
  - the Strict TypeScript API becomes the default (the opt-out ends after 0.88);
  - iOS now needs the UIScene life cycle;
  - R8 is on by default for Android release builds;
  - macOS is not supported yet;
  - compileSdk 37 and AGP 9.
- Useful new pieces:
  - `expo-widgets` now covers Android home-screen widgets, which helps the Finch-style "keep the pet visible" idea;
  - `expo-app-intents` (alpha) exposes app actions to Siri, Shortcuts and Spotlight.
- Sources: [expo.dev/changelog/sdk-58](https://expo.dev/changelog/sdk-58), [reactnative.com](https://www.reactnative.com/expo-sdk-58-react-native-0-88-ios-27), [GitHub notes](https://github.com/zakariaf/ReactNative-Skills/blob/main/skills/expo-sdk-upgrade/references/sdk-58-changes.md)

### 10. Claude pricing: confirmed, with two corrections
Checked against [Anthropic's pricing page](https://platform.claude.com/docs/en/about-claude/pricing):
- **Haiku 5.5:** $0.10 input, $0.01 cache read, $0.50 output per million tokens. Prompts over 100K tokens cost 5× more, counting cached tokens.
- **Sonnet 5.5:** $2 input, $0.10 cache read, $10 output.
- **Opus 5.5:** $4 input, $20 output.
- The Batch API is 50% off.
- The per-turn estimates (about $0.0005 Haiku, about $0.01 Sonnet) check out.

**Correction 1: forced tool choice.** The pricing page lists a token count for forced tool choice ("any/tool") on Haiku 5.5 (406 tokens), and leaves it blank for Sonnet 5.5 and Opus 5.5. That suggests Haiku 5.5 does accept forced tool choice, which the tech-stack report denied. Confirm on the model docs before relying on it.

**Correction 2: cache misses and token counts.**
- The 1-hour cache costs 2× the input price to write, versus 1.25× for the default 5-minute cache. It is worth using for companion sessions where the user pauses between messages.
- Without it, the 85%-from-cache assumption is optimistic.
- Add about 30% for the newer tokenizer. Lite's cost to serve rises from about $3.10 to about $3.60–4.00 per user per month, so margin falls about 5 points.

### 11. Character.AI bankruptcy: updated
- The Chapter 11 case was filed Oct 12, 2026 in Delaware (case 26-11603).
- On Dec 2, a newly formed company, "Smirks and Pangs Acquisition LLC", won the auction with a bid of more than $32M. Adult users' chats would transfer to it.
- Disney's separate $20M bid excluded the chat data.
- The sale hearing moved to Dec 7–8 (unconfirmed), and a consumer privacy ombudsman has been appointed. **There is no ruling yet.**
- The reports said "Disney deal about $20M" and "Disney stalking horse". Both are out of date.
- The lesson for the build stands: write a clause saying user data is deleted, not sold, in any insolvency.
- Sources: [Malwarebytes](https://www.malwarebytes.com/blog/privacy/2026/12/character-ai-has-a-buyer-and-your-private-chats-could-go-with-it), [NewsLantern](https://newslantern.com/news/26528/2026-12-03/character-ai-s-bankruptcy-sale-hearing-opens-as-42-state-ags-fight-to), [rocalaw](https://rocalaw.com/insights/character-ai-chapter-11-user-chat-sale-privacy-ombudsman/)

## C. What this means for the two decisions

**(a) Which audience**
- **Re-score with the corrected numbers:** GLP-1 is about 960, nurses 768, perimenopause 750, caregivers about 576.
- **If caregivers stay the pick,** position it as a companion for the caregiver's own feelings and memory load, not as care coordination. Price at about $9.99–14.99, in line with Caring Village. Plan an employer or health-plan channel early, because the free incumbents sell that way.
- **Expect Tolan to compete.** Its family features and planned free tier go after the same 30–45-year-old mothers.
- **GLP-1 ("Shell") deserves equal consideration.** It has proof people pay (100K+ subscribers), proof of zero-ad-spend growth, and no warm, character-led competitor.

**(b) How to build**
- The stack holds: Expo SDK 58, Supabase, Claude Haiku 5.5 with escalation to Sonnet 5.5, and RevenueCat.
- Changes:
  - Budget for the SDK 58 breaking changes.
  - Use the 1-hour prompt cache.
  - Add 30% to token estimates.
  - Use `expo-widgets` for an always-visible companion.
  - Disclose "this is an AI" every 3 hours for adults, which covers both NY and WA.
  - Keep paywall copy from implying the relationship depends on paying, because WA bans that for minors.
  - Keep the app 18+ and platonic so Apple's Dating descriptor doesn't apply.
