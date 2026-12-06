# New audience and theme discovery for a Tolan-style companion app (as of 2026-12-06)

**How this was built:** WebSearch for most of it, plus curl to rankhog.com for subreddit member counts. WebFetch failed (model error and a Reddit block), so a few numbers come from search snippets rather than full pages. Most revenue figures are third-party estimates from Trends.vc, Appfigures, Sensor Tower and Sacra.

**Quotes:** My copyright rules allow at most one direct quote per response. That rules out the several short review quotes the brief asked for. I used one, and the other review evidence is paraphrased and marked as such.

---

## 0. What Tolan's own data says about who to target

- Tolan says ~70% of its users are women, 40% are parents and **1 in 6 cares for an aging parent**. Most are aged 30–45. About 250K people use it each month. ARR is "double-digit millions" and it raised $30M from USV and Khosla in Oct 2026 ([Upstarts Media](https://www.upstartsmedia.com/p/tolan-raises-30m-for-ai-companion-you-trust), [Global Dating Insights](https://www.globaldatinginsights.com/featured/tolan-ai-companion-raises-30m-funding/)). It is adding a free tier after raising prices ([aicompanionguides](https://aicompanionguides.com/blog/tolan-review-2026/)).
- **Memory is still its weak spot.** In Sept 2026, Tolan staff admitted its Tolans are "struggling more with short term memory." Users in the same thread complained about repeated questions ([RoboRhythms](https://www.roborhythms.com/tolan-app-review/)). One review site says the memory problems make Tolan unsuitable for tracking **medication instructions or important dates** ([airframe.ai](https://www.airframe.ai/product/tolans-com/analysis)).
- **The category is small but growing.** Appfigures counts 337 revenue-generating AI companion apps. They earned $82M in H1 2025 and were on track for $120M+ for the year. Revenue per download rose to $1.18, and the top 10% of apps take 89% of revenue ([TechCrunch](https://techcrunch.com/2025/08/12/ai-companion-apps-on-track-to-pull-in-120m-in-2025)).
- **Character plus self-care already works at scale.** Finch makes roughly $1M+/month. Sensor Tower puts it at ~300–600K downloads/month, and one newsletter estimates $30–40M ARR ([Review Rounds](https://review-rounds.com/finch-business-model-bootstrapped-self-care-pet-app/), [Adapty](https://adapty.io/paywall-library/finch/)).
- **A character also works for money.** Cleo made $254M in revenue in 2025 with 1.3M paying subscribers ([Sacra](https://sacra.com/c/cleo/)).

**Takeaway:** the best gap is an audience Tolan already reaches but doesn't serve well, where *structured, visible memory* (meds, appointments, names) is the core job rather than a nice-to-have. That points to **family caregivers**.

---

## 1. Rules that apply to every candidate

- **New York (Article 47, in force Nov 2025):** the bot must disclose it is AI at the start and every 3 hours, and refer users who mention suicide or self-harm to crisis services. Fines are up to $15K/day.
- **California SB 243 (in force Jan 2026):** requires a published crisis protocol and lets users sue for $1,000 per violation. Annual reporting starts July 2027. SB 1119 (Sept 2026) adds a risk assessment for any feature likely to reach minors ([MoFo](https://www.mofo.com/resources/insights/251120-new-york-and-california-enact-landmark-ai), [FPF](https://fpf.org/blog/understanding-the-new-wave-of-chatbot-legislation-california-sb-243-and-beyond/), [recordinglaw](https://www.recordinglaw.com/us-laws/ai-laws/ai-companion-chatbot-laws/)).
- **AI therapy bans:** Illinois (WOPR Act, up to $10K per violation), Nevada (AB 406), Rhode Island and Maine bar AI from *delivering therapy*. Utah requires disclosure ([DLA Piper](https://www.dlapiper.com/en/insights/publications/2025/08/ai-mental-health-chatbots), [psychology.com map](https://psychology.com/ai-therapy/state-bans)). **Position the product as a companion or organizer, never as therapy.**
- **Teens are effectively off the table.** Character.AI removed open-ended chat for under-18s (Nov 2025), and the FTC sent 6(b) orders to seven chatbot companies ([The Hill](https://thehill.com/policy/technology/5578891-character-ai-children-chatbots-suicide/), [vibegraveyard](https://vibegraveyard.ai/story/ftc-child-chatbot-inquiry/)).

---

## 2. Twenty candidate audiences

Scores run 1–5 on five factors: Market (size × willingness to pay), Gap, Acquisition (ease), Build (5 = easiest) and Regulation (5 = lowest risk). **Score** is the product of the five.

| # | Audience | Demand evidence | Competitors and public numbers | Market | Gap | Acquisition | Build | Regulation | Score |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Family / "sandwich" caregivers of aging parents (incl. dementia)** | 63M US caregivers, up 45% in 10 years; 17M "sandwich" caregivers; ~13M dementia caregivers; out-of-pocket cost $11,508/yr ($15,846 for dementia) ([AARP](https://www.aarp.org/caregiving/basics/caregiving-in-us-survey-2025/), [AARP press](https://www.aarp.org/press/releases/2026-10-28-aarp-family-caregivers-out-of-pocket-costs-jump-almost-60-in-five-years-to-more-than-11500-annually.html)). 54% of people in their 40s are sandwiched (Pew, via [AARP PRI](https://www.aarp.org/pri/topics/ltss/family-caregiving/caregiving-in-the-us-sandwich-generation/)). r/AgingParents 91.0K, r/dementia 70.7K, r/CaregiverSupport 52.8K (rankhog). | No consumer leader. Most players are employer-paid (ianacare, Wellthy) or early AI: Twilight/Twila (waitlist), Rezilia (launched Oct 2026), Evva, Caily ([Forbes](https://www.forbes.com/sites/christinecarter/2026/12/03/ai-caregiving-technology-for-aging-parents-what-families-should-know/), [McKnight's](https://www.mcknightshomecare.com/news/new-smartphone-application-leverages-ai-to-assist-family-caregivers/)). | 5 | 5 | 4 | 3 | 4 | **1200** |
| 2 | **GLP-1 users** | 12% of US adults currently take one and 18% ever have; 22% of 50–64s are on one ([KFF Nov 2025](https://www.kff.org/public-opinion/kff-health-tracking-poll-prescription-drug-costs-views-on-trump-administration-actions-and-glp-1-use/)). "Food noise" searches hit an all-time high in Apr 2025; most top TikToks are testimonies from women 30+ ([EurekAlert](https://www.eurekalert.org/news-releases/1083773)). r/Semaglutide 207.9K. | Shotsy ~$4.7M/yr, 1M downloads in 16 months, 350K MAU, ~1/3 pay, 2/3 of users find it through community groups ([Trends.vc](https://trends.vc/opportunities/companies/shotsy), [GLP-1 Digest](https://www.glp1digest.com/p/how-shotsy-grew-to-350000-monthly)). MeAgain $1.9M/yr; Appfigures: ~80K downloads and $600K in Nov 2026. 20 apps, typical revenue $81K ([Trends.vc category](https://trends.vc/opportunities/glp-1-companion-apps)). All are trackers with no warmth. | 4 | 4 | 5 | 4 | 3 | **960** |
| 3 | **Nurses and night-shift workers** | 45.5% of nurses meet criteria for shift work disorder ([meta-analysis](https://openscience.ink/circadian-biology/issues/11)). 51.8% of NHS staff on 6+ night shifts report loneliness ([INTERACT](https://www.researchsquare.com/article/rs-11051019/v1)). 50.3% of nurses are distressed ([Well-Being Index](https://www.mywellbeingindex.org/versions/nurse-well-being-index/)). 40% plan to leave within 5 years ([MedCity](https://medcitynews.com/2025/04/nursing-workforce-healthcare/)). r/nursing 1.2M. | Essentially no consumer companion; only scheduling and habit apps ([routinery](https://www.routinery.app/blog/best-habit-apps-shift-workers-night-shifts)). Hospitals could buy it later (replacing a nurse costs ~$90K). | 3 | 4 | 4 | 4 | 4 | **768** |
| 4 | **Perimenopause / menopause** | 42M perimenopausal US women ([MediaPost](https://www.mediapost.com/publications/article/408139/trend-update-how-to-market-to-the-perimenopausal.html)). 2B TikTok views in a year ([Exolyt](https://exolyt.com/blogs/three-emerging-communities-on-tiktok-that-are-hitting-the-mainstream-in-2026)). r/Perimenopause 175.9K, ~4x growth in H1 2025 ([KEYT](https://keyt.com/stacker-womens-health/2026/08/10/women-are-building-online-communities-to-get-answers-about-whether-theyre-in-perimenopause/)); r/Menopause 234.8K. | Midi at a $150M run rate (clinical) ([Femtech Insider](https://femtechinsider.com/midi-health-raises-50-million-series-c-for-menopause-care-platform/)). Balance has 500K–2M downloads. A wave of AI companions arrived in 2026: Meno, Harmoni, Menovia, Vieora (free), Maia ([Menovia](https://menovia.ai/), [thePause](https://thepause.ai/)). Crowded, but none is character-led. | 5 | 2.5 | 5 | 4 | 3 | **750** |
| 5 | **Job seekers after layoffs** | 1.21M announced US job cuts in 2025, the most since 2020; AI was the top cited reason in spring 2026 ([Challenger](https://www.challengergray.com/blog/2025-year-end-challenger-report-highest-q4-layoffs-since-2008-lowest-ytd-hiring-since-2010/)). 66% report search burnout ([Jobvite](https://pages.jobvite.com/rs/659-JST-226/images/2025-Job-Seeker-Nation-Report.pdf)); ~90% have been ghosted ([Huntr](https://huntr.co/research/2025-annual-job-search-trends-report)). r/cscareerquestions 2.4M, r/layoffs 199.6K. | Tools (Huntr, Teal, interview AIs), but no emotional companion. Churn when someone gets hired counts as success, so it needs a referral loop. | 3 | 4 | 4 | 4 | 5 | **720** |
| 6 | Pet loss | 46% of UK adults have lost a pet; 21% say it was harder than losing a person; 7.5% meet prolonged-grief criteria ([The Conversation](https://theconversation.com/one-in-five-britons-say-losing-their-pet-was-worse-than-losing-a-person-new-study-273410)). 57% feel stigma (RSPCA). | Almost no apps, so willingness to pay is unproven and use is episodic. | 2 | 4 | 4 | 5 | 4 | 640 |
| 7 | Fitness / habit beginners | Huge (r/loseit 4.2M, r/Fitness 12.6M) | Finch dominates self-care pets ($1M+/mo) | 5 | 2 | 3 | 4 | 5 | 600 |
| 8 | New dads | ~10.4% paternal postpartum depression, ~50% if the partner is depressed ([KDHE](https://www.kdhe.ks.gov/DocumentCenter/View/2884/Paternal-PPD-Overview-for-Providers-PDF)); r/daddit 2M | Almost none | 2 | 5 | 3 | 4 | 4 | 480 |
| 9 | Remote workers / solo founders | 23% name loneliness as a struggle ([Buffer 2023](https://buffer.com/state-of-remote-work/2023)) | Generic | 2 | 3 | 3 | 5 | 5 | 450 |
| 10 | Insomnia / 3 a.m. | 10–15% of adults have chronic insomnia; fewer than 1,000 behavioral sleep specialists in the US ([MedicalDaily](https://www.medicaldaily.com/sleep-2026-annual-meeting-insomnia-cardiovascular-risk-shift-work-cbt-i-findings-475735)); r/sleep 713.6K, r/insomnia 201.8K | Calm, BetterSleep, Sleep Reset (~$297 per 28 days) ([TechCrunch](https://techcrunch.com/2023/03/29/meditation-app-simple-habit-sells-to-wellness-marketplace-ingenio-pivots-the-company-to-sleep-reset)); screen time works against sleep | 4 | 3 | 3 | 4 | 3 | 432 |
| 11 | International students / expats | 52.2% of international students report high loneliness ([BCPH Review](https://www.bcphreview.org/article/138073-mental-health-factors-stress-loneliness-and-academic-performance-in-domestic-vs-international-college-students)); r/expats 266.8K | Generic plus language apps; low willingness to pay | 3 | 3 | 3 | 4 | 4 | 432 |
| 12 | Men's loneliness | 11% of young men have no close friends; 20% would turn to no one in a crisis; 7% would turn to AI ([Young American Men 2025](https://youngamericanmen.com/data/2025)) | Fragmented | 3 | 3 | 3 | 4 | 3 | 324 |
| 13 | Autistic adults | r/autism 599.8K; Goblin Tools is the beloved tool ([APUK](https://www.autisticparentsuk.org/post/autistic-parents-and-ai-tools-for-empowering-effective-functioning)) | Utilities, not companions | 3 | 3 | 3 | 4 | 3 | 324 |
| 14 | Language learners | Market $1.54B; r/languagelearning 3.4M ([BoA](https://www.businessofapps.com/data/language-learning-app-market/)) | Duolingo Lily video calls, Speak ($100M ARR), Praktika ($55M ARR), Talkpal (5M+) ([Yahoo/Forbes](https://finance.yahoo.com/news/1-billion-ai-startup-backed-144613265.html)); very high acquisition costs | 5 | 2 | 2 | 3 | 5 | 300 |
| 15 | Social anxiety practice | Niche | Many tiny "rizz" apps with 19 to 500+ downloads ([TrueRizz](https://play.google.com/store/apps/details?id=com.lindapps.flirt&hl=en_US)) | 3 | 2 | 3 | 4 | 4 | 288 |
| 16 | Grief / bereavement (human) | 0.9–1.4M newly widowed per year; ~40% have first-year depression ([Facts PDF](https://cdn.prod.website-files.com/669936a4df613dd189948caa/68a6411b09609a4f62cedcef_de56ac30bd0bacf74643cf441e40853e_Widows%20and%20Widowers%20in%20America.%20The%20Facts.pdf)) | Grief Works (10K+ downloads); griefbots ethically fraught ([Cambridge](https://www.sciencedaily.com/releases/2024/05/240508201408.htm)) | 3 | 4 | 2 | 4 | 2 | 192 |
| 17 | Older adults living alone | 40% of adults 45+ are lonely; 23% of lonely people want AI companionship ([AARP Dec 2025](https://press.aarp.org/2025-12-03-New-AARP-Research-Loneliness-is-on-the-Rise)) | ElliQ ($249 plus ~$40–59/mo; 48 interactions/day in NY) ([NYSOFA](https://aging.ny.gov/news/nysofa-extends-partnership-provide-elliq-ai-companion-program-older-adults-announces-new)); Meela ($40/mo phone calls, $3.5M from Bain Capital Ventures) ([MobiHealth](https://www.mobihealthnews.com/news/meela-launches-and-secures-35m-tackle-loneliness-older-adults)) | 5 | 3 | 2 | 2 | 3 | 180 |
| 18 | Money anxiety | 46% of Gen Z avoid checking their balance ([US Bank](https://www.usbank.com/about-us-bank/news-and-stories/article-library/survey-financial-avoidance-trending-with-younger-generations-these-digital-tools-can-help.html)) | Cleo ($254M; it owns the niche); fintech regulation | 5 | 2 | 4 | 2 | 2 | 160 |
| 19 | Diabetes / medication adherence | Large | mySugr has 6M accounts but tiny in-app revenue (~$40K/mo US iOS) ([Sensor Tower](https://sensortower.com/ios/us/mysugr-gmbh/app/mysugr-diabetes-tracker-log/516509211/)); dosing liability | 4 | 3 | 2 | 2 | 2 | 96 |
| 20 | Teens / exam students | 88% of Indian school students turn to AI when stressed ([survey](https://blog.xarkas.com/88-students-turn-to-ai-during-stress-survey-finds-chatgpt-the-most-popular-tool/)) | Excluded: SB 243 + SB 1119 + FTC | — | — | — | — | 1 | excluded |

---

## 3. Top 5 in detail

### #1 Family caregivers of aging parents ("sandwich generation"). Score 1200

- **Why it wins:**
  - It is Tolan's own unmet user (1 in 6), and the right buyer: women 35–55 who are already spending ~$11.5K/yr on care.
  - No consumer app has broken out. The players are employer-paid or still in beta.
  - Tolan's main weakness (forgetting things) is exactly what this audience can't tolerate. Making memory the product is the edge.
- **Willingness to pay:** high pain, money already being spent, and families pay ~$40/mo for Meela to call a parent.
  - Price at **$12.99/mo or $79.99/yr**.
  - Later, a **"Family" tier at $19.99** that adds a sibling share and a check-in call to Mom (overlaps with #17).
- **UGC and acquisition:**
  - "Dementia caregiver" has ~158M TikTok posts, and creators like Debra Kostiw (400K+ followers) post about it ([MM+M](https://www.mmm-online.com/home/channel/tiktok-shaping-caregiving-narratives-alzheimers-dementia/)).
  - Hashtags: #SandwichGeneration, #caregiverburnout.
  - Meta POV ad idea: "3 a.m., Mom called again. Someone texted back."
  - Facebook dementia groups, with an employer channel (ianacare-style) later.
- **Risk:**
  - Caregiver depression and suicidal ideation need the NY/CA crisis protocol.
  - Never give medication or dose advice. Only *remember and remind* what the user tells it.
  - No therapy claims, because of the IL/NV bans.
- **Build:**
  - Structured memory: a "people / meds / appointments / promises" graph the user can see and edit, plus regular chat.
  - Proactive texts first.
  - Voice is optional for v1.
- **Theme: "Kettle", a small enchanted teakettle that lives in your kitchen.**
  - The metaphor: in a house full of people who need you, the kettle is the one thing that looks after *you*. "Put the kettle on" is permission to stop.
  - Memory: a visible **"fridge door"** of notes (Mom's meds, the neurologist's name, what your brother promised).
  - Wardrobe: tea cozies and mugs.
  - The planet becomes a cottage kitchen that gets warmer as you take breaks.
  - Sample notification: "Mom's neuro appt is Thu 2pm. Want a 3-line summary to send your brother?"
  - Alternative: a lighthouse keeper.
- **Supporting quote:** an ElliQ member, on what having a companion does: "someone to talk to, and I don't get so frustrated by being alone" ([ElliQ caregivers page](https://elliq.com/pages/caregivers)).

### #2 GLP-1 users. Score 960

- **Why:**
  - Proven willingness to pay: Shotsy has ~1/3 of active users paying, at $35–70/yr.
  - Free discovery through Facebook and Reddit communities.
  - Every current app is a cold tracker. Paraphrased Shotsy reviews praise matching drug levels to when "food noise" comes back, but nobody offers *emotional* support for identity change, social eating, or plateaus.
- **Risk:**
  - Dosing questions (especially about compounded drugs) and eating-disorder triggers.
  - Hard rules: no dose recommendations, no calorie-restriction pushing, and ED-risk screening.
- **Theme: "Shell", a tortoise.**
  - Slow and steady, and it carries its home.
  - "Shell day" is the weekly shot ritual.
  - Protein and strength training are framed as "building your shell" (muscle-loss worry).
  - The planet is a pond garden.
  - It avoids weight-shaming visuals.

### #3 Nurses and night-shift workers. Score 768

- **Why:**
  - The loneliness is structural: 51.8% on heavy nights. Being awake while everyone else sleeps is exactly the case for a companion that texts first.
  - #NurseTok is a large UGC culture.
  - Possible B2B upsell to hospitals (retention ROI ~$90K per nurse replaced).
- **Monetization:** consumer at $9.99/mo, then hospital or union licenses.
- **Theme: a nocturnal raccoon named "Rook" who works your shift.**
  - Check-in at 3 a.m. break.
  - Debrief on the walk to the car.
  - Guards your daytime sleep (mutes everything, then texts when you wake).
  - Metaphor: nocturnal animals thrive at night; you're not broken for living on a different clock.

### #4 Perimenopause. Score 750

- **Why:** the best organic acquisition of any candidate (billions of TikTok views, a subreddit growing 4x) and a high-spending demographic that overlaps with caregivers.
- **The catch:** 6+ AI companion apps launched in 2026, and Vieora is free. Win on character and humor, not features.
- **Theme: "Ember", a baby dragon.**
  - Hot flashes as dragon fire. The message: "your fire isn't going out, it's changing."
  - 3 a.m. insomnia company.
  - A brain-fog notebook the user can export for her doctor.
  - Built for shareable, funny UGC.
- **Risk:** HRT and medical claims. Stay a tracker and companion, and have a "bring this to your doctor" export.

### #5 Job seekers after layoffs. Score 720

- **Why:** a large, recurring population (1.2M announced cuts in 2025, with AI-driven cuts in 2026), deep burnout, and the lowest regulatory risk.
- **Weakness:** short customer lifetime and price-sensitive users. Fix with a weekly price and a "got hired" alumni referral program.
- **Theme: "Billy", a mountain goat.**
  - Climbs rejection cliffs one ledge a day.
  - Remembers every interviewer's name and follow-up date.
  - Treats ghostings as altitude gained.

**Honorable mentions:**
- Pet loss (gap and shareability are high, but willingness to pay is unproven).
- New dads: theme an **emperor penguin**, since the father incubates the egg. The metaphor is strong but the market is small.

---

## 4. Recommendation

**Lead with family caregivers ("Kettle").**
- It scores highest.
- Tolan already validates the buyer (women 30–45, 1 in 6 caregivers) but serves them with alien whimsy and weak memory.
- The ad story sells a feeling ("someone finally asks how *you* are").

**Then expand through the overlap:**
- Perimenopause: the same women aged 45–55.
- The older parent: a check-in call from Kettle to Mom, paid for by the daughter. That is Meela's $40/mo model, which turns Kettle into a two-sided family product.

**Keep GLP-1 ("Shell") as the backup option** if caregiver acquisition costs come in high. Its acquisition through community groups is already proven.

**Caveats:**
- Most revenue figures are third-party estimates.
- Subreddit counts are rankhog snapshots from Dec 2026.
- The Buffer remote-work figure is from 2023.
