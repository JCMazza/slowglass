# Launch-readiness checklist: AI companion app (Expo/RN, Supabase, Claude, RevenueCat) on iOS and Android, as of 2026-12-06

The page-fetch tool failed during this research (model error), so every finding below comes from web-search summaries. Where a claim rests only on third-party blogs or the sources disagree, it is marked **VERIFY**. Check those on Apple's or Google's own pages before you rely on them.

---

## 0. TL;DR: the four things that set your launch date

1. **Google Play personal account means at least 4 weeks.** Personal accounts created after 2023-11-13 must run a closed test with **at least 12 testers opted in for 14 consecutive days** before applying for production. The production-access review then "usually takes 7 days or less", and the first production release goes through normal review on top of that. Organization accounts (D-U-N-S) are exempt. **Start the closed test today with whatever build you have.** ([Play Console Help 14151465](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), [production access timing](https://12-testers-for-14-days.github.io/guides/google-play-production-access-requirements/))
2. **Apple's holiday slowdown.** In past years reviews slowed from about Dec 19–26. Apple's 2026 notice was not out when last reported. Aim to submit iOS by **about Dec 12** so you have room for one rejection and a resubmit. ([vitalinksoftware](https://vitalinksoftware.com/blog/december-app-store-review-holidays/), [Apple news](https://developer.apple.com/news/?id=xpkhwg3l))
3. **Age strategy.** Launch **18+ only**. This avoids most minor-specific duties: CA SB 243's known-minor duties, CA SB 1119 "Adam's Law" from 2027-07-01 (which for children would *disable persistent memory and push notifications by default*, the core features of a Tolan-style app), COPPA, and Texas parental consent. Apple now **forces 18+** for any companion that "engages a user in sexual or romantic content". The new declarations are required on submissions from Nov 16, 2026, and all apps must complete them by **Jan 12, 2027**. ([iGeeksBlog](https://www.igeeksblog.com/apple-18-plus-rating-dating-apps-ai-companions/), [Hunton on SB 1119](https://www.hunton.com/privacy-and-cybersecurity-law-blog/california-enacts-companion-chatbot-child-safety-requirements), [Akin Gump](https://www.akingump.com/en/insights/ai-law-and-regulation-tracker/california-enacts-companion-chatbot-child-safety-requirements-sb-1119))
4. **Third-party AI consent (Apple 5.1.2(i), Nov 13 2025).** You must name **Anthropic** (and your voice/STT/TTS vendor) and get explicit consent before any user data is sent to them. Naming only "our servers" is not enough. ([Apple Developer News](https://developer.apple.com/news/?id=ey6d8onl), [Cult of Mac](https://www.cultofmac.com/news/apple-app-review-guidelines-on-ai))

---

## 1. Store accounts and how long they take

| Item | Time | Notes |
|---|---|---|
| Apple Developer, Individual ($99/yr) | 24–48 h | No D-U-N-S needed. Your **personal name shows as the seller**. Can be switched to an organization later (takes weeks). ([Adalo](https://studio.adalo.com/blog/apple-developer-program-guide), [lance.app](https://www.lance.app/guides/apple-developer-enrollment)) |
| Apple Developer, Organization | 1–4 weeks | D-U-N-S takes up to 5 business days to issue, plus about 2 days to reach Apple, plus Apple's verification and possibly a phone call. ([median.co](https://median.co/blog/what-is-a-d-u-n-s-number-how-to-get-one)) |
| Google Play, Personal ($25) | ID verification takes days, then **12 testers × 14 days**, then up to 7 days for production access, then up to 7 days for first review | About 4 weeks realistically. Only the closed track counts (internal testing does not). If you get "More testing required", the 14 days start over. ([Play Help](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), [doply](https://www.doply.io/en/blog/google-play-closed-testing-review-time)) |
| Google Play, Organization | D-U-N-S can take **up to about 30 business days** | **Exempt from the closed-test rule.** Faster only if your LLC already has a D-U-N-S number. ([choicely](https://www.choicely.com/blog/android-developer-verification-2026)) |
| Android developer verification | Registration opened Mar 31 2026 | Enforced from Sep 30 2026 in BR/ID/SG/TH, and globally in 2027. Play-verified developers are mostly covered already. Register the package name. ([choicely](https://www.choicely.com/blog/android-developer-verification-2026)) |

**Easy-to-miss money and admin steps:**
- **Apple:** sign the **Paid Applications Agreement** and add banking and tax details. Without them, IAP/RevenueCat products won't load.
- **Apple:** enroll in the **Small Business Program** for a 15% commission. It only applies after approval, so enroll before launch.
- **Apple EU:** declare **DSA trader status**. A trader's address and phone number are shown publicly; non-traders can't distribute in the EU.
- **Google:** set up the payments/merchant profile.
- **Google + RevenueCat:** create a service account with financial permissions and set up Real-time Developer Notifications (Pub/Sub).
- **Google:** accounts that sell IAP show a public developer address.

---

## 2. Platform technical gates that block uploads

- **Android target API 36 (Android 16)** has been required for new apps and updates since Aug 31 2026. The extension window ended Nov 1. Use a current Expo SDK that targets 36. Native code must meet the 16 KB page-size requirement. ([median.co](https://median.co/blog/google-plays-target-api-level-requirement-for-android-apps), [DEV](https://dev.to/dainyjose/google-play-requires-android-16-api-level-36-by-august-31-2026-react-native-migration-guide-1d51))
- **Android foreground services:** voice and video calls need `FOREGROUND_SERVICE_MICROPHONE`/`CAMERA` (or `phoneCall`) plus the Play Console **Foreground service declaration**, which includes a demo video. Android 13+ also needs the runtime `POST_NOTIFICATIONS` permission. If you don't use advertising ID, remove the `AD_ID` permission and declare "no ads".
- **iOS:**
  - Set `ITSAppUsesNonExemptEncryption: false` in `infoPlist` to skip export-compliance prompts.
  - Write clear `NSMicrophoneUsageDescription` and `NSCameraUsageDescription` strings.
  - Use `UIBackgroundModes: audio` only if the call keeps running in the background.
  - Add a privacy manifest (`ios.privacyManifests` in app.json). The Sentry, PostHog and RevenueCat SDKs ship their own.
- **iPad:** set `ios.supportsTablet: false` to skip iPad screenshots. Apple still runs iPhone apps on iPad during review, so the layout must not break there.
- **Age signals:** Texas SB 2420 has been enforced since **Jun 4 2026**. The Fifth Circuit stayed the injunction and SCOTUS denied the emergency petitions.
  - iOS: Apple's **Declared Age Range API** (iOS 26.2+) returns an age bracket.
  - Android: **Play Age Signals API**.
  - Use them to block under-18 users, and delete age data after the check.
  - There is no official Expo module for either API that I could confirm, so plan a small Expo Modules native wrapper. ([MacRumors](https://www.macrumors.com/2026/06/03/apple-app-store-texas-sb-2420/), [Apple news](https://developer.apple.com/news/?id=sg176nne), [TechTimes](https://www.techtimes.com/articles/319899/20260708/texas-app-store-age-law-stays-live-supreme-court-rejects-emergency-block.htm))

**Building on Windows with EAS:**
```bash
npm i -g eas-cli && eas login && eas init && eas build:configure
npx expo install expo-apple-authentication react-native-purchases react-native-purchases-ui expo-notifications
eas credentials -p ios          # EAS generates certs/profiles via your Apple login - no Mac needed
eas credentials -p android      # upload Google service-account JSON (cannot be done --non-interactive)
eas build -p all --profile production --auto-submit
eas submit -p android --latest  # eas.json submit.production.android.track: "alpha" = Closed testing
eas metadata:pull && eas metadata:push   # store.config.json; iOS-only historically - VERIFY
eas update --channel production --message "hotfix"
```
- Expo's current docs say the **first Play upload no longer has to be manual**. The app must exist in Play Console and the service-account key must be added. ([Expo docs](https://docs.expo.dev/submit/android/), [DEV 2026](https://dev.to/lucas_martin_8cb158b9a81b/eas-submit-in-2026-what-it-automates-what-it-doesnt-and-the-release-pipeline-that-covers-both-1m2d))
- **No Mac means no iOS Simulator.** Take iOS screenshots on a real iPhone running a TestFlight build, rent a cloud Mac, or compose them in Figma.

---

## 3. App Store review pitfalls for an AI companion with subscriptions

| Guideline | What gets you rejected | What to ship |
|---|---|---|
| **3.1.2 Subscriptions** | Missing title, length or price. Free trial shown more prominently than the billed price (enforced since about Jan 2026). No Terms (EULA) link **in the App Store description**. No Restore button. | The paywall shows plan name, period, price and per-unit price, trial terms, Restore, and Privacy + Terms links. Put the **EULA link in the description** (Apple standard EULA: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/). Subscription periods must be at least 7 days. **The first IAP must be submitted together with the binary.** ([develak](https://develak.com/blog/app-store-subscription-review/), [asoitis](https://asoitis.com/app-review/guideline-3-1-2-subscriptions), [Apple forums](https://developer.apple.com/forums/thread/809635)) |
| **5.1.1(i)/(v) Privacy and account deletion** | No privacy policy link in the app or in App Store Connect. Deletion only by email. Sign in with Apple tokens not revoked. | In-app "Delete account" that deletes the Supabase user, all chats and memories, and **calls Apple's `/auth/revoke`** from an Edge Function. Tell users that the subscription must be cancelled in the store. ([appflight](https://appflight.dev/learn/rejections/sign-in-with-apple-rejection-guideline-4-8/)) |
| **5.1.2(i) Third-party AI** | Sending chat, voice or images to Claude or a TTS vendor without naming them and getting consent. No way to withdraw consent. | An onboarding consent screen that names Anthropic and each voice vendor, plus a toggle and withdrawal path in Settings. Disclose the same in the privacy policy. ([ptkd](https://ptkd.com/journal/rejection-guideline-5-1-2-ai-data-sharing)) |
| **1.2 / 4.7 UGC and chatbots** | No filtering, reporting or blocking. AI-generated content counts as UGC (Nov 2025 and Oct 2026 updates). | A **"Report this message"** long-press on every AI message (also needed for Google, below), server-side moderation, a published contact email, and a way to reset or "block" a character. ([asohot](https://www.asohot.com/blog/apple-app-review-guidelines-ai-content/)) |
| **4.2 / 4.3(b) Minimum functionality / spam** | "Chat wrapper" apps, and apps "indistinguishable from what's already widely available" (4.3 revised Jun 8 2026). | Show the native differentiators in the review notes and screenshots: Rive character, voice/video call, editable memory, wardrobe, push check-ins. Don't use "Tolan" in your metadata. ([convertix](https://convertixdigital.com/en/blog/apple-guideline-4-3-spam-ai-built-apps), [ptkd](https://ptkd.com/journal/guideline-4-0-design-minimum-functionality-ai-wrapper)) |
| **4.8 Login** | Google sign-in offered without a privacy-preserving alternative, or the Sign in with Apple button less prominent than the others. | Make the Apple button equal or first, and handle private-relay email addresses. ([appsubmitter](https://www.appsubmitter.io/app-rejection-guides/app-store-guideline-4-8-login-services/)) |
| **4.5.4 Push** | Marketing or re-engagement pushes without opt-in. | Separate opt-in for proactive or promotional messages, with an in-app opt-out. |
| **2.5.19 (new)** | Hiding features during review and turning them on after approval with EAS Update or flags. | All features visible during review. Use OTA updates only for fixes. |
| **2.1 Completeness** | Reviewer can't get past the paywall or login. | Review notes with a demo account, where to find the report, delete and crisis flows, a sandbox purchase path, and a short screen recording of the voice/video call. |
| **Age rating** | Old questionnaire not updated. Deadlines: Jan 31 2026 for the earlier questionnaire, then the new **Dating and Relationships** and Shared Location questions from Nov 16 2026, due Jan 12 2027. AI chat counts toward how often mature content appears. | Answer honestly. For a companion, **override to 18+**. ([SoCast](https://www.socastdigital.com/2025/12/15/important-ios-app-age-rating-updates-required-by-january-31-2026/), [Dexerto](https://www.dexerto.com/entertainment/apple-introduces-new-18-age-restrictions-for-dating-apps-and-romantic-ai-companions-3424757/)) |

Context: Apple removed Talkie on Nov 25 2026, so companion apps are under active scrutiny. ([hitechedge](https://www.hitechedge.com/ai-companion-apps-age-verification-talkie-takedown/))

---

## 4. Google Play policy gates

- **AI-Generated Content policy.** Text chatbot apps are explicitly covered. You need an **in-app** report/flag feature; a mailto link or web form doesn't count. Restricted content must be prevented, and apps "primarily intended to be sexually gratifying" are banned. Rejections for this are widespread in 2026, so attach screenshots of the report flow in your submission. ([Developer Program Policy](https://support.google.com/googleplay/android-developer/answer/16933379?hl=en), [closetesting.in](https://www.closetesting.in/blog/google-play-generative-ai-policy-compliance-guide))
- **Account deletion.** You need an in-app path **and** a public web page (no app install required) where users can request deletion. Put that URL in the Data safety form. Deactivation doesn't count as deletion. ([Play Help 13327111](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en))
- **App content declarations:**
  - Data safety
  - Ads: none
  - IARC content rating
  - **Target audience: 18+ only.** This keeps you out of the Families policy.
  - Health apps declaration: don't claim mental-health treatment.
  - Foreground services
  - App access (demo login)
  - Advertising ID
  - (July 2026 PolicyBytes: anonymous/random-chat age gating doesn't apply to AI chat, but select the age group correctly.) ([daily.dev PolicyBytes](https://daily.dev/posts/google-play-policybytes---july-2026-policy-updates-7g08e7gsf))

---

## 5. Privacy labels and Data Safety for this stack

**Apple App Privacy label** (all items "linked to user", Tracking = **No** if there are no ad SDKs):
- **Contact Info:** Name, Email
- **User Content:** Audio Data (voice), Photos or Videos (only if camera frames leave the device during a video call), Other User Content (chats and memories), Customer Support
- **Identifiers:** User ID, Device ID (PostHog/RevenueCat)
- **Purchases:** Purchase History (RevenueCat)
- **Usage Data:** Product Interaction (PostHog)
- **Diagnostics:** Crash Data, Performance (Sentry)
- **Sensitive Info:** only if you deliberately store things like sexual orientation or health. Chats can contain these, so be conservative.

**Google Data safety:**
- Personal info: name, email, user IDs
- Messages: other in-app messages
- Audio: voice recordings
- Photos/videos: if used
- App activity: interactions, other user-generated content
- App info and performance: crash logs, diagnostics
- Financial info: purchase history
- Device or other IDs

Also answer: encrypted in transit = Yes; deletion request = Yes, with the URL. Service providers processing data on your behalf (Anthropic under its commercial terms, Supabase, Sentry) generally count as "collected", not "shared". **VERIFY** this against Anthropic's data-processing terms and your voice vendor's.

---

## 6. Legal and regulatory checklist for companion chatbots (US, EU, UK)

**California SB 243 (in force since Jan 1 2026; private right of action):** ([Jones Walker](https://www.joneswalker.com/en/insights/blogs/ai-law-blog/ai-regulatory-update-californias-sb-243-mandates-companion-ai-safety-and-accoun.html), [Gunderson](https://www.gunder.com/en/news-insights/insights/client-insight-california-sb-243-new-compliance-requirements-for-operators-of-ai-companion-chatbots), [CalMatters](https://calmatters.digitaldemocracy.org/bills/ca_202520260sb243))
- [ ] A **clear and conspicuous "this is an AI, not a human"** notice wherever a reasonable person could be misled.
- [ ] A statement in the app, listing and website that companion chatbots **may not be suitable for some minors**.
- [ ] A **suicide/self-harm protocol** using evidence-based detection that refers users to a crisis line. **Publish the protocol on your website.**
- [ ] Known minors (moot if you're 18+): a break and AI reminder every 3 hours, and no sexual content.
- [ ] Annual report to the Office of Suicide Prevention from **Jul 1 2027**. Start counting crisis referrals now, without storing message content.

**California SB 1119 "Adam's Law"** (signed Sep 10 2026; effective Jan 1 2027; main duties from Jul 1 2027): either determine every user's age or apply the child protections to everyone. Child defaults include **memory off, push off**, a 1 h session cap and a 2 h daily cap, parental controls, audits and age assurance. Gating to 18+ is the practical way out. ([ZwillGen](https://www.zwillgen.com/artificial-intelligence/adams-law-california-raises-the-bar-for-child-chatbot-protections/))

**New York GBL Art. 47** (since Nov 5 2025; up to $15k/day; applies to **all users**):
- [ ] An AI notice at the start of each interaction (at most once a day) **and at least every 3 hours** in continuing sessions.
- [ ] A crisis protocol that refers to services such as 988.
([Justia §1702](https://law.justia.com/codes/new-york/gbs/article-47/1702/), [MoFo](https://www.mofo.com/resources/insights/251120-new-york-and-california-enact-landmark-ai))

**EU AI Act Art. 50:**
- Chatbot disclosure has applied since **Aug 2 2026**. The Digital Omnibus (Reg. 2026/1744) did *not* delay Article 50.
- Machine-readable marking of AI output (50(2)): the grace period for systems already on the market ended Dec 2 2026. New systems must comply at launch, so add metadata or watermarks to any AI audio, images or video you export or share.
- Fines go up to €15M or 3%.
([Gibson Dunn](https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/), [Jones Walker](https://www.joneswalker.com/en/insights/blogs/ai-law-blog/yes-august-2-still-matters-the-eu-approved-a-high-risk-ai-delay-but-most-trans.html))

**GDPR:** chats about mental health are Art. 9 special-category data, so you need **explicit consent**. Also put DPAs and SCCs in place with Anthropic and your other vendors, plus a data retention policy.

**Other US rules:**
- **COPPA:** the amended rule's compliance date was Apr 22 2026. If you're 18+ only, the work is to enforce the age gate and say so in your Terms. ([privacylawmap](https://privacylawmap.com/blog/coppa-compliance-guide-2026))
- **FTC 6(b) inquiry** into AI companions (Sep 2025) shows enforcement interest. Avoid manipulative engagement and monetization, such as guilt-tripping push notifications or a paywall interrupting a crisis. ([FTC](https://www.ftc.gov/news-events/news/press-releases/2025/09/ftc-launches-inquiry-ai-chatbots-acting-companions))
- **Washington My Health My Data Act** (separate consumer-health consent) and the Illinois/Utah AI mental-health chatbot laws: from my own knowledge, not re-checked here (**VERIFY**). Never market the app as therapy.

**UK:** Ofcom says chatbots fall under the OSA when they are user-to-user, search or porn services, and it opened an investigation into an AI companion (Novi) over age checks. Keep the app 18+ and free of explicit content. ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/ofcom-investigates-ai-companion-chatbot-service))

**Crisis-resource implementation (meets SB 243, NY, Apple 1.2 and Play AI policy together):**
1. Server-side, in the Edge Function: a keyword/regex pre-filter plus a Claude classification of each user turn for self-harm risk.
2. On a hit: break character, show a crisis card with tap-to-call/text **988** (US), **text HOME to 741741** (Crisis Text Line), UK Samaritans **116 123**, and international lines via findahelpline.com, localized by storefront.
3. No paywall and no persona replies in that state.
4. Log a counter event with no message content.
5. Publish `/safety` (the protocol) and `/ai-disclosure` on your website.

**Documents you need** (generate with Termly or iubenda, then have a lawyer review, given the private right of action):
- Privacy Policy listing processors: Anthropic, Supabase, RevenueCat, PostHog, Sentry, voice vendor, Expo
- Terms of Service: 18+, not therapy or medical advice, acceptable use, AI limitations, arbitration
- Subscription terms
- AI disclosure and Safety/crisis protocol page
- Account-deletion page (Google requires it)
- Data retention policy
- Support URL and email

---

## 7. Store listing assets and ASO

**Apple:**
- **Screenshots:** sources disagree on which iPhone size is mandatory. Older 2026 guides say 6.9" (1320×2868, 1290×2796 or 1260×2736); Nov 2026 guides say **6.3" (1206×2622 or 1179×2556)**. **Upload both.** iPad 13" is 2064×2752 if you support tablets. PNG/JPEG, RGB, no transparency, up to 10 per set. ([screenshototter Nov 2026](https://screenshototter.com/blog/app-store-screenshot-sizes), [Adalo](https://studio.adalo.com/blog/app-store-screenshot-sizes-2026))
- **App preview video:** 15–30 s, up to 3 per locale, H.264 or ProRes, 30 fps. About 886×1920 portrait for large iPhones (**VERIFY** in App Store Connect).
- **Text fields:** name 30 characters, subtitle 30, keywords 100 (comma-separated, no spaces, don't repeat words from the name), promotional text 170 (editable without review).
- **Category:** Lifestyle or Entertainment rather than Health/Medical, which draws extra scrutiny.

**Google:**
- Icon 512×512 PNG; feature graphic 1024×500 (required); 2–8 phone screenshots (320–3840 px, aspect ratio no more than 2:1). Use at least 4 screenshots at 1080 px or more to be eligible for promotion.
- Video: YouTube URL.
- Title 30, short description 80, full description 4000 (indexed, so use keywords naturally).

**ASO basics:**
- The first 3 screenshots do most of the converting: show the character, voice call, memory and wardrobe.
- Launch in English (US), then localize keywords for UK, CA and AU.
- Apple: use Custom Product Pages for ads. Google: use Store Listing Experiments.
- Ask for ratings with `expo-store-review` after a positive moment, never after a crisis.

---

## 8. Time from code-complete to live on both stores

| Path | iOS | Android |
|---|---|---|
| **Typical** | Enrollment 1–2 days, TestFlight beta review about 1 day, App Review 1–2 days per round. AI companion + subscription usually means **1–3 rejections**, so **7–14 days** | Personal account: **28–35 days** (setup 2–3 days, 14-day test, production access up to 7 days, review up to 7 days) |
| **Compressed** | **3–5 days**: submit the day the build is ready, pre-empt the table in §3, write detailed review notes, ask for an expedited review only for a blocker | Organization account with an existing D-U-N-S: **5–10 days**. Personal account with the closed test **already running** before code-complete: production access about 7 days after code-complete |
| **Risk** | Holiday slowdown about Dec 19–26 (estimated); the Jan 12 2027 age-declaration deadline | D-U-N-S can take up to 30 business days. Low tester engagement leads to "more testing required" and a restart |

**How to compress:**
1. **Today:** open both store accounts, check D-U-N-S status, and sign the agreements and tax/bank forms on both stores. Enroll in Apple's Small Business Program.
2. **Today (personal Play account):** push the current build to the **Closed track** and recruit **15–20 testers** (friends or a Google Group) who will open the app every day. You can ship new builds to the track while the 14-day clock runs.
3. Build compliance into v1 rather than fixing it after rejections: report button, AI badge plus 3-hour notices, crisis card, AI-vendor consent screen, in-app delete plus Sign in with Apple revoke, compliant paywall, 18+ gate.
4. Use **TestFlight external testing**. The beta review is a cheap way to catch problems before App Review.
5. Prepare all metadata, privacy labels and Data safety answers before code-complete, and push them with `eas metadata:push` (iOS).
6. Launch **iOS first** (about 1 week). Android follows when production access is granted. Use **phased release** on iOS and a **staged rollout** on Play.
7. After launch, ship JS-only fixes with `eas update`. Don't use it to change features (2.5.19).

**Realistic target:** if you start the Play closed test and the accounts today and reach code-complete in about 2 weeks, expect **iOS live late December or early January** (holiday dependent) and **Android live mid-January 2027** on a personal account. With an organization account and an existing D-U-N-S, both stores could be live by about the first week of January.
