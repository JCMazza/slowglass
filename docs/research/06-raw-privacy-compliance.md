# 06 — Privacy and consent for a local-first, health-adjacent AI companion (US launch, GDPR-ready)

Research date: 2026-12-06. Workstream: privacy compliance (feeds W4 onboarding/settings, W3 model router, W6 legal site and store forms).

**How this was checked.** WebFetch failed (model access error), as it did in earlier rounds. Primary pages were fetched with `curl` and read as text instead. These were verified against the primary text:
- Apple App Review Guidelines.
- Apple App Privacy Details page.
- Google Play pages: Data safety help, User Data policy, AI-Generated Content policy, Health apps policy and Health apps declaration.
- Washington RCW 19.373 (MHMDA), sections .010–.100.
- Anthropic's Privacy Center retention article and the API data-retention doc.
- Expo `expo-age-range` docs and the Expo privacy-manifest guide.

Some sources were only reachable through web-search summaries: CA leginfo, Justia and LegiScan were behind bot walls or JS-only, and the rest are law-firm write-ups. Those findings are marked as such.

Labels used throughout:
- **VERIFIED** = read on the primary page today.
- **SECONDARY** = consistent across reputable secondary sources, primary text not read.
- **UNVERIFIED** = my inference or memory. Confirm with counsel or the primary source.

This is engineering research, not legal advice. The private rights of action under MHMDA (via the WA CPA) and CA SB 243 justify a paid privacy-counsel review of the final consent copy and policies before launch. That review is the one compliance cost we can't avoid.

---

## 0. TL;DR — the decisions this research forces

1. **Local-first does not make us "collect nothing".** Every cloud-LLM turn sends user content off the device.
   - Anthropic keeps API inputs and outputs for up to **30 days** by default (VERIFIED, Privacy Center). Flagged content is kept up to 2 years, and trust-and-safety scores up to 7 years.
   - So for Apple, chat content and health info are **"collected"**: Apple's test is access "longer than necessary to service the request in real time" (VERIFIED).
   - For Google they are **not "ephemeral"** (VERIFIED definition).
   - They are **not "shared"** on Google (service-provider exemption, VERIFIED), and not "shared" under MHMDA (processor exemption, VERIFIED).
   - Only an on-device model, or a provider zero-data-retention (ZDR) agreement, would change this. Anthropic ZDR is by separate agreement; whether a small startup is eligible is UNVERIFIED.
2. **No accounts removes two store obligations outright.** Apple 5.1.1(v) in-app account deletion and Google Play's in-app plus web account-deletion requirement apply only "if your app supports account creation" (both VERIFIED). We still ship "Erase everything" and a public data-rights web page, because MHMDA and CPRA-style rights and honest UX need them.
3. **Apple 5.1.2(i) consent must name the AI provider and be explicit, before the first send** (VERIFIED guideline text: "including with third-party AI, and obtain explicit permission").
   - In a model-agnostic architecture, consent is keyed to the set of **data recipients**, not to "AI" in general.
   - Every `ModelProvider` config entry carries a `dataRecipient` descriptor. On-device providers have `recipient: null` and need no third-party-AI consent.
   - Adding or swapping a cloud recipient means re-consent, and **cross-vendor fallback is allowed only to already-consented recipients**. This constrains the rate-limit/fallback design in founder requirement 5.
4. **Declining cloud AI must leave a useful app** (Apple 5.1.1(iv): "where possible, provide alternative solutions", VERIFIED).
   - Decline path: an on-device Hollis where the device supports it (Apple Foundation Models / Gemini Nano via the ModelProvider port), otherwise "Letters mode": rituals, logs, Field Notes and authored Hollis lines.
   - Rituals, logs, crisis help, export and erase never depend on cloud consent.
5. **Washington MHMDA applies to us even at tiny scale.**
   - "Small business" is still regulated; its compliance date was simply June 30, 2024 (VERIFIED).
   - "Collect" includes "infer, derive, or otherwise process … in any manner" (VERIFIED), so we treat even on-device processing of health data as collection.
   - Requirements: separate opt-in consent, not bundled with terms (VERIFIED); a **Consumer Health Data Privacy Policy linked from the website homepage** (VERIFIED); access/delete/withdraw rights within 45 days with no new account required (VERIFIED).
6. **Apple 5.1.3(ii): apps "may not store personal health information in iCloud"** (VERIFIED). This affects the founder's "user-owned E2E backup" idea:
   - Exclude the encrypted DB from iCloud device backup.
   - Make backup an explicit, user-initiated encrypted export file through the share sheet: the user chooses the destination, and we never write to iCloud ourselves.
   - On Android, cloud backup is allowed only when end-to-end encrypted (`disableIfNoEncryptionCapabilities="true"`, Android 12+; SECONDARY via Android docs summary).
   - Whether a passphrase-encrypted blob in iCloud breaches 5.1.3(ii) is UNVERIFIED; we avoid it by default.
7. **The Google Play AI-content report/flag must be in-app and reach the developer** (VERIFIED). With no server store, the flow is:
   - A per-report, user-confirmed POST to the Cloudflare relay goes into a tiny reports table (D1) with 90-day TTL and no install ID.
   - The user gets a receipt code, which is the only handle for deleting a report later.
   - Reports feed the eval regression suite after manual de-identification.
   - Apple 1.2 also wants "timely responses" and published contact info (VERIFIED).
8. **Crisis-referral counts** are needed for the CA SB 243 annual report from Jul 1, 2027 (SECONDARY) and for WA HB 2225 publication.
   - Send an **anonymous, content-free daily tally** with no install ID; the region comes from Cloudflare's edge header and the IP is never stored.
   - Disclose it in onboarding. It is de-identified data under MHMDA's definition, so we need a public no-reidentification commitment (VERIFIED definition).
9. **Age: use first-party `expo-age-range`** (VERIFIED: Expo SDK module wrapping Apple Declared Age Range and Play Age Signals).
   - Hard-block under 18 before any cloud call. Use a neutral DOB fallback.
   - From Jan 1, 2027, CA AB 1043 requires developers to **request** the OS/store age signal at download and launch. A received signal = actual knowledge (SECONDARY).
10. **Google Play:**
    - Complete the Health apps declaration (required of every app, VERIFIED).
    - The store description must say the app is not a medical device, does not diagnose, treat, cure or prevent any condition, and that users should consult a professional (VERIFIED).
    - Privacy policy on a public, non-geofenced, non-PDF URL (VERIFIED).
    - Prominent in-app disclosure plus affirmative consent, never inferred from back/tap-away (VERIFIED).
11. **Opt-in, unlinked analytics and crash reporting can be left off the Apple label** under the "Product Improvement Programs" optional-disclosure criteria (VERIFIED). Requirements: two clear options, no feature impact, changeable at any time, not linked to identity. Google has no such exemption; declare it as "optional".
12. **Apple 5.1.1(ix):** apps in healthcare or "that require sensitive user information" should be submitted by a **legal entity**, not an individual (VERIFIED). Enrol Apple and Google as an organization (LLC with a free D-U-N-S number). This also removes Google's 12-testers/14-days gate for personal accounts (see 04-launch-readiness).
13. **California CMIA risk (UNVERIFIED, needs counsel).** Civ. Code §56.06 deems some apps "designed to maintain medical information" for the user's management of a medical condition to be health-care providers. §56.06(d) does the same for mental-health digital services (AB 2089, SECONDARY). A GLP-1 shot log could arguably fall in.
    - Mitigations: local-first (we don't "maintain" the data; the user's device does), wellness-only positioning, and per-category control of what goes to the cloud.
    - A 2026 CA Supreme Court case (J.M. v. Illuminate) reportedly narrowed §56.06 (SECONDARY, opinion not read).

### What this changes in PLAN.md
- Drop Supabase anonymous auth, Sign in with Apple and Google sign-in, the Apple token-revoke flow, server `/account/delete`, `/export` and the magic-link web deletion. Replace them with on-device export/erase plus a static data-rights page.
- `consents` moves from a server table to a local append-only consent ledger (§7.4).
- Consent screens become recipient-driven (generated from provider config), not hard-coded "Anthropic".
- The privacy label drops Contact Info (name/email) and User ID. Identifiers shrink to an install/attestation token.
- `apps/web` hosts the Privacy Policy, the Consumer Health Data Privacy Policy (linked from the homepage), the SB 243 crisis-protocol page, the age-assurance page, the AI disclosure page, and a "Your data rights" page that needs no account.

---

## 1. What is still "collected" when the app is local-first

### 1.1 Data-flow inventory (target architecture)

| Data | Where it lives | Leaves device? | Who can read it off-device | Retention off-device | Store/legal characterization |
|---|---|---|---|---|---|
| Shot log, site rotation, check-ins, food-noise score, symptoms | Encrypted on-device DB (SQLCipher-class; key in Keychain/Keystore) | Only as **LLM context** if the user allows that category | Anthropic (processor) | ≤30 days default | MHMDA consumer health data. Apple "Health". Play "Health info". |
| Chat messages (user and Hollis) | On-device DB | Yes, each cloud turn | Relay (in memory only), Anthropic | Relay 0; Anthropic ≤30 days | Apple "Other User Content". Play "Other in-app messages". Also health data by content. |
| Field Notes (memory) | On-device DB | Relevant subset as context; extraction turns | Anthropic | ≤30 days | Same as above. Health-sensitivity notes are filterable per category. |
| Inferred health/mental state (classifier output, crisis flag) | On-device (if local classifier) or in the LLM response | Via the LLM turn | Anthropic | ≤30 days | MHMDA explicitly covers inferences "by any means, including algorithms or machine learning" (VERIFIED). |
| User's name, names of people in their life | On-device | **No**, if the pseudonymization proposal (§7.7) is adopted | — | — | Reduces linkability. Supports the "Not Linked to You" label. |
| Install token / App Attest or Play Integrity verdict | Device + relay KV (token-bucket state) | Yes | Us (Cloudflare KV) | Rolling, e.g. 35 days after last use | Apple "Device ID" (App Functionality). Play "Device or other IDs" (fraud prevention, security). |
| IP address | Not stored | Seen in transit by Cloudflare | Cloudflare (processor) | Per Cloudflare's own logs (UNVERIFIED for the free tier) | Do not log it in Workers. Disclose Cloudflare as infrastructure processor. |
| Report a message (user-initiated) | Reports table (D1) | Yes, on each explicit tap | Us | 90 days, then purge | Apple "Other User Content"; doesn't meet optional-disclosure criteria (no name shown). Play "Other user-generated content". |
| Crisis-referral tally | Aggregates (date, region, count) | Yes, anonymous | Us | Aggregates kept 3 years for reporting | De-identified (MHMDA .010(10)); needs a public no-reidentify commitment. |
| Subscription status | Store + RevenueCat (if used) | Yes | Apple/Google, RevenueCat | Per vendor | Apple "Purchase History". Play "Purchase history". |
| Crash/analytics (opt-in only) | — | Only if opted in | Crash/analytics vendor | Per vendor | Apple: optional to disclose if all PIP criteria hold. Play: declare as optional. |
| Encrypted backup file (user-initiated) | User-chosen location | User's action | Nobody but the user (passphrase key) | User-controlled | Play: E2E-encrypted data is out of scope (VERIFIED). Apple: user-directed export; never written to iCloud by us. |
| Local notifications | Device OS | No (scheduled locally) | — | — | No push token is collected. That drops another identifier. |

### 1.2 Definitions that decide the labels (all VERIFIED)
- **Apple "collect":** data is transmitted off the device in a way that lets you or your third-party partners access it for longer than needed to service the request in real time. The Anthropic 30-day window makes this "collect". A stateless relay alone would not.
- **Apple "linked":** data is linked unless direct identifiers are stripped before collection and you never try to re-link it. Note: "Personal Information" and "Personal Data" under privacy laws are considered linked. Free-text chat that contains a real name is arguably personal data, hence the pseudonymization proposal in §7.7.
- **Apple optional disclosure, Product Improvement Programs:** use is only to improve the app; the user opts in through a UI offering two clear options; the choice doesn't affect features or price; the setting can be changed any time; the data is not linked to identity; and it's not used for tracking, ads, personalization or other purposes.
- **Google "ephemeral":** kept only in memory, no longer than needed to service the request in real time. Ephemeral data must still be entered in the form but is not shown publicly.
- **Google out of scope:** data processed only on the device, and E2E-encrypted data unreadable by anyone but sender and recipient, including the developer.
- **Google "sharing" excludes:** service providers acting on your instructions; user-initiated transfers; transfers with prominent disclosure plus consent; and anonymized data.

### 1.3 What local-first buys us legally
- **No account-deletion duty** on either store (VERIFIED scope), and a much smaller rights-request burden. Most rights are self-serve on the device.
- **Breach exposure falls sharply.**
  - There is no central PHR store, so an FTC HBNR "breach of security" (2024 rule: unauthorized acquisition or disclosure of *unsecured* PHR identifiable health information) has almost nothing to attach to server-side (SECONDARY).
  - On-device data is encrypted at rest. Whether HBNR's "unsecured" definition gives a safe harbor for encrypted data is UNVERIFIED, as is its exact text.
- **Bankruptcy/insolvency clause is trivially true:** we don't hold chats. (Character.AI's attempted chat sale is the cautionary tale; see 01-raw-compliance.)
- **Subpoenas and law-enforcement requests:** we have nothing to produce except reports and aggregates. The provider holds ≤30 days. Say so honestly in the policy.
- **What local-first does not buy:** the LLM provider's retention, the need for named-provider consent, MHMDA consent, and SB 243/NY disclosures and crisis protocol. All still apply.

---

## 2. Apple App Store

### 2.1 Guidelines (VERIFIED text, paraphrased)
- **5.1.1(i)** The privacy policy link must be in App Store Connect and easy to reach in the app. The policy must:
  - say what is collected, how, and all uses;
  - confirm that third parties give equal protection;
  - explain retention and deletion, and how to revoke consent or request deletion.
- **5.1.1(ii)** Consent is required even for "anonymous" data. Paid features must not depend on granting data access. Users need an easy way to withdraw consent.
- **5.1.1(iii)** Collect only what's needed (data minimization).
- **5.1.1(iv)** Don't manipulate, trick or force consent. Where possible, offer alternatives to users who decline.
- **5.1.1(v)** No login unless the app has significant account-based features. Account deletion applies *if the app supports account creation*. With no accounts, this doesn't apply.
- **5.1.1(ix)** Health-care apps and apps requiring sensitive information should be submitted by a legal entity.
- **5.1.2(i)** Disclose where data is shared with third parties **including third-party AI**, and get explicit permission first. The app may not require system features such as push in order to work.
- **5.1.2(ii)** Repurposing data needs fresh consent.
- **5.1.3(i)** Health data may not be used for advertising or marketing; disclose the specific health data collected. **5.1.3(ii)** No personal health information may be stored in iCloud.
- **1.2** UGC and **AI content creation apps** need four things: filtering, a reporting mechanism with timely responses, the ability to block abusive users, and published contact info. For an AI-only companion, "block" maps to:
  - "Strike this topic" / topic boundaries;
  - "Rest this conversation thread";
  - reset Hollis's persona to its pinned version.
  - Make this explicit in the review notes (UNVERIFIED whether reviewers accept it, but it's the common pattern).
- **4.7** Chatbots are allowed; you are responsible for their output.

### 2.2 App Privacy label: proposed answers (cloud AI on; Anthropic standard retention; no ads, no tracking)

| Apple category → type | Collected? | Purposes | Linked? | Tracking |
|---|---|---|---|---|
| Health & Fitness → Health | Yes (via LLM context) | App Functionality | **Not linked**, if §7.7 pseudonymization ships and no identifiers go to Anthropic. Otherwise **Linked** (conservative). Counsel decides. | No |
| User Content → Other User Content (chat, Field Notes in context, reports) | Yes | App Functionality | Same as above | No |
| Identifiers → Device ID (install token, attestation) | Yes | App Functionality (fraud prevention and security are included in Apple's App Functionality definition) | Linked (conservative: it *is* an identifier) | No |
| Purchases → Purchase History | Yes, if RevenueCat or a server-side receipt check is used | App Functionality | Linked (to the store's anonymous ID) | No |
| Diagnostics, Usage Data | Only with opt-in | Analytics | Not linked | No. Omitting is allowed if all Product Improvement Program criteria are met; declaring is safer if any criterion fails. |
| Contact Info, Location, Contacts, Browsing, Search, Financial, Sensitive Info | No | — | — | — |

Rules for keeping the label honest:
- Generate the label from an **SDK inventory file** (`privacy/inventory.yaml`) that W6's `store-check.ts` diffs against `package.json` native deps and the aggregated `PrivacyInfo.xcprivacy` files.
- Any new SDK fails CI until the inventory is updated.
- If a ZDR agreement is ever signed *and* no other cloud retention exists, re-evaluate "Not Collected" for Health and User Content.

### 2.3 PrivacyInfo.xcprivacy
- Expo: set `expo.ios.privacyManifests` in app config. Required-reason API categories include UserDefaults, file timestamp, system boot time, disk space and active keyboard. Expo SDK packages ship their own PrivacyInfo files, but Apple doesn't always parse manifests from static CocoaPods, so copy dependencies' reasons into the app config (VERIFIED, Expo guide modified 2026-12-02).
- Contents:
  - `NSPrivacyTracking: false`
  - `NSPrivacyTrackingDomains: []`
  - `NSPrivacyCollectedDataTypes`, mirroring §2.2
  - `NSPrivacyAccessedAPITypes`: aggregated from every `node_modules/**/ios/**/PrivacyInfo.xcprivacy`. Common reason codes: UserDefaults `CA92.1`, file timestamp `C617.1`, boot time `35F9.1`, disk space `E174.1`. These codes are from memory (UNVERIFIED); copy them from each pod's manifest, not from this doc.
- Whether Expo's `privacyManifests` key supports `NSPrivacyCollectedDataTypes` and `NSPrivacyTracking` as well as accessed-API types is UNVERIFIED. If not, add a small config plugin that writes the full file. That is W6/O-owned config.
- CI: a script unions all dependency manifests, fails on any accessed-API category missing from the app manifest, and fails if any collected type is absent from `inventory.yaml`.

### 2.4 Age (Apple)
- Use **Declared Age Range** via `expo-age-range` (VERIFIED: needs the entitlement `com.apple.developer.declared-age-range` and Xcode 26+; on iOS the consent prompt is part of `requestAgeRangeAsync`).
- Request thresholds `{ threshold1: 13, threshold2: 16, threshold3: 18 }`. These bands match the AB 1043 brackets and give finer information if minors are ever served.
- Where sharing is mandatory or automatic (Texas accounts since Jun 4 2026, Brazil), the answer is authoritative. Elsewhere the user may decline, so fall back to the neutral DOB entry (SECONDARY on regional behaviour).
- Apple's Nov 2026 age-rating declarations (AI companion questions, "Dating and Relationships" descriptor) are due Jan 12 2027. See 01-raw-compliance and 04-launch-readiness. Keep Hollis platonic; rate 18+.

---

## 3. Google Play

### 3.1 Policies (VERIFIED)
- **User Data: Prominent Disclosure & Consent.** The disclosure must:
  - be inside the app, in normal use, not only in the policy;
  - describe the data and how it's used or shared;
  - not be bundled with unrelated disclosures;
  - come immediately before the consent request.

  Consent must be an affirmative action (tap or checkbox). Back, home or tapping away is never consent; nothing may auto-dismiss; consent must come before any collection. Google's suggested template is "[App] collects/transmits/syncs/stores [data] to enable [feature], [scenario]".
- **No sale** of personal and sensitive data. Transfers to service providers and user-initiated transfers are allowed.
- **AI-Generated Content.** Text-to-text chatbots are explicitly covered. Apps must prevent Restricted Content, and must offer an **in-app** report/flag to developers without leaving the app. Developers should use reports to inform filtering and moderation.
- **Health apps.**
  - Every app completes the Health apps declaration, including closed and open testing tracks.
  - A privacy-policy link goes in the Console *and* in the app, on a public, non-geofenced URL that is not a PDF.
  - Non-device health apps need a disclaimer in the description (not a medical device; doesn't diagnose, treat, cure or prevent; consult a professional).
  - Unused health permissions must be removed.
- **Account deletion:** only applies if users can create an account in the app. N/A for us. If a future cloud-sync account is ever added, this applies with an in-app path *and* a web resource.

### 3.2 Data safety form: proposed answers
- **Collected:**
  - Health and fitness → Health info.
  - Messages → Other in-app messages.
  - App activity → Other user-generated content (Field Notes, reports).
  - Device or other IDs.
  - Financial info → Purchase history (if RevenueCat or a server-side receipt check is used).
  - App info and performance → Crash logs and Diagnostics: **optional**, only if the user opts in.
- **Purposes:** App functionality. Device IDs also get Fraud prevention, security and compliance. Diagnostics get Analytics.
- **Optional vs required:** cloud chat data is **optional**, because the user can decline and keep using the app.
- **Shared:** **none**. Anthropic, Cloudflare and RevenueCat are service providers processing on our instructions.
- **Ephemeral:** no for chat and health (provider retention). Yes for anything that only passes through the relay.
- **Encrypted in transit:** Yes.
- **Users can request deletion:** Yes (in-app "Erase everything", plus a data-rights web page for reports).
- **E2E backup:** if we ever host passphrase-encrypted backup blobs, they are out of Data safety scope, but **only** if no intermediary, including us, has the keys (VERIFIED condition).

### 3.3 Age (Google)
- `expo-age-range` wraps the **Play Age Signals API**. On Android, call `requestAgeSignalsAccessAsync()` first and continue only if it returns `'SHARED'` (VERIFIED, Expo docs).
- The API returns data only where Play is legally required to provide it: Texas accounts since late May 2026, Brazil since Mar 17 2026, more states over time (SECONDARY).
- Since v0.0.4 the library uses tiers instead of `userStatus` (SECONDARY). Test with `setFakeAgeSignals`, which works in debuggable builds only (VERIFIED).
- Age-signal data may be used only for age-appropriate experiences and legal compliance (SECONDARY via 01-raw-compliance). Keep it on the device and never send it to the LLM or telemetry.

---

## 4. US state and federal law

### 4.1 Washington My Health My Data Act (RCW 19.373), all VERIFIED unless noted

**Who it covers:** any legal entity that conducts business in WA or targets WA consumers, and determines purposes and means. A **small business** is still regulated: under 100k consumers/yr, or under 50% of revenue from consumer health data and under 25k consumers. A "consumer" is a WA resident *or* anyone whose consumer health data is collected in WA.

**What counts as consumer health data (CHD):**
- Personal information linked or reasonably linkable to a consumer that identifies past, present or future physical or mental health status.
- This explicitly includes "use or purchase of prescribed medication", symptoms, bodily functions and measurements, and interventions, and anything **inferred or derived "by any means, including algorithms or machine learning"**.
- So GLP-1 use, doses, side effects, weight, food noise, mood, and Hollis's inferences are all CHD.

**What "collect" means:** "buy, rent, access, retain, receive, acquire, infer, derive, or otherwise process consumer health data in any manner". Whether on-device-only processing by our code counts as *our* collection is legally open (UNVERIFIED). Design as if it does.

**Consent rules:**
- Consent must be a clear affirmative act: freely given, specific, informed, opt-in, unambiguous.
- It may **not** be obtained through a general terms acceptance, through hover, mute, pause or close, or through deceptive design. "Deceptive design" means UI that subverts or impairs autonomy.

**§.030 Collection:**
- Collection is allowed (a) with consent for a specified purpose, or (b) to the extent *necessary to provide the requested product or service*.
- Sharing requires consent "separate and distinct" from collection consent, or necessity.
- Consent requests must disclose:
  - the CHD categories;
  - the purpose and the specific ways the data is used;
  - the categories of recipients;
  - how to withdraw.
- No discrimination for exercising rights.

**Sharing:** "Share" **excludes** disclosure to a processor to provide goods or services consistent with the disclosed purpose. Anthropic is a processor under its DPA (SECONDARY: the DPA is auto-incorporated into the Commercial Terms, with Anthropic as processor and SCCs included). So MHMDA does not *require* a separate sharing consent for the LLM. We still collect explicit consent naming Anthropic for Apple 5.1.2(i), and it doubles as MHMDA-grade disclosure.

**Processors (§.060):** a binding contract with processing instructions is required. The processor must stay within the instructions or it becomes a regulated entity itself. Anthropic's DPA and Commercial Terms meet this (SECONDARY); Cloudflare's DPA does too (UNVERIFIED, check the self-serve DPA).

**§.020 Consumer Health Data Privacy Policy** must clearly and conspicuously disclose:
- the CHD categories and purposes, including how the data is used;
- the categories of sources;
- the categories of CHD shared;
- the categories of third parties and specific affiliates it is shared with;
- how to exercise rights.

It must be **prominently linked from the homepage**. New categories or purposes require disclosure plus affirmative consent first.

**§.040 Rights:**
- Confirm and access, including a list of all third parties and affiliates the data was shared with or sold to, with contact info.
- Withdraw consent.
- Delete, which includes notifying processors. Backups may delay deletion by up to 6 months.
- Respond within 45 days, extendable once by 45. Free twice a year.
- Requests may **not** require creating a new account. There must be an appeal process (section text truncated in my extract; UNVERIFIED detail).

**Other duties:**
- **§.050 Security:** least-privilege access and reasonable safeguards.
- **§.070 Selling** requires a signed authorization valid for one year. We never sell, and we say so.
- **§.090 Enforcement:** a violation is a per-se Consumer Protection Act violation, which gives a private right of action.

**What this means for the build:**
- A dedicated health-data consent screen, separate from Terms (§7, screen C1).
- Per-category controls over which health data may go to the cloud.
- Withdrawal in Settings.
- A homepage-linked CHD policy.
- An in-app "Who has seen my data" view, which serves the access right (§7.6).
- Deletion = on-device erase, plus deletion of any report the user identifies by receipt code. Anthropic deletes within its 30-day window, and the policy says so. Whether we must "notify" Anthropic of deletion even though its retention auto-expires is UNVERIFIED; the policy should state the auto-expiry.

### 4.2 California
- **SB 243 (B&P §§22601–22606), in force Jan 1 2026.** Private right of action, ≥$1,000 per violation (SECONDARY).
  - **§22602(a):** a clear and conspicuous notice that the chatbot is AI and not human, wherever a reasonable person could be misled. A talking tortoise reduces but does not remove this; we show the notice anyway.
  - **§22602(b):** a protocol to prevent suicide and self-harm content, including referral to crisis services. **Publish the protocol details on the website.**
  - **§22602(c):** known-minor duties, including 3-hour break and AI reminders. One secondary source says SB 1119 deleted (c)(1)–(3) from Jan 1 2027 (UNVERIFIED). Moot for us at 18+.
  - **§22603:** annual report to the Office of Suicide Prevention from Jul 1 2027 on crisis-referral notifications issued. Needs the anonymous tally (§8.2).
  - **§22604:** disclose "on the application, the browser, or any other format" that companion chatbots **may not be suitable for some minors**. Put it in onboarding, Settings → About, and the store description.
- **SB 1119 "Adam's Law" (from Jan 1 2027 for age assurance) and AB 1043 Digital Age Assurance Act (operative Jan 1 2027)** (SECONDARY):
  - A developer must request an age signal from the OS or app store when the app is downloaded and launched.
  - A received signal = actual knowledge of age range across platforms.
  - The signal is the primary age indicator unless clear and convincing internal information contradicts it. Our in-chat minor-signal detection must therefore route to the age re-check, not be ignored.
  - Good-faith reliance creates a presumption of compliance.
- **CCPA/CPRA:** applies if any one of these holds (SECONDARY):
  - gross revenue over $26,625,000 (2025–26 CPI-adjusted);
  - buying, selling or sharing the PI of ≥100k CA consumers or households;
  - ≥50% of revenue from selling or sharing PI.

  A local-first startup with no sale or sharing is **likely out of scope at launch** (UNVERIFIED: the 100k prong's wording differs between sources). Design to CPRA anyway (sensitive-PI limits, notice at collection, no sale or share) so crossing the threshold costs nothing.
- **CMIA §56.06** deemed-provider risk: see TL;DR item 13 (UNVERIFIED, counsel).

### 4.3 New York
- **GBL Art. 47 §1702, effective Nov 5 2025.** A clear and conspicuous notice that the user is not communicating with a human:
  - at the **beginning of any AI companion interaction** (need not exceed once per day);
  - **at least every three hours** in continuing interactions.

  It applies to all users. §1703: the AG can impose up to $15,000/day (SECONDARY, nysenate.gov text quoted in summaries). §1701 requires the crisis protocol.
  - The stricter wording sometimes cited (16-pt bold capitals, "unable to feel human emotion") came from the earlier AB 6767 bill version, not the enacted text (SECONDARY).
  - Our copy still says Hollis is a computer program, which is cheap insurance.
- **NY Health Information Privacy Act:** S929 was vetoed Dec 19 2025. A revised S9269/A10357, modelled on MHMDA, was reintroduced in 2026 and advocates are pressing for signature as of late Nov 2026. Its status is **UNVERIFIED and on the watch list**. Our MHMDA-grade design should carry over with minor changes.

### 4.4 Other states (UNVERIFIED unless noted, low incremental work)
- Nevada SB 370 and Connecticut's consumer-health-data provisions resemble MHMDA. Connecticut's may apply regardless of size thresholds. MHMDA-grade consent satisfies both.
- Comprehensive state privacy laws (VA, CO, CT, TX, OR and others) require **opt-in consent for sensitive (health) data**. Most have thresholds we won't meet early. Texas's TDPSA applies to non-small businesses, and its small-business carve-out still bans selling sensitive data without consent.
- Companion-chatbot statutes taking effect Jan 1 2027 (WA HB 2225, OR SB 1546) and Jul 1 2027 (NE, ID, GA) require AI disclosure, crisis protocol, published referral counts (WA), and a **ban on manipulative engagement** (WA). See 01-raw-compliance §2.
- AI-therapy bans: IL, NV, ME, RI, TN; UT HB 452. Never position Hollis as therapy.

### 4.5 Federal
- **FTC HBNR (2024 amendments, effective Jul 29 2024)** (SECONDARY):
  - Health and wellness apps are covered.
  - A "breach" includes **unauthorized disclosure**, such as sharing contrary to your privacy promises or repurposing data.
  - Consent obtained via dark patterns isn't authorization.
  - Notify the FTC alongside individuals within 60 days when 500+ people are affected.

  The real risk is an SDK quietly sending health-adjacent events. Mitigations: the privacy canary test and the SDK inventory gate.
- **COPPA:** we are a general-audience 18+ service. COPPA turns on actual knowledge of under-13 users. AB 1043 signals create actual knowledge (SECONDARY). So under-13 (and under-18) signals must block **cloud** transmission before any personal data leaves the device.
- **FTC Act §5:** privacy claims must match reality. Never say "nothing leaves your phone" while cloud AI is on.

### 4.6 GDPR-ready (EU not at launch; geo-limit storefronts)
Mostly general knowledge of a stable law. Chat about health is Art. 9 special-category data, so the processing ground is **explicit consent** (Art. 9(2)(a)). The consent design in §7 is already granular, specific, freely given (there's an alternative path) and withdrawable.

Before an EU launch:
- a DPIA;
- an Art. 27 EU representative;
- Art. 30 records;
- age gate set to the national age (13–16);
- an EU AI Act Art. 50 disclosure (already built);
- transfer mechanism: SCCs in Anthropic's DPA (SECONDARY), plus Cloudflare's DPA.

Local-first maps neatly onto the GDPR rights:
- Art. 15 access and Art. 20 portability → Export.
- Art. 17 erasure → Erase everything.
- Art. 25 → data protection by design.

The 30-day provider retention is the one item to document in the DPIA and Art. 13 notice.

---

## 5. Model-agnostic consent (founder requirement 4 meets 5.1.2(i))

### 5.1 `DataRecipient` descriptor on every provider config entry (proposal for `packages/contracts`, owned by O)
```ts
// packages/contracts/src/privacy/data-recipient.ts (proposal)
export const DataRecipient = z.object({
  id: z.string(),                       // 'anthropic', 'openai', 'self-hosted-hollis', ...
  legalName: z.string(),                // shown verbatim in consent UI: 'Anthropic, PBC'
  role: z.enum(['processor']),          // we only ever use processors; anything else = blocked
  location: z.enum(['on-device', 'us', 'eu', 'other']),
  retentionDays: z.number().int().min(0), // 0 only with ZDR/on-device; Anthropic standard = 30
  trainsOnData: z.literal(false),       // contract invariant; providers that train cannot be configured
  policyUrl: z.string().url(),
  dpaInPlace: z.literal(true),
});
export const ProviderPrivacy = z.object({
  recipient: DataRecipient.nullable(),  // null => on-device, no third-party-AI consent needed
  modalities: z.array(z.enum(['text', 'image', 'audio'])),
});
```

**Invariants enforced by the router (W3), all O(1) per turn:**
1. **Pre-dispatch check.** `ConsentLedger.isGranted('ai.cloud', recipient.id, recipientDisclosureVersion)` runs before any network call. It is a `Map<string, ConsentState>` lookup keyed `${purpose}:${recipientId}`. If it fails → typed error `ConsentRequired { recipientId }` → the UI routes to the on-device or Letters fallback. It never throws past the boundary.
2. **Fallback chains** (for 429/529 handling) are filtered **at config-load time** to consented recipients. This is O(k) for k providers, once per consent change, not per turn. Same-vendor fallback (e.g. a smaller Claude model) needs no new consent. A cross-vendor hop that isn't consented is silently skipped, not prompted mid-conversation, so Hollis still finishes his thought on a consented or on-device path.
3. **Modality gate.** Sending an image or audio requires `modalities` to include it *and* a modality-specific grant (`ai.cloud.image`), requested just in time at first use.
4. **Disclosure versioning.** `recipientDisclosureVersion` is a hash of (legalName, retentionDays, location, trainsOnData). If a provider changes retention or location, the hash changes and consent must be re-collected. This also handles Apple 5.1.2(ii) repurposing.
5. **CI gate.** A unit test iterates over all provider configs and fails if any cloud provider lacks a recipient descriptor, or if `trainsOnData !== false`.

### 5.2 Re-consent triggers
- A new cloud recipient is added to the active route or fallback chain.
- An existing recipient's disclosure hash changes.
- A new data category is sent to the cloud (MHMDA §.020(1)(c)–(d), VERIFIED).
- A new purpose, e.g. using reports for training. We never do that; it's listed only for completeness.
- The privacy-policy major version changes and adds a category or purpose. A minor wording edit needs only a notice, not re-consent (UNVERIFIED nuance).

UX: a single brass "seal" card, never a modal wall mid-chat. The current turn completes on the existing consented route. The card appears after the turn.

---

## 6. Rights handling with no accounts

| Right / store need | Mechanism | Complexity |
|---|---|---|
| Access / portability (MHMDA, GDPR Art. 15/20) | **Export**: a streaming JSON writer (schema-versioned) plus an optional printable PDF "bound notebook", delivered through the OS share sheet | O(n) time, O(1) extra memory (row cursor; never load the whole DB) |
| List of recipients (MHMDA §.040(1)(a)) | **"Who has seen my data"** screen. A local append-only disclosure log of (recipientId, day, count of turns, categories sent) aggregated per day, fed from the router. | O(1) per turn (increment a per-day counter in a `Map` flushed to the DB in the turn transaction). Screen is O(days × recipients). |
| Delete | **Erase everything**, in this order: (1) crypto-shred by deleting the DB key from Keychain/Keystore, so data is unrecoverable at once; (2) delete the DB, caches and exported temp files; (3) cancel all scheduled local notifications; (4) clear SecureStore; (5) POST `/v1/forget-install` to the relay to drop the token-bucket record. Plus an explanation of what we can't delete: provider copies auto-expire within 30 days, and the subscription must be cancelled in the store (show a deep link). | O(1) for irrecoverability; O(files) cleanup |
| Topic or item forget | Already in plan (Strike, topic wipe, tombstones), now local | O(m) per matched notes via an inverted index on topic tags |
| Withdraw consent | Settings → Privacy → per-purpose switches. They take effect on the next turn. Turning off `ai.cloud` doesn't delete local data; that's offered separately. | O(1) |
| Requests without the app (MHMDA: no new account required) | Static **"Your data rights"** page with no form that collects personal data. It explains what we hold (nothing, except reports by receipt code and anonymous tallies), gives an email for report-deletion requests by receipt code, and covers the appeal process. | — |
| Store "deletion URL" fields | Google: not required (no accounts). Apple: no field. Provide the rights page anyway. | — |

---

## 7. Consent-flow spec (for W4; copy for founder and counsel review)

### 7.1 Principles
- **Order:** price (the Door) → age → AI disclosure and the "not for minors" notice → health-data consent → cloud-AI consent → the Sitting. **No personal data leaves the device before step 5.**
- **Every consent screen:**
  - has two equal-weight choices (no pre-ticked boxes, no confirm-shaming, no hiding "Not now");
  - gives the *specific* data, purpose, recipient (legal name), retention, and how to withdraw;
  - is not bundled with Terms (MHMDA);
  - meets the Google prominent-disclosure format (VERIFIED).
- **Declining never blocks the app.** It routes to a defined alternative (Apple 5.1.1(iv); MHMDA non-discrimination).
- **Crisis help, export, erase and the privacy policy** are reachable from every consent screen and are never metered or paywalled.
- **Typography:** "a well-made book, not a legal wall" (02-concept). Brass is reserved for consent seals. A layered disclosure gives a one-paragraph summary plus "Read the full notice", which links to the in-app policy screen and doesn't leave the app.

### 7.2 Screens

**S1. Age** (no consent; a disclosure)
- Call `AgeRange.requestAgeSignalsAccessAsync()` on Android, then `requestAgeRangeAsync({threshold1:13, threshold2:16, threshold3:18})`.
- Result handling:
  - `lowerBound ≥ 18` → continue.
  - `< 18` → the "Glasshouse is closed to under-18s" screen, with crisis resources still visible and an appeal path (re-run the OS signal; email support).
  - No signal or declined → neutral DOB picker (year then month; no default year; no "you must be 18" hint above the picker).
- Persist only `{ageGate:'adult'|'blocked', source:'os'|'dob', checkedAt}` locally. On iOS, store it in Keychain so the block survives reinstall (UNVERIFIED that Keychain persistence across delete/reinstall still holds). Never store the DOB.

**S2. "Hollis is an AI"** (NY §1702, CA §22602(a) and §22604, EU Art. 50)
Draft copy:
> Hollis is an AI — a computer program, not a person. He can be wrong. He is not a doctor or a therapist, and he will never give dosing advice. Companion chatbots may not be suitable for some minors. If you are ever in danger, the crisis card is always one tap away.

There is one button, **I understand**. This is a disclosure acknowledgment, not consent. It also sets `lastAiDisclosureAt`; see §7.5 for the timer.

**S3. Health data on this phone** (MHMDA collection consent C1)
> **Your health notes stay on this phone.**
> Slowglass can keep a private record of your medicine (name, dose day, injection site), side-effects, appetite and "food noise", mood check-ins, and anything health-related you tell Hollis — plus what Hollis infers from them. We use it only to run your Glasshouse: your shot log and rituals, the Week Dial patterns, and Hollis remembering how you are. It's encrypted on this device. We don't sell it, ever, and we don't use it for ads.
> You can turn this off, export it, or erase it any time in Settings → Privacy.
> [ Keep health notes ]  [ Not now ]

- If declined: health logging is off, the Potting Shed shows a "locked drawer" explaining why, and Hollis is instructed not to keep health notes (memory extractor drops sensitivity=health). Chat still works.
- Grant event: `C1 health.local v1`.

**S4. Talking with Hollis's thinking service** (Apple 5.1.2(i) + MHMDA disclosure; C2)
Generated from the active route's `DataRecipient`s, so a provider swap updates the copy automatically.
> **To answer you, Hollis's thinking happens on Anthropic's servers.**
> When you write to Hollis, your message, the notes he needs to reply (for example, that Thursday is your shot day), and his character sheet are sent to **Anthropic, PBC** (the maker of Claude) through our relay, which stores nothing. Anthropic is our service provider: it may not use your words to train its models, and it deletes them within **30 days** (longer only if a message is flagged for safety review or the law requires it).
> Your name and the names of people you mention are replaced with placeholders before sending. [if §7.7 ships]
> **Choose what Hollis may bring along:** ☐ Shot log & side-effects ☐ Mood & food-noise check-ins ☐ Health-related Field Notes *(each unticked by default; ticking is optional)*
> If an occasional safety tally is sent (when Hollis shows crisis resources), it contains no words and no ID — California law requires us to report how often.
> [ Let Hollis think with Anthropic ]  [ Keep everything on this phone ]

The two buttons are equal weight. "Keep everything on this phone" does this:
- If on-device Hollis is available (capability probe through the ModelProvider port), show "Hollis will think on your phone. He'll be a bit quieter and slower — you can change this later." Parity caveat: on-device models are smaller, so expect lower quality on long memory and Table Talk. That is a product trade-off, not a compliance one.
- Otherwise use **Letters mode**: rituals, logs, Field Notes you write yourself, and authored Hollis lines (no generation).

Grant events:
- `C2 ai.cloud:anthropic v<hash>`
- `C2a ai.cloud.context.shotlog`, `C2b …checkins`, `C2c …healthnotes`, one per tick

On the tally line: Apple 5.1.1(ii) requires consent even for anonymous data (VERIFIED), so the tally is disclosed here. If the user declines cloud AI, the tally is **still** sent, as a content-free count. Disclose that on S2 as well; counsel should confirm the legal basis (UNVERIFIED). The alternative is to send the tally only with C2, but then SB 243 counts would undercount local-only users.

**S5. Just-in-time consents** (at first use, never in onboarding)
- **Notifications:** an OS pre-prompt explaining that notification text is content-free ("A note from Hollis is on the doormat"). A detailed-text opt-in lives in Settings.
- **Photos to Hollis** (future VLM): `ai.cloud.image:<recipient>`.
- **Voice** (v1.1): `ai.cloud.audio:<recipient>`, naming the STT/TTS vendors. No voiceprints (BIPA, see 01-raw-compliance).
- **Help improve Slowglass** (crash reports and anonymous usage): two clear options, default unselected, no feature impact, unlinked. This keeps it inside Apple's PIP optional-disclosure criteria (VERIFIED).
- **Cloud backup:**
  - On Android, opt in to OS cloud backup only where E2E is available.
  - On iOS, offer "Make an encrypted backup file" (passphrase plus recovery phrase), which opens the share sheet. The DB file has `NSURLIsExcludedFromBackupKey` set, per Apple 5.1.3(ii).

### 7.3 Settings → Privacy ("The Brass Drawer")
- A per-purpose switch for each of C1, C2, C2a–c, image, audio, improve, and detailed notifications. Each shows "granted on <date>, notice v<x>" and links to its notice.
- **Who has seen my data** (§6).
- **Export**, **Erase everything** (two-step confirm, with a typed word), **Privacy Policy**, **Consumer Health Data Policy**, **Crisis protocol**, **Your data rights**, **Contact**.
- **Off-the-record toggle** (already in plan). Its copy must say: "Hollis won't remember this conversation. Your messages still go to Anthropic to be answered and are deleted there within 30 days." Never imply nothing is kept anywhere (FTC §5 / HBNR "contrary to promises").

### 7.4 Data model and state machine (local)
```ts
type Purpose =
  | 'health.local' | 'ai.cloud' | 'ai.cloud.context.shotlog' | 'ai.cloud.context.checkins'
  | 'ai.cloud.context.healthnotes' | 'ai.cloud.image' | 'ai.cloud.audio'
  | 'improve.diagnostics' | 'notify.detailed' | 'backup.os';
interface ConsentEvent {          // append-only table consent_events
  id: string;                     // ULID (time-sortable)
  purpose: Purpose;
  recipientId: string | null;     // null for local purposes
  noticeVersion: string;          // semver of the copy + recipient hash
  decision: 'granted' | 'declined' | 'withdrawn';
  surface: 'onboarding' | 'settings' | 'jit' | 'reconsent';
  at: string;                     // ISO timestamp, device clock
  locale: string;
}
```
- **Materialized view:** on app start, fold the events into a `Map<`${purpose}:${recipientId}`, ConsentState>`. That is O(E) once; E is tiny, with dozens of events over a lifetime. Lookups are O(1). The map is invalidated on append.
- **States per key:** `unknown → granted | declined`, `granted → withdrawn`, `declined | withdrawn → granted`, and any `granted → stale` when `noticeVersion` ≠ the current one. `stale` behaves as `unknown` for gating.
- **Evidence:** the ledger plus the git-versioned notice copy (`packages/contracts/privacy/notices/*.md`, with the hash stamped into `noticeVersion`). There is no server copy, by design. Whether a local-only ledger is sufficient proof for regulators is UNVERIFIED; counsel should confirm. Under GDPR Art. 7(1) the controller must *be able to demonstrate* consent, and design-level evidence plus the exported ledger is the usual local-first answer.
- **Type safety:** `Purpose` is a closed union, and the gate API is `requireConsent(purpose, recipient): Result<ConsentToken, ConsentRequired>`. Network adapters take a `ConsentToken` parameter, which is a branded type only the ledger can mint. A cloud call without a valid consent is a **compile error**, not a review comment.
- **Lint:** an ESLint boundary rule. Only `packages/core/privacy` may import the ledger writer, and only the composition root may construct adapters.

### 7.5 AI-disclosure timer (NY §1702, three hours)
- State: `lastDisclosureAt` (monotonic, plus a wall-clock fallback) and `sessionStartedAt`. A session starts after ≥30 minutes idle.
- At session start, show the disclosure if more than 24 hours have passed since the last one. NY says the start notice "need not exceed once per day", so once per day at start is the minimum.
- During a session, show it when `now − lastDisclosureAt ≥ 3h − ε`.
- Render it as a dated "card" in the Pane: "A reminder: Hollis is an AI, not a person."
- O(1) per message (one subtraction). Inject the `Clock` for tests. Property tests cover any message sequence over 10 hours and assert the maximum gap between disclosures is ≤ 3h.

### 7.6 "Who has seen my data" log
- Table `disclosure_daily(day, recipientId, purposeMask, turns)` with a PK on (day, recipientId). Upsert in the same SQLite transaction as message persistence: O(log n) B-tree upsert.
- The screen lists rows grouped by recipient (legal name, policy link, retention), e.g. "Anthropic, PBC — 214 conversations since 3 Dec; deleted by them within 30 days of each".

### 7.7 Proposal: on-device pseudonymization before cloud send (supports "Not Linked" and data minimization)
- **Dictionary:** the user's name and nickname, plus the person-entities in Field Notes (subjects with type=person), each mapped to a stable placeholder (`⟦P1⟧`, `⟦ME⟧`).
- **Outbound:** an Aho–Corasick automaton over the dictionary, rebuilt only when the dictionary changes. Rebuild is O(Σ|names|); replacement is O(n + matches) per message, with case-folding and word-boundary checks.
- **Inbound (streaming):** reverse-map placeholders in streamed deltas. Hold back at most `maxPlaceholderLen − 1` trailing characters across chunk boundaries, so no partial token ever renders: O(n) total, O(1) extra buffer.
- **Quality parity:** the LLM never needed the real name to be warm. An eval suite (persona, memory, anti-repetition) must show no regression ≥1 pt before this is enabled. It is eval-gated, as founder requirement 4 demands. Known risk: names inside quoted proper nouns, such as a street called "Mara Lane". Cover it in the evals.
- This is not anonymization. Free text can still identify someone. The label decision stays with counsel (§2.2).

---

## 8. Report-a-message and crisis tallies with no server-side chat store

### 8.1 Report flow (Google AI-Generated Content + Apple 1.2)
1. Long-press any Hollis message → **Report this**. The control is available on every AI message, including in Letters and on-device modes.
2. A sheet offers reason chips (Harmful or unsafe, Medical or dosing advice, Hurtful or inappropriate, Not like Hollis, Other) and an optional note.
3. A **preview of exactly what will be sent**:
   - the reported Hollis message;
   - by default, the one preceding user message, with a toggle to remove it;
   - provider id, model id, prompt or persona version;
   - app version.

   There is no install ID and no Field Notes unless the user ticks "include context".
4. **Send report** (affirmative) → POST to the relay `/v1/reports`.
   - The Worker validates with zod, caps size (8 KB), and rate-limits per install token *without storing the token with the report*.
   - It inserts into D1 `reports(id, created_day, reason, payload_json, provider, model, prompt_ver, app_ver)`, which is O(1).
   - A daily cron purges rows older than 90 days. With an index on `created_day`, that costs O(k) for k expired rows.
5. The app shows a **receipt code** (the short report id) and stores it locally. In the sheet: "We read every report. If you want a reply, add an email (optional)." The email field is optional and a separate data point; it's deleted with the report.
6. Locally: the message is marked "reported" and the user is offered "Strike this from Hollis's memory" and "Pause this topic".
7. **Moderation loop (Google requires reports to inform filtering):**
   - The founder triages weekly. Target response time for Apple 1.2: within 7 days, with crisis-related reports the same day (UNVERIFIED what Apple deems "timely").
   - A confirmed issue becomes a de-identified eval case in `evals/` (manual scrub; never raw).
   - Filter or prompt fixes ship behind the eval gate.
8. **Disclosure:** reports appear in the label and Data safety as User Content / user-generated content, and in the policy, with the 90-day retention.

**Erasing a report:** the user emails the receipt code, or taps "Withdraw report" in the local list, which calls `DELETE /v1/reports/:id`. The id is a capability (128-bit random), so no account is needed.

### 8.2 Crisis-referral tally (SB 243 §22603, WA HB 2225)
- When the crisis card renders, increment a local counter `crisis_tally[day]`. The counter is O(1) and holds no content.
- Once a day (or on next launch), send `{day, count}` with **no install token**. The Worker reads `request.cf.regionCode` (the US state) at the edge and upserts `tally(day, region) += count`. IP is never written, and Workers logging is configured to drop headers and bodies.
- Report from aggregates. Publish a no-reidentification commitment in the policy, which qualifies the aggregates as "deidentified data" under MHMDA .010(10) (VERIFIED definition requirements).
- Whether SB 243 reports need per-state breakdown or methodology detail is UNVERIFIED; check the Office of Suicide Prevention guidance when it's published.

---

## 9. Privacy-policy outline (in-app screen + `apps/web/privacy`)

The policy is written in plain English with a one-page "The short version" up front. It is versioned (semver plus date), with a changelog on the Almanac Shelf. The in-app copy is bundled for offline reading and is identical to the web copy (a CI check diffs them).

1. **The short version.**
   - Your Glasshouse lives on your phone.
   - When you talk to Hollis with cloud thinking on, your words go to Anthropic to be answered and are deleted there within 30 days.
   - We have no accounts, no ads and no trackers, and we never sell data.
   - You can export or erase everything at any time.
2. **Who we are.** Legal entity name, address and contact email (Apple 1.2 published contact; MHMDA). No DPO at launch; name an EU representative before any EU launch.
3. **What stays on your device.** The table from §1.1, in plain language, covering encryption at rest, backups and the iCloud exclusion.
4. **What leaves your device, to whom, and why.** One row per **data recipient**, generated from provider config (legal name, role, purpose, data categories, location, retention, training=no, link to their policy):
   - the LLM provider(s);
   - Cloudflare (relay; stores nothing but rate-limit counters);
   - the app stores and RevenueCat (subscriptions);
   - the crash/analytics vendor (opt-in only).
5. **Health information.** Summary, with a link to the separate Consumer Health Data Privacy Policy (§9.1).
6. **AI disclosures.** Hollis is an AI and not a professional; how memory works; off-the-record; "may not be suitable for some minors" (§22604); a link to the crisis protocol (§22602(b)).
7. **Your choices and rights.**
   - Each consent and how to withdraw it (5.1.1(i)).
   - Export, erase, the "Who has seen my data" list.
   - Rights for WA, CA and other-state residents, including appeals.
   - 45-day response; no account needed (MHMDA §.040).
   - State honestly what we *can't* delete: provider copies auto-expire within 30 days, and store purchase records are held by Apple and Google.
8. **Retention.** Device data stays until you erase it or uninstall. Provider copies ≤30 days (up to 2 years if flagged under the provider's usage policy). Reports 90 days. Tallies 3 years, aggregated. Rate-limit counters 35 days after last use.
9. **Security.** Encryption on the device and in transit; least-privilege access; App Attest / Play Integrity; breach response (FTC HBNR 60 days; state laws; GDPR 72 hours later).
10. **Children.** The app is for adults 18+. How we use OS age signals. What happens if we learn a user is under 18: cloud features stop and local data stays the user's to erase.
11. **No sale, no ads, no tracking.** Plus the insolvency clause. The clause is easy to keep because we hold no chats: any remaining server data (reports and tallies) is deleted, not transferred, in a sale or bankruptcy. This is stricter than MHMDA's asset-transfer carve-out, which we choose not to use.
12. **Data used to improve Hollis.** We don't train on your chats; providers are contractually barred from it. Reports are used to fix safety issues, in de-identified form.
13. **International.** US-only service at launch. If the EU is added: legal bases (Art. 6(1)(b) and Art. 9(2)(a) explicit consent), SCCs, the representative, and supervisory-authority rights.
14. **Changes to this policy.** In-app notice. Re-consent for new categories, purposes or recipients (§5.2).
15. **Contact and appeals.**

### 9.1 Consumer Health Data Privacy Policy (MHMDA §.020; separate page, linked from the website homepage footer and in-app)
Required elements (VERIFIED list):
- (i) the CHD categories collected and their purposes, including how they're used;
- (ii) the categories of sources (you, Hollis's inferences, on-device sensors if HealthKit or Health Connect is ever added);
- (iii) the CHD categories shared (none shared; disclosed to processors only, listed anyway);
- (iv) the categories of third parties and specific affiliates (none; processors listed by name for transparency);
- (v) how to exercise rights, including appeal.

Add the Washington-specific rights language, and Nevada and Connecticut equivalents (UNVERIFIED specifics).

### 9.2 Other pages (`apps/web`, static, free hosting)
- **Terms:** 18+, not therapy or medical advice, AI limitations, acceptable use. Arbitration is a counsel decision.
- **Crisis protocol** (SB 243 §22602(b)(2)).
- **AI disclosure**.
- **Age assurance** (SB 1119 publication duty for operators that block children, per 01-raw-compliance; SECONDARY).
- **Your data rights** (§6).
- **Subscription terms** with Apple's standard EULA link.
- **Support/contact**.

Google requires a privacy policy URL that is public, non-geofenced and not a PDF (VERIFIED). Don't geo-block the legal site even though the app is US-only.

### 9.3 Store-listing text duties
- **Play description:** "Slowglass is not a medical device and does not diagnose, treat, cure, or prevent any condition. Always consult a healthcare professional for medical advice." (VERIFIED requirement.)
- **Both stores:** "Hollis is an AI, not a person. Companion chatbots may not be suitable for some minors." (§22604 says "any other format", so the listing is prudent; SECONDARY.)

---

## 10. Test and CI gates (for W6; all deterministic)
1. **Privacy canary (existing plan, extended).** Type a unique string → assert it never appears in telemetry, crash payloads, notification text, tallies, the relay's log sink, or report payloads unless the user explicitly reports that message.
2. **No-send-before-consent E2E (Maestro).** Fresh install, decline S4 → mock the relay and assert zero requests to `/v1/chat`. Accept → exactly one recipient is contacted.
3. **Decline-path E2E.** Declining C1 and C2 still allows rituals, export, erase, crisis card and the report sheet (for Letters mode).
4. **Consent-ledger unit and property tests.** Covers the state machine, stale-on-hash-change, and that fallback chains contain only consented recipients.
5. **Disclosure-timer property test** (≤3h gaps).
6. **Erase E2E.** After erase the DB file is gone, the key is gone, notifications are cancelled, `/v1/forget-install` was called, and app restart shows onboarding.
7. **Store-check.** `inventory.yaml` ↔ native deps ↔ aggregated PrivacyInfo ↔ the draft label and Data safety JSON. The policy text must list every recipient in provider config.
8. **Lint.** Only `core/privacy` writes the ledger. No `fetch` outside adapters. Adapters require a `ConsentToken`.
9. **Report path tests.** Payload preview equals the sent body (snapshot); no install token in the report body; the 90-day purge cron is tested with an injected clock.

---

## 11. Open questions and UNVERIFIED items (for counsel or follow-up)
1. Is on-device-only processing by our app "collection" by us under MHMDA? We assume yes.
2. Apple "linked" status for chat and health content when we pseudonymize and send no identifiers to Anthropic. "Linked" is the conservative default.
3. Does an encrypted, user-directed backup in iCloud Drive breach 5.1.3(ii)? We avoid it by default.
4. Anthropic ZDR eligibility and cost for a small startup. With ZDR, Google "ephemeral" and possibly Apple "not collected" become available for chat.
5. CMIA §56.06 deemed-provider status for a GLP-1 shot-log companion (and the 2026 *Illuminate* holding).
6. Legal basis for the content-free crisis tally when cloud AI is declined (Apple 5.1.1(ii) consent vs SB 243 duty). Proposal: disclose on S2 and treat it as legally required, de-identified data.
7. SB 243 §22603 report format (per-state? methodology?) and whether SB 1119 amended §22602(c).
8. Whether a local-only consent ledger is sufficient evidence of consent.
9. Whether Keychain persistence across reinstall still holds on iOS 26 for the under-18 block; there is no Android equivalent.
10. Whether NY HIPA (S9269/A10357) was signed in Dec 2026. Watch the list.
11. Expo `privacyManifests` support for `NSPrivacyCollectedDataTypes`, and the exact reason codes.
12. Cloudflare free-tier DPA, Workers log retention, and whether `cf.regionCode` is reliable for US states.
13. What Apple 1.2 counts as "timely" responses to reports.
14. Whether Apple accepts "strike topic / rest thread / reset persona" in place of "block abusive users" for an AI-only app.

---

## 12. Sources

**Primary (fetched and read):**
- Apple App Review Guidelines (5.1.1, 5.1.2, 5.1.3, 1.2, 4.7): https://developer.apple.com/app-store/review/guidelines/
- Apple App Privacy Details (collect, linked, optional disclosure, PIP, data types): https://developer.apple.com/app-store/app-privacy-details/
- Google Play Data safety help: https://support.google.com/googleplay/android-developer/answer/10787469?hl=en
- Google Play User Data policy: https://support.google.com/googleplay/android-developer/answer/10144311?hl=en
- Google Play AI-Generated Content: https://support.google.com/googleplay/android-developer/answer/13985936?hl=en
- Google Play Health apps policy: https://support.google.com/googleplay/android-developer/answer/16679511?hl=en
- Google Play Health apps declaration: https://support.google.com/googleplay/android-developer/answer/14738291?hl=en
- Washington MHMDA, RCW 19.373.010–.100: https://app.leg.wa.gov/RCW/default.aspx?cite=19.373.010 (and .020, .030, .040, .050, .060, .070, .090, .100)
- Anthropic Privacy Center, commercial retention: https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
- Anthropic API and data retention (ZDR, Covered Models): https://platform.claude.com/docs/en/build-with-claude/api-and-data-retention
- Expo AgeRange (`expo-age-range`): https://docs.expo.dev/versions/latest/sdk/age-range/
- Expo Privacy manifests guide: https://docs.expo.dev/guides/apple-privacy/

**Secondary (search summaries; primary pages blocked or not read):**
- CA SB 243 text and analysis: https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB243 , https://www.sidley.com/-/media/resource-pages/ai-monitor/laws-and-regulations/cal-sb243-companion-chatbots.pdf , https://law.justia.com/codes/california/code-bpc/division-8/chapter-22-6/section-22602/ , https://calmatters.digitaldemocracy.org/bills/ca_202520260sb243 , https://aicomplianceatlas.com/law/california-sb-243
- NY GBL §1702: https://www.nysenate.gov/legislation/laws/GBS/1702 , https://www.mofo.com/resources/insights/251120-new-york-and-california-enact-landmark-ai
- NY HIPA veto and reintroduction: https://www.troutmanprivacy.com/2025/12/new-york-governor-signs-four-ai-related-bills-vetoes-health-data-privacy-bill/ , https://www.nycbar.org/reports/support-revised-ny-health-information-privacy-act-2026/ , https://privacy-daily.com/article/2026/02/23/ny-health-data-privacy-bill-returns-after-late2025-veto-2602230024
- CA AB 1043: https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260AB1043 , https://www.troutmanprivacy.com/2025/10/analyzing-californias-digital-age-assurance-act/ , https://www.kelleydrye.com/viewpoints/blogs/ad-law-access/faq-digital-age-assurance-act-california-youth-safety-on-the-internet
- CCPA thresholds 2026: https://www.clym.io/blog/ccpa-applicability-guide , https://privacyterms.io/ccpa-small-business-thresholds-2026
- CMIA / AB 2089: https://leginfo.legislature.ca.gov/faces/billTextClient.xhtml?bill_id=202120220AB2089 , https://www.dlapiper.com/en/insights/publications/2022/11/california-expands-scope-of-confidentiality-of-medical-information-act , https://supreme.courts.ca.gov/sites/default/files/supremecourt/default/documents/6-520-s286699-resp-reply-brief-merits-050525.pdf
- FTC HBNR 2024: https://www.ftc.gov/news-events/news/press-releases/2024/04/ftc-finalizes-changes-health-breach-notification-rule , https://www.dwt.com/blogs/privacy--security-law-blog/2024/05/ftc-finalizes-hbnr-to-cover-health-app-breaches
- Anthropic DPA incorporation: https://compound.law/en-DE/tools/anthropic-data-processing-addendum/ , https://sonomos.ai/blog/anthropic-data-processing-addendum-article-28-2026/
- Declared Age Range / Play Age Signals: https://developer.apple.com/forums/thread/810754 , https://www.biometricupdate.com/202602/apple-updates-declared-age-range-api-for-national-state-level-age-assurance-laws , https://developer.android.com/google/play/age-signals/v3/use-age-signals-api , https://didit.me/blog/play-age-signals-api-integration/
- Android backup E2E rules: https://developer.android.com/identity/data/autobackup , https://developer.android.com/privacy-and-security/risks/backup-best-practices
- Earlier repo research this builds on: `docs/research/01-raw-compliance.md`, `docs/research/04-launch-readiness.md`.
