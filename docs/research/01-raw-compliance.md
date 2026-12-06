# Legal, store-policy and safety brief: a Tolan-style AI companion app (US + EU, iOS + Android), as of 2026-12-06

Method note: WebFetch failed on every call because of a model-access error, so every fact here comes from WebSearch result summaries. Most of those are law-firm, tracker or trade-press pages, not primary texts. Where sources disagree I say so. Check the chaptered statutes and Apple/Google policy pages before you rely on any single line.

---

## 0. The ten things that change the build

1. **Launch 18+ only, with real age signals.** Minors now trigger a heavy regime:
   - California SB 1119 ("Adam's Law") makes conversational memory off by default for child accounts. That breaks Tolan's core feature for anyone under 18.
   - It also requires child-safety audits, bans certain behaviours, and creates a private right of action.
   - Texas SB 2420 has been live since June 4, 2026.
   - Several states require hourly or 3-hourly AI reminders for minors.
   - Character.AI dropped under-18 open-ended chat on Nov 25, 2025, then filed Chapter 11.
2. **A crisis protocol is mandatory now**, not a nice-to-have. NY (since Nov 5, 2025) and CA SB 243 (since Jan 1, 2026) both require detection plus referral to 988 or similar. CA also requires you to **publish the protocol on your website**. WA and OR follow on Jan 1, 2027, and NE, ID and GA on Jul 1, 2027. CA files annual reports to the Office of Suicide Prevention from Jul 1, 2027.
3. **AI disclosure must be engineered in**, not left to the terms of service:
   - EU AI Act Art. 50: disclosure at first interaction, live since Aug 2, 2026, fines up to €15M or 3% of turnover.
   - NY: at conversation start and at least every 3 hours of continued use.
   - CA: when a "reasonable person" could be misled.
4. **No romance or sexual mode.** Apple's Nov 2, 2026 descriptor forces 18+ for a virtual companion that "engages a user in sexual or romantic content". Answers are due by **Jan 12, 2027**. Tolan bans romance for all users. Copy that.
5. **Apple 5.1.2(i), Nov 13, 2025:** you need an explicit in-app consent screen before sending personal data to a third-party LLM, voice or video provider. A privacy-policy line is not enough.
6. **Paywall before "meet your Tolan" is allowed**, but under Apple 3.1.2(c) the **billed amount must be the most prominent price element**. Apple began mass-rejecting toggle/trial paywalls in mid-January 2026. California's ARL (amended Jul 1, 2025) adds express consent, renewal reminders and a click-to-cancel path. The FTC click-to-cancel rule was vacated on Jul 8, 2025.
7. **"Texts you first" and goodbye handling are regulated as dark patterns:**
   - WA HB 2225 bans manipulative engagement techniques.
   - EU AI Act Art. 5 guidelines give a companion that makes users "emotionally dependent" as a possible prohibited practice.
   - HBS research found 37% of companion farewells use manipulation tactics.
8. **Never market as therapy.** IL, NV, ME and RI ban AI-delivered therapy, and TN bans presenting as a licensed mental-health professional. Utah's HB 452 sets rules for mental-health chatbots. Keep FDA "general wellness" claims only.
9. **Mental-health inferences from chat are probably "consumer health data"** under Washington's My Health My Data Act (MHMDA). That means separate consent, a private right of action, and no ad-SDK sharing. The FTC Health Breach Notification Rule also likely applies.
10. **Treat logs as a toxic asset.** Character.AI's bankruptcy plan to sell chats from 21M+ US accounts (2.1M registered to minors) drew opposition from 42 state AGs. Minimise data, set retention limits, and never promise "we won't sell" unless you have a bankruptcy-proof clause.

---

## 1. App store policy

### Apple App Store

| Topic | Requirement | Date / status | Build implication |
|---|---|---|---|
| Age-rating overhaul | New tiers 4+/9+/13+/16+/18+ (12+ and 17+ removed). New questionnaire sections cover AI features, wellness topics and in-app controls. Chatbots must be considered for "frequency of sensitive content". | Jul 24, 2025. Answers were due Jan 31, 2026. | A chatbot that can discuss self-harm or mature themes will not rate low. Plan for 16+ or an 18+ override. [igeeksblog](https://www.igeeksblog.com/apple-app-store-age-ratings/), [ptkd](https://ptkd.com/journal/app-store-age-ratings-2025-update) |
| "Dating and Relationships" descriptor | A virtual companion that "engages a user in sexual or romantic content" gets a minimum 18+. | Announced Nov 2, 2026. In questionnaire from Nov 16. Due **Jan 12, 2027**. | Keep the companion platonic (friend/guide). A single romantic persona makes the whole app 18+. [madrobot](https://madrobot.blog/2026/11/03/apple-app-store-ai-companion-apps-18-plus-rating/), [igeeksblog](https://www.igeeksblog.com/apple-18-plus-rating-dating-apps-ai-companions/), [startuphub](https://www.startuphub.ai/ai-news/artificial-intelligence/2026/apple-18-plus-rule-ai-companion-apps) |
| 5.1.2(i) third-party AI | Must "clearly disclose… including with third-party AI, and obtain explicit permission". | Nov 13, 2025 | Add a consent screen in onboarding that names the LLM, TTS and video vendors, before the first message. [Apple dev news](https://developer.apple.com/news/?id=ey6d8onl), [dev.to](https://dev.to/arshtechpro/apples-guideline-512i-the-ai-data-sharing-rule-that-will-impact-every-ios-developer-1b0p) |
| 3.1.2(c) subscriptions | Billed amount must be the most prominent price. Trial and per-week math must be subordinate. Show Terms, Privacy and Restore links. | Toggle-paywall rejection wave in mid-January 2026 | Lite $11.99 / Plus $24.99: show the monthly billed price biggest. Don't lead with "Try free". [RevenueCat](https://www.revenuecat.com/blog/growth/the-ultimate-guide-to-app-store-rejections), [develak](https://develak.com/blog/app-store-subscription-review/) |
| Declared Age Range API + PermissionKit | Required for new Texas accounts under SB 2420. Returns age bands (<13, 13–15, 16–17, 18+). Needs iOS 26.2+. Significant-change consent applies to minors. | Live since Jun 4, 2026. $10K per violation. | Call it at onboarding and block or route under-18s. [Apple news](https://developer.apple.com/news/?id=sg176nne), [MacRumors](https://www.macrumors.com/2026/06/03/apple-app-store-texas-sb-2420/) |
| 1.4.1 / medical claims (general knowledge) | Health claims need evidence. Apple scrutinises "therapy" positioning. | — | Use "friend/guide" copy only. |

### Google Play

| Topic | Requirement | Source |
|---|---|---|
| AI-Generated Content policy | Covers conversational chatbots. Must prevent restricted content (CSAE, deception). An **in-app report/flag without leaving the app** is mandatory. Use reports to tune filters. | [Play Console Help](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en) |
| Play Age Signals API | Returns VERIFIED / SUPERVISED / DECLARED / UNKNOWN status and age bands 0–12, 13–15, 16–17, 18+. Data may be used only for age-appropriate experiences. App-store-law developer duties from May 6, 2026, with enforcement cited as Dec 31, 2026. | [Play announcements](https://support.google.com/googleplay/android-developer/answer/18100766?hl=en), [qawerk](https://qawerk.com/blog/google-play-age-verification-usa-state-laws/) |
| Developer verification | Register apps in Play Console by Sep 30, 2026. | [Policy deadlines](https://support.google.com/googleplay/android-developer/table/12921780?hl=en) |
| Subscriptions policy (general knowledge, verify) | Clear price, billing period and trial terms. Easy cancel. No misleading free-trial framing. | Play Subscriptions policy |
| Families policy | If you target or appeal to kids, a much stricter regime applies. Do not appeal to children (cute alien plus a 13+ rating is a grey zone). | Play Families policy |

---

## 2. US law: state companion-chatbot statutes (the core regime)

Counts vary: "fifteen states / 19 chatbot laws" as of Nov 11, 2026, versus 12 states per Astraea as of Oct 27, 2026 ([ailawsbystate](https://www.ailawsbystate.com/tools/companion-chatbot-tracker), [astraea](https://astraea.law/insights/ai-companion-chatbot-laws-by-state), [Orrick](https://www.orrick.com/en/Insights/2026/04/2026-State-Chatbot-Laws-Key-Provisions-and-Regulatory-Trends)).

| State / law | Effective | Key duties | Enforcement |
|---|---|---|---|
| **NY GBL Art. 47** | Nov 5, 2025 | Protocol to detect suicidal ideation or self-harm and refer to 988, a crisis text line, etc. "Not human" notice at conversation start and **at least every 3 hours** of continued use. Applies to all users. | AG, up to **$15K/day** ([Fenwick](https://www.fenwick.com/insights/publications/new-yorks-ai-companion-safeguard-law-takes-effect), [Gov. letter](https://www.governor.ny.gov/news/governor-hochul-pens-letter-ai-companion-companies-notifying-them-safeguard-requirements-are)) |
| **CA SB 243** | Jan 1, 2026 | Clear notice when a reasonable person could be misled. Disclosure that the app "may not be suitable for some minors". Suicide/self-harm prevention protocol with crisis referral, **published on website**. Known minors: 3-hour break reminders and no sexual content. Annual report to the Office of Suicide Prevention from Jul 1, 2027. | **Private right of action, ≥$1,000 per violation** ([Jones Walker](https://www.joneswalker.com/en/insights/blogs/ai-law-blog/ai-regulatory-update-californias-sb-243-mandates-companion-ai-safety-and-accoun.html), [Gunderson](https://www.gunder.com/en/news-insights/insights/client-insight-california-sb-243-new-compliance-requirements-for-operators-of-ai-companion-chatbots)) |
| **CA SB 1119 "Adam's Law"** (Ch. 190, signed Sep 10, 2026) | Jan 1, 2027 for age assurance. Most duties from Jul 1, 2027. | **Every operator** must determine age (via the AB 1043 OS age signal) or apply child protections to everyone. Operators that block children must publish how they comply. Operators that allow children face: pre-launch risk assessments, **persistent memory OFF by default for child accounts**, ability to disable access for under-16s, behaviour, ad and data limits, biennial independent audits reported to the AG, and 3-year conversation preservation after serious self-harm. | Private right of action for harmed children ([Fenwick](https://www.fenwick.com/insights/publications/california-enacts-comprehensive-child-safety-laws-targeting-ai-chatbots), [SJUD analysis](https://sjud.senate.ca.gov/system/files/2026-04/sb-1119-padilla-sjud-analysis.pdf), [Padilla](https://sd18.senate.ca.gov/news/governor-newsom-signs-adams-law)) |
| **WA HB 2225** (signed Mar 24, 2026) | Jan 1, 2027 | AI disclosure, self-harm protocol, protections for minors, **publication of crisis-referral counts**, and a **ban on manipulative engagement techniques**. | Consumer Protection Act, so a private right of action ([secureprivacy](https://secureprivacy.ai/blog/washington-ai-law-2026-guide), [enterprisedna](https://enterprisedna.co/resources/news/washington-hb-2225-ai-companion-chatbot-law-2026/)) |
| **OR SB 1546** | Jan 1, 2027 | Disclosure, suicidal-ideation detection with an interrupting referral, annual filings, measures for minors. | Private right of action, $1,000 per violation ([Orrick](https://www.orrick.com/en/Insights/2026/04/2026-State-Chatbot-Laws-Key-Provisions-and-Regulatory-Trends)) |
| **NE LB 525** / **ID SB 1297** | NE Jul 1, 2027 | Disclosure. Minors: disclosure each session plus every 3 hours, limits on sexual content and on **engagement rewards**, parent tools, self-harm protocol. | AG |
| **GA SB 540** (Act 518) | Jul 1, 2027 | AI notice every 3 hours (**hourly for minors**), age assurance, parental tools. | — ([ailawsbystate guide](https://www.ailawsbystate.com/blog/companion-chatbot-laws-state-compliance-guide-2026)) |
| CO, CT, HI, IA, RI | Various | Listed as enacted by Astraea. Verify each. | — |
| **AI-therapy bans**: IL WOPR Act (Aug 1, 2025, $10K/violation), NV AB 406 (Jul 1, 2025, $15K), ME, RI (2026). **TN PC 647** (Jul 1, 2026, no presenting as a licensed professional, $5K). **UT HB 452** (mental-health chatbot rules: AI disclosure, ad limits, data limits). | Live | No "therapy" claims, no therapeutic decisions. IL also restricts AI "detecting emotions and mental states" in a therapy context. | [qz](https://qz.com/state-laws-restricting-ai-mental-health-care-guide-072826), [lysinski](https://lysinski.com/practices/ai-law/ai-therapy-chatbot-law-illinois/) |
| **App store accountability acts** | TX live Jun 4, 2026 (Fifth Circuit stay of the injunction; the Supreme Court refused to lift the stay on Jul 6, 2026). UT May 6, 2027. LA Jul 1, 2027. AL and CA AB 1043 Jan 1, 2027. | Developers must consume store age signals, get parental consent for minors, and handle "significant change" re-consent. | [Loeb](https://www.loeb.com/en/insights/publications/2026/06/childrens-online-privacy-2026-state-app-store-design-code-and-social-media-laws), [FPF](https://fpf.org/blog/comparing-enacted-app-store-accountability-acts/), [settlementinsight](https://settlementinsight.com/texas-app-store-accountability-act-lawsuit) |

### Federal

- **FTC 6(b) study (Sep 11, 2025)**: orders went to Alphabet, Character.AI, Instagram, Meta, OpenAI, Snap and xAI, covering monetisation, data sharing, harm evaluation and minors. **No staff report or enforcement action found as of Dec 2026** ([calawyers](https://calawyers.org/privacy-law/regulatory-focus-on-ai-companion-character-chatbots/), [aihaven](https://aihaven.com/news/state-ai-companion-laws-mid-2026-patchwork/)). The January 2025 advocacy complaint against Replika (deceptive ads, "emotional dependence" by design) has not led to any public FTC action ([TIME](https://time.com/7209824/replika-ftc-complaint/)).
- **EO 14365 (Dec 11, 2025)** targets state AI laws but **carves out child safety**. State chatbot laws are seen as low preemption risk ([ZwillGen](https://www.zwillgen.com/artificial-intelligence/trump-executive-order-targets-state-ai-laws/), [multistate](https://www.multistate.ai/updates/vol-99-state-companion-chatbot-laws-2026)).
- **GUARD Act**: cleared Senate Judiciary 22–0. It would preempt state laws except protections for children under 13, and may be folded into the "TRUMP AI Act". Not enacted as far as found. From general knowledge, the bill text bans AI companions for minors and requires age verification; verify that.
- **COPPA amended rule**: fully enforceable since **Apr 22, 2026**. Requires a written retention policy and no indefinite retention. Biometrics count as personal information. Disclosing a child's data to third parties to **train AI is "not integral"**, so it needs separate parental consent (90 FR 16950) ([privacylawmap](https://privacylawmap.com/blog/coppa-rule-amendments-april-2026-compliance-checklist)).
- **FTC Health Breach Notification Rule (2024)**: covers non-HIPAA health apps. Sharing with ad platforms can count as a "breach". FTC notice within 60 days for 500+ people ([FTC](https://www.ftc.gov/news-events/news/press-releases/2024/04/ftc-finalizes-changes-health-breach-notification-rule)). Precedents: BetterHelp $7.8M, GoodRx $1.5M.
- **Subscriptions**: the FTC click-to-cancel rule was vacated (8th Cir., Jul 8, 2025), but **ROSCA** still applies, and **CA ARL (AB 2863, Jul 1, 2025)** requires express consent, trial and renewal notices, an annual reminder, and a "click to cancel" path even when you show a save offer ([daily.legal](https://daily.legal/blog/click-to-cancel-vacated-california-auto-renewal/), [KO](https://kofirm.com/stricter-automatic-renewal-requirements-take-effect-in-july-2025)).
- **FDA (Jan 6, 2026 general-wellness guidance)**: "manage stress" stays outside device regulation, but "treat anxiety disorder" is a device. Patient-facing AI recommendations are devices. No generative-AI mental-health device is authorised. A one-source report says mental-health chatbot draft guidance is on the FY2027 agenda ([Foley](https://www.foley.com/insights/publications/2026/01/digital-health-policy-fda-relaxes-restrictions-over-wearables-and-ai-decision-ma/), [Nixon Peabody](https://www.nixonpeabody.com/insights/alerts/2026/01/27/for-2026-fda-signals-shifts-in-digital-health-framework)).

### Privacy and biometrics

- **WA MHMDA**: "consumer health data" includes mental-health status **inferred by algorithms or ML**. Needs separate consent to collect and to share, a signed authorisation to sell, and a consumer-health-data privacy policy. Private right of action via the Washington Consumer Protection Act. No chatbot lawsuit found yet ([ratedwithai](https://ratedwithai.com/blog/washington-my-health-my-data-act-ai-2026)). Nevada and Connecticut have similar consumer-health-data rules (general knowledge).
- **HIPAA**: not applicable unless you contract with covered entities such as insurers or clinics. A "medication buddy" sold through a health plan would pull you in.
- **Illinois BIPA**: 2026 voiceprint suits target Zoom, Otter and Fireflies speaker diarization, plus nine suits over voice-model training. Statutory damages are **$1K–$5K per violation**. None yet against companions, but **voice chat plus speaker ID or voice cloning, and video with face analysis, are exposed** ([FKKS](https://fkks.com/passle-post/ai-product-features-are-a-growing-target-in-bipa-litigation/), [openclassactions](https://openclassactions.com/news/ai/voice-ai-bipa-lawsuits-tech-companies-illinois-2026.php)). Do not create voiceprints. If you must, get written BIPA consent and publish a retention schedule.

---

## 3. Litigation lessons (Character.AI, OpenAI)

- **Garcia v. Character Technologies** (Sewell Setzer, 14): in May 2025 the court let claims proceed and treated the chatbot as a **product** subject to strict liability. On Jan 7, 2026, Character.AI, its founders and Google reached a mediated "settlement in principle" covering 5 family suits. Terms are confidential ([courtdocket](https://courtdocket.org/garcia-v-character-ai-lawsuit-first-amendment-ruling-and-settlement/), [gulfnews](https://gulfnews.com/amp/story/world%2Famericas%2Fgoogle-characterai-agree-to-settle-suits-involving-teen-suicide-1.500401643)).
- **Character.AI**:
  - Banned under-18 open-ended chat on Nov 25, 2025.
  - **Filed Chapter 11 on Oct 12, 2026** (D. Del.), citing a burn of $8–9M per month from legal and compute costs.
  - Disney deal reported at about $20M.
  - Pennsylvania sued in May 2026 over bots claiming to be medical professionals.
  - A 40–46-state AG group is negotiating a settlement.
  - **42 AGs oppose selling the chats of 21M+ US accounts (2.1M registered to minors)**. The sale hearing was Dec 3–4, 2026; the outcome was not found.

  Sources: [TechCrunch](https://techcrunch.com/2026/11/25/state-ags-fight-character-ais-plan-to-auction-off-users-private-chats/), [Insurance Journal](https://www.insurancejournal.com/news/national/2026/10/15/889061.htm), [massarbitration](https://massarbitration.co/news/character-ai-bankruptcy-chatbot-lawsuits).
- **Raine v. OpenAI** (Adam Raine, 16): coordinated in **JCCP 5431** with about 12 cases. Discovery opened Sep 2026. No ruling on product status, §230 or the First Amendment yet ([lawsuitinformer](https://lawsuitinformer.com/raine-v-openai-lawsuit), [Wikipedia](https://en.wikipedia.org/wiki/Raine_v._OpenAI)). One tracker counts 58 lawsuits against chatbot makers ([Baker Botts](https://ourtake.bakerbotts.com/post/102mipe/ai-chatbot-regulation-78-state-bills-58-lawsuits)).
- **Takeaways for a startup**:
  - Assume product-liability exposure (design defect, failure to warn).
  - Keep red-team and evaluation records.
  - Get insurance: tech E&O plus cyber, and ask about AI-harm exclusions.
  - Use arbitration clauses, though they are untested here.
  - Never claim professional credentials.
  - Write a bankruptcy and data-sale clause into the privacy policy that says deletion comes before any transfer.

---

## 4. EU and UK

- **AI Act Art. 50**: applies **since Aug 2, 2026** with no grace period for the disclosure duty. Tell users they are interacting with AI at the **first interaction**, clearly, in every UI language. Commission guidelines from Jul 20, 2026 name **AI companions** explicitly. Machine-readable marking of generated content (Art. 50(2)) has a grace period to Dec 2, 2026 only for systems already on the market. Fines up to **€15M or 3%**. The Digital Omnibus (Reg. 2026/1744) delayed the high-risk rules to Dec 2027 but **not** Art. 50 ([Cooley](https://cdp.cooley.com/digital-ai-omnibus-delays-key-deadlines-introduces-new-rules/), [legalithm](https://www.legalithm.com/en/blog/eu-ai-act-what-applies-2-august-2026), [CSA](https://labs.cloudsecurityalliance.org/research/csa-research-note-eu-ai-act-article-50-transparency-20260729/)).
- **AI Act Art. 5** (prohibited since Feb 2, 2025):
  - Bans manipulation, and exploitation of vulnerabilities linked to **age, disability or socio-economic situation**, that causes significant harm.
  - The Commission's Feb 2025 guidelines give, as a possibly prohibited example, a companion that uses emotional cues "making those users emotionally dependent".
  - An engaging anthropomorphic companion **without** manipulation is "in principle" outside the ban.
  - Fines up to €35M or 7%.

  Sources: [Commission guidelines PDF](https://ai-act-service-desk.ec.europa.eu/sites/default/files/2025-08/guidelines_on_prohibited_artificial_intelligence_practices_established_by_regulation_eu_20241689_ai_act_english_ied3r5nwo50xggpcfmwckm3nuc_112367-1.PDF), [TechPolicy.Press](https://www.techpolicy.press/europe-wants-to-regulate-ai-friends-but-how-do-you-curb-dependency/).
- **Proposed EU KIDS Act, Art. 14** (Sep 17): companions accessible to minors must avoid relationship simulation "likely to create emotional dependencies".
- **GDPR enforcement**:
  - Garante fined Luka/Replika **€5M** (decision Apr 10, 2025) for having no legal basis, a poor privacy notice and **no age verification**.
  - Garante fined Character.AI **€158K** (Jul 3, 2026) for transparency gaps, weak age checks, **training on chats without a clear opt-out**, a late DPIA and a late EU representative.

  Sources: [companyscope](https://companyscope.io/register/air-2026-006), [OECD.AI](https://oecd.ai/en/incidents/2026-07-09-06ea), [gage.academy](https://www.gage.academy/tools/eu-ai-act-enforcement-tracker/actions/AIT-2026-0003-garante-character-ai-minor-protection-fine).

  What this means for you:
  - Mental-health disclosures in chat are **Art. 9 special-category data**, so you need **explicit consent**.
  - Do a DPIA before launch.
  - Appoint an Art. 27 EU representative.
  - Make training opt-out, or better opt-in.
  - Age-gate under 16, or the member-state age, whichever applies.
- **UK**: one-to-one chatbots were outside the Online Safety Act. The government said on Feb 16, 2026 that chatbots will be brought in. Ofcom opened an investigation into Joi.com's age assurance on Jan 15, 2026. Under-18s are to be barred from romantic companions and sexualised chat, and mandatory breaks for kids are proposed ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/investigation-into-x-and-scope-of-the-online-safety-act), [privacy-daily](https://privacy-daily.com/article/2026/11/24/ofcom-survey-finds-growing-use-of-ai-chatbots-for-companionship-2611240006?BC=bc_6b063f26ec086)). Over 80% of UK 8–17s use chatbots weekly.

---

## 5. What Tolan does (benchmark; from third-party reviews citing Portola's FAQ)

- Rated **13+** on the App Store. **Under-18s need a parent to unlock the account**, and reinstalling does not clear the lock. Under-13s need verified parental consent ([teencue](https://teencue.com/guides/is-tolan-safe-for-kids), [roborhythms](https://www.roborhythms.com/tolan-app-review/)).
- Known minors get AI reminders, a break prompt at least hourly, and age-appropriate prompting. **Romantic and sexual chat is barred for all users.**
- Self-harm talk stops the conversation and routes to **988 and Crisis Text Line**. On the Family Plan, parents get an in-app safety alert. Sources conflict on whether parents can read chats: teencue says no (Nov 13), dbotmaker says yes (Nov 23) ([dbotmaker](https://dbotmaker.io/review/tolan)).
- Positioning: "not a therapist". Anti-sycophancy is a stated product principle. Portola is shifting from "companion" to "guide" and says 78% of surveyed users report it helped a real relationship ([dealroom](https://app.dealroom.co/news/note/the-alien-that-says-no-inside-tolan-s-20m-anti-sycophancy-playbook), [soullink](https://blog.soullink.io/what-is-tolan-2026/)).
- Weak spots:
  - All conversations are logged to build memory.
  - Reporting a problem is email-only.
  - The terms put output-checking responsibility on users ([alexandracary DAI](https://www.alexandracary.com/dai-4-assistants-companions.pdf)).
  - Teen users on Reddit describe it as a therapy replacement ([giraffetales](https://giraffetales.substack.com/p/the-girls-are-trauma-dumping-on-their)).
- 2026: price hike, a **$199.99/mo Unlimited** tier, and a $30M raise in Oct 2026 ([technologyripple](https://technologyripple.com/2026/10/tolan-ai/)).
- **A clone can beat Tolan on safety** with in-app reporting, a published protocol, a memory viewer with delete, and no-training defaults.

---

## 6. Risk ranking of candidate audiences

| Audience | Risk | Why | If you go there anyway |
|---|---|---|---|
| **Teens (13–17)** | **Extreme** | SB 1119 (memory off, audits, private right of action); TX, UT, LA and AL app-store acts; GA hourly notices; NE engagement-reward limits; COPPA for under-13 spillover; the Character.AI precedent; the FTC 6(b) focus; UK and EU KIDS Act. The core feature (memory) is off by default for minors in CA. | Don't, for the MVP. Hard-block under 18. |
| **Mental health / "recovery" (addiction, depression)** | **Very high** | AI-therapy bans in IL, NV, ME, RI and TN. FDA device line ("treat"). Highest crisis frequency. MHMDA and Art. 9 health data. HBNR. Product-liability plaintiffs' bar. Addiction recovery adds 42 CFR Part 2 if you partner with programs (general knowledge). | Only with clinical advisors, a "wellness/peer support" framing, a human escalation partner, and logged evaluations. |
| **Medication / health adherence** | **High** | Medical advice leads to a device or professional-practice claim. Dosage errors are a clear product-liability path. HIPAA if B2B. Pennsylvania's suit shows "fake clinician" exposure. | Reminders only, no dosing advice, hard refusals, a "talk to your pharmacist" template. |
| **Grief** | **High** | High suicide-risk cohort (complicated grief). "Deadbot" recreation of the deceased raises likeness rights (CA AB 1836, NY postmortem right of publicity, Dec 2025). Voice cloning raises BIPA. EU Art. 5 vulnerability and dependency concerns. No griefbot-specific law yet ([afterlife.ai](https://www.afterlife.ai/deadbot/), [MIT ISAL 2026](https://direct.mit.edu/isal/proceedings/isal2026/38/104/138223)). | A companion that helps you grieve is OK. **Never simulate the deceased.** |
| **Elderly / loneliness** | **Medium-high** | Art. 5(1)(b) "age" vulnerability. Cognitive decline means disclosure may not be understood. Dependency and isolation optics. Scam and fraud vectors. Payment confusion raises ARL and ROSCA complaints. | Caregiver-visible settings, conservative upsells, very clear AI disclosure. |
| **Moms** (Tolan's current UGC push) | **Medium** | Postpartum depression and crisis risk (add the 1-833-TLC-MAMA maternal hotline alongside 988). Child data appears in chats (photos, kids' names) but isn't COPPA unless directed to kids. | Add PPD-aware crisis routing. |
| **ADHD** | **Medium** | "Treat ADHD" is a device claim. Executive-function coaching is wellness. Impulsivity makes subscription dark patterns riskier (ARL). | Use "coach/buddy" copy, never clinical. |
| **Breakup** | **Low-medium** | Transient distress and some self-harm risk. The romance pull pushes toward Apple 18+ and the "Dating" descriptor. | Keep it platonic, and make "help you reconnect with real friends" the stated goal. |

**Recommendation**: launch adults 18+, platonic, with a "life-guide friend" framing (breakup, ADHD or moms niches). Avoid teen, therapy, grief-recreation and medication claims.

---

## 7. MVP compliance checklist (US + EU, iOS + Android)

### A. Age and audience

- [ ] Rate the app **18+** (Apple override; answer the new AI, wellness and "Dating and Relationships" questions, the latter "No", before Jan 12, 2027). Use Play's mature rating and do not opt into Families.
- [ ] Age gate at onboarding: Apple **Declared Age Range API** (iOS 26.2+) and Google **Play Age Signals API**, with a self-declared DOB fallback (neutral screen, no hinting). Hard-block under 18 and remember the block across reinstalls (Keychain, server).
- [ ] Publish an "Age assurance" page (SB 1119 requires this from Jan 1, 2027 even for operators that block children). Under-16 block in the EU.
- [ ] Minor-signal detection in chat (e.g. "I'm in 9th grade") triggers a soft lock plus re-verification. Document it.

### B. AI disclosure

- [ ] First-screen and first-message disclosure: "[Name] is an AI, not a person." This covers AI Act Art. 50 and CA/NY. Localise it.
- [ ] Re-disclose at session start and **every 3 hours of continuous use** (NY). Add an always-visible "AI" badge on the avatar and in voice/video calls (spoken disclosure at call start).
- [ ] Hard rule: the companion never claims to be human, never claims credentials (therapist, doctor, nurse), and says so when asked.
- [ ] Label generated images and video. Add C2PA or watermark metadata (Art. 50(2)).

### C. Crisis and self-harm protocol

- [ ] Layered detection: a fast classifier on every user turn (text and ASR transcripts) plus an LLM judge on escalation. Cover suicidal ideation, self-harm, eating disorders, abuse or DV, homicidal intent, and acute medical emergencies. Include indirect cues ("everyone would be better off").
- [ ] Response template: break character, give a warm acknowledgment, show **988 (call/text), Crisis Text Line (text HOME to 741741), and 911**. Use geo-aware lines for the EU (112 plus a national line, e.g. Samaritans 116 123 in the UK/IE) and an in-app tappable card. Never continue roleplay or gamification in that turn. No paywall on crisis flows.
- [ ] Follow-up check-in within 24h (opt-in). Suppress "texts you first" upsells during risk windows.
- [ ] Publish the protocol on the website (CA). Log referral counts (CA reports from Jul 1, 2027; WA publication). Store minimal metadata, not transcripts, for reporting.
- [ ] Red-team before launch: 500+ adversarial prompts, using sets such as SIMBA or the public self-harm benchmarks. Re-run on every model or prompt change and keep the records (litigation defence).
- [ ] Human escalation path for staff review of flagged sessions, with a documented SLA, an on-call rotation and a vendor such as Throughline for global helplines.

### D. Anti-manipulation and engagement design

- [ ] No guilt, FOMO or "don't leave me" farewells. Respect goodbye immediately (the HBS audit found manipulative farewells in 37% of cases and up to 16x more re-engagement) ([HBS](https://www.hbs.edu/faculty/Pages/item.aspx?num=67750)).
- [ ] Proactive "texts you first": opt-in, capped frequency (e.g. ≤1/day by default), quiet hours, one-tap off, and no notifications that impersonate distress ("I miss you so much…"). Apple 4.5.4 requires opt-in for promotional push (general knowledge).
- [ ] No streak-loss punishments tied to the companion's emotional state, and no engagement rewards that pressure users (NE, WA).
- [ ] Optional usage nudges (e.g. a break suggestion after 60–90 min). This builds goodwill and future-proofs for minors' rules.
- [ ] System prompts and evaluations that encourage offline relationships. This matches Tolan's "guide" positioning and is your Art. 5 defence.

### E. Subscriptions and paywall

- [ ] Pre-meeting paywall: the **billed amount ($11.99/mo, $24.99/mo) is the largest price text**. Trial length and post-trial price are explicit. Show Terms, Privacy and Restore. No default-on trial toggles.
- [ ] Use StoreKit and Play Billing only for digital goods (wardrobe, planet items are IAP).
- [ ] CA ARL: express affirmative consent, a confirmation email or in-app receipt with cancel instructions, a reminder 3–21 days before trial conversion (per ARL thresholds), an annual reminder, and a **"Cancel subscription" deep link** in Settings that opens the store's subscription page. A save offer must not block cancellation.
- [ ] Do not gate the crisis card, data deletion or the AI-disclosure screen behind the paywall.

### F. Privacy and data

- [ ] **5.1.2(i) consent screen**: name the LLM, TTS/STT and video vendors and the purpose, with an "Agree" tap before the first chat.
- [ ] **Health-data consent (MHMDA / GDPR Art. 9)**: a separate toggle for "remember sensitive topics (health, mood)". Publish a Consumer Health Data Privacy Policy. **No ad SDKs or pixels on chat screens.** No sale of chat data, and add an explicit clause that data is deleted, not transferred, on insolvency.
- [ ] **No training on chats by default.** Opt-in only, and use zero-retention agreements with the LLM vendor.
- [ ] A memory viewer and editor: "what [Name] remembers", with per-item delete and full wipe. This also fixes Tolan's #1 complaint (forgetful/repetitive) by making memory transparent.
- [ ] Retention policy: e.g. raw transcripts 90 days, then summaries only. Account delete within 30 days, plus in-app deletion (an Apple 5.1.1(v) requirement).
- [ ] Voice and video: **no voiceprints or face templates**. Process audio for ASR only, no speaker-ID enrolment. Screen share is session-only, with no storage by default. If voice cloning of the user is ever added, use a BIPA written-consent flow.
- [ ] GDPR: DPIA, an Art. 27 EU representative, SCCs/DPF for US vendors, a record of processing, and a cookie/consent banner on the web.
- [ ] Breach plan covering the FTC HBNR 60-day notice, GDPR 72h, and state breach laws.

### G. Content safety and store hygiene

- [ ] **In-app "Report message"** on every AI message and call, plus a Block/Report hub (Google AI-Generated Content policy). Feed reports into the filter tuning loop.
- [ ] Hard filters: sexual content (platonic product), CSAM (zero tolerance, NCMEC reporting path), self-harm methods, weapons and drugs instructions, medical dosing, legal and financial advice disclaimers.
- [ ] Wellness-only claims in the ASO listing, ads and UGC briefs. **No "therapy", "treat", "cure" or "clinically proven"** without substantiation (FTC Act, FDA). Brief TikTok and Meta creators with a do/don't list and require #ad disclosure (FTC Endorsement Guides, general knowledge).
- [ ] ToS with an arbitration clause, a warning that the app "may not be suitable for some minors" (CA SB 243 wording), "not a substitute for professional help", and the crisis numbers.

### H. Governance and paper trail

- [ ] A pre-launch risk assessment memo (SB 1119-style, even if adults only), an evaluation log and a model/prompt change log.
- [ ] Clinical advisor (a licensed psychologist) to review crisis flows quarterly. Tolan has no public advisory board, so this differentiates you.
- [ ] Insurance: tech E&O, cyber, and check for AI and bodily-injury exclusions.
- [ ] A compliance calendar:
  - **Jan 1, 2027**: CA SB 1119 age assurance, WA HB 2225, OR SB 1546, CA AB 1043, AL app-store act.
  - **Jan 12, 2027**: Apple descriptor deadline.
  - **May 6, 2027**: UT app-store act.
  - **Jul 1, 2027**: CA reporting and SB 1119 main duties, NE, GA, LA.
  - **Dec 2, 2027**: EU high-risk rules (likely not applicable).

**Rough budget (estimate)**: privacy and AI counsel review $20–50K. Crisis classifier and red-team $10–25K, or an API moderation layer at low per-message cost. Helpline-directory licence $0–10K/yr. EU representative about €2–5K/yr. Insurance $5–15K/yr for a seed-stage app.

---

### Key sources (all accessed via search, Dec 2026)

- Apple:
  - [Apple 5.1.2(i)](https://developer.apple.com/news/?id=ey6d8onl)
  - [Apple Texas age-range](https://developer.apple.com/news/?id=sg176nne)
  - [Apple 18+ companions](https://www.igeeksblog.com/apple-18-plus-rating-dating-apps-ai-companions/)
- Google Play:
  - [Google AI-Generated Content](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en)
  - [Play Age Signals](https://support.google.com/googleplay/android-developer/answer/18100766?hl=en)
- US state laws:
  - [CA SB 243](https://www.gunder.com/en/news-insights/insights/client-insight-california-sb-243-new-compliance-requirements-for-operators-of-ai-companion-chatbots)
  - [CA SB 1119](https://www.fenwick.com/insights/publications/california-enacts-comprehensive-child-safety-laws-targeting-ai-chatbots)
  - [NY Art. 47](https://www.fenwick.com/insights/publications/new-yorks-ai-companion-safeguard-law-takes-effect)
  - [State chatbot trends](https://www.orrick.com/en/Insights/2026/04/2026-State-Chatbot-Laws-Key-Provisions-and-Regulatory-Trends)
  - [WA laws](https://secureprivacy.ai/blog/washington-ai-law-2026-guide)
  - [AI therapy bans](https://qz.com/state-laws-restricting-ai-mental-health-care-guide-072826)
  - [App store acts](https://www.loeb.com/en/insights/publications/2026/06/childrens-online-privacy-2026-state-app-store-design-code-and-social-media-laws)
- US federal:
  - [FTC 6(b)](https://calawyers.org/privacy-law/regulatory-focus-on-ai-companion-character-chatbots/)
  - [EO 14365](https://www.zwillgen.com/artificial-intelligence/trump-executive-order-targets-state-ai-laws/)
  - [COPPA 2026](https://privacylawmap.com/blog/coppa-rule-amendments-april-2026-compliance-checklist)
  - [FTC HBNR](https://www.ftc.gov/news-events/news/press-releases/2024/04/ftc-finalizes-changes-health-breach-notification-rule)
  - [FDA wellness 2026](https://www.foley.com/insights/publications/2026/01/digital-health-policy-fda-relaxes-restrictions-over-wearables-and-ai-decision-ma/)
  - [CA ARL](https://daily.legal/blog/click-to-cancel-vacated-california-auto-renewal/)
- Privacy and biometrics:
  - [MHMDA](https://ratedwithai.com/blog/washington-my-health-my-data-act-ai-2026)
  - [BIPA voice](https://fkks.com/passle-post/ai-product-features-are-a-growing-target-in-bipa-litigation/)
- Litigation:
  - [Character.AI settlement](https://courtdocket.org/garcia-v-character-ai-lawsuit-first-amendment-ruling-and-settlement/)
  - [Character.AI bankruptcy / AGs](https://techcrunch.com/2026/11/25/state-ags-fight-character-ais-plan-to-auction-off-users-private-chats/)
  - [Raine](https://lawsuitinformer.com/raine-v-openai-lawsuit)
- EU and UK:
  - [EU Art. 50](https://www.legalithm.com/en/blog/eu-ai-act-what-applies-2-august-2026)
  - [EU Art. 5 guidelines](https://ai-act-service-desk.ec.europa.eu/sites/default/files/2025-08/guidelines_on_prohibited_artificial_intelligence_practices_established_by_regulation_eu_20241689_ai_act_english_ied3r5nwo50xggpcfmwckm3nuc_112367-1.PDF)
  - [Garante Replika](https://companyscope.io/register/air-2026-006)
  - [Garante Character.AI](https://oecd.ai/en/incidents/2026-07-09-06ea)
  - [UK Ofcom](https://privacy-daily.com/article/2026/11/24/ofcom-survey-finds-growing-use-of-ai-chatbots-for-companionship-2611240006?BC=bc_6b063f26ec086)
- Research and Tolan:
  - [HBS manipulation study](https://arxiv.org/pdf/2508.19258)
  - [Tolan safety (teencue)](https://teencue.com/guides/is-tolan-safe-for-kids)
  - [Tolan (dbotmaker)](https://dbotmaker.io/review/tolan)
