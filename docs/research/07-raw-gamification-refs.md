# Slowglass: gamification research, from Tamagotchi done kindly to the Glasshouse Year

Scope: mechanics and psychology from Tamagotchi, Finch, Neko Atsume, Animal Crossing, Pikmin Bloom, Kinder World, Spiritfarer, Unpacking, Duolingo, Headspace/Calm, humane-design research and the regulation in force or proposed as of 2026-12-06. Every mechanic is tested against the plan's hard constraints: no punishing streaks, nothing wilts or dies, no guilt or FOMO, no "I miss you", no loot boxes, currency or paid variable rewards, no weight-based rewards, eating-disorder safe, wellness not medical, care never paywalled, premium in tone.

---

## 0. TL;DR

1. **Tamagotchi's hook was being needed, not the fear of loss.** Turkle calls nurturing the "killer app" of human–machine bonding, and her line "we nurture what we love, but we love what we nurture" is the design brief ([LRB "Tamagotchi Love"](https://www.lrb.co.uk/the-paper/v28/n08/sherry-turkle/diary); [Futuremade interview](https://www.futuremade.group/mechine-dialogues/sherry-turkle-artificial-intimacy)).
   - The harm came from three parts: needs that decay and can't be paused, deaths caused by "care mistakes", and later a *paid* babysitter in place of a pause ([Wikipedia: Tamagotchi](https://en.wikipedia.org/wiki/Tamagotchi); [Tamagotchi effect](https://en.wikipedia.org/wiki/Tamagotchi_effect); [TamaVault Uni evolution](https://tamavault.com/devices/uni/evolution-chart/)).
   - Keep the care. Drop the decay, the death and the paid pause.
2. **Neko Atsume is the closest model for Slowglass:** your absence is the input. Visitors come while the app is closed, it sends no push notifications, and the worst outcome of neglect is a slightly less efficient collection ([pudgycat.io](https://pudgycat.io/neko-atsume-idle-game-boom-japan/); [ludusnovus](https://ludusnovus.net/2015/07/30/the-feline-grace-of-neko-atsume/)).
3. **Brumation is a good fit, biologically as well as emotionally.** In Mediterranean *Testudo* species (Hermann's is in the plan's species list), roughly one scute ring forms per year, and the annulus marks the break in growth that hibernation causes ([Hermann's ring study](https://www.researchgate.net/publication/233608881_An_assessment_of_the_reliability_of_growth_rings_counts_for_age_determination_in_the_Hermann's_Tortoise_Testudo_hermanni)). The rest itself draws the line in the shell.
   - Make rest a ring, not a gap.
4. **The most important structural finding is about reward timing.** Expected, contingent rewards undermine intrinsic motivation (d ≈ −0.28 to −0.40). Unexpected or non-contingent rewards do not, and informational positive feedback *raises* it (d ≈ +0.33) ([Deci, Koestner & Ryan 1999](https://home.ubalt.edu/tmitch/642/articles%20syllabus/Deci%20Koestner%20Ryan%20meta%20IM%20psy%20bull%2099.pdf)).
   - Rule: **predictable timing, surprising content, never contingent on frequency, never purchasable.** Hollis's "noticed" cards count as informational feedback, the good kind.
5. **Plan conflict 1: rings tied to logging.** If a ring only appears when a shot is *logged*, it becomes a contingent reward for medication-logging, and a pause in supply or treatment turns into a "missed ring", which is a streak in disguise.
   - Fix: rings accrue by calendar time. The ritual only *colours and inscribes* the ring. Paused or missed weeks lay down a "rest band".
6. **Plan conflict 2: food-linked plants.** "Fig grows from protein days" is food quantification. ED research singles out gamified goal-setting and number fixation as risk factors ([systematic review, PMC 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12547374/); [Eikey, BJPsych Open](https://www.cambridge.org/core/journals/bjpsych-open/article/effects-of-diet-and-fitness-apps-on-eating-disorder-behaviours-qualitative-study/2D1EE739D97AB3EFC6573835E4C527BD)).
   - Fix: food-linked plants are opt-in. If the ED screen is positive or numbers-free mode is on, they are remapped automatically to non-food rituals.
7. **Regulation now names streaks.** The EU Digital Fairness Act proposal (published 12 Nov 2026) targets features "designed, or reasonably foreseeable, to encourage excessive or compulsive use", including "streaks, rewards or penalties that encourage frequent return visits", and expects easy switches to turn them off ([Taylor Wessing, Oct 2026](https://www.taylorwessing.com/en/insights-and-events/insights/2026/10/eu-digital-fairness-act-dark-patterns-and-addictive-designs); [TLT DFA PDF](https://cdn.prod.website-files.com/6809d57c274cc79c237dcb69/6aba80460174513cba85b2f9_TLTD_00350_Digital%20Fairness%20Act%202026_v11.pdf)).
   - Earlier drafts of California SB 243 named "rewards at unpredictable intervals" and "I miss you" messages as manipulative ([Assembly analysis Jul 2025](https://apcp.assembly.ca.gov/system/files/2025-07/sb-243-padilla-apcp-analysis.pdf)). The clause probably did not survive into the chaptered law, but design as if it had.

---

## 1. Source mechanics: what works and what harms

### Tamagotchi (1996; Uni 2023)
- **Loop:** need → fill it → warm response → stronger bond → the next need feels urgent. Unmet needs stay open in the mind, a Zeigarnik-style pull ([abstractopedia](https://abstractopedia.org/domain-specific/tamagotchi_effect/); [Affenstunde](https://affenstunde.com/2025/07/25/why-every-product-manager-should-study-tamagotchis/)).
  - Not being able to switch it off became, for children, evidence that it was alive (Turkle, *Alone Together*).
- **Life stages:** happiness decides the teen form and care mistakes decide the adult. On the Uni, mistakes carry over between stages, so an unhealthy teen *cannot* become a healthy adult ([TamaVault](https://tamavault.com/devices/uni/evolution-chart/); [Tamagotchi wiki: Care](https://tamagotchi.fandom.com/wiki/Care)).
- **Harms:**
  - The original died within about half a day if neglected ([Tamagotchi effect](https://en.wikipedia.org/wiki/Tamagotchi_effect)).
  - Children "cried hysterically" over dead pets, and schools banned the toy ([focusdog](https://focusdog.app/magazine/tamagotchi-effect-virtual-pets-and-focus/); [americanpop](https://americanpop.substack.com/p/pocket-mortality-how-tamagotchi-taught)).
  - Guilt filled the gap left by deaths the device never explained.
  - The pause was a hack on the 1996 model, became a real feature later, and was then *replaced by a paid sitter/nanny* on Pix and Uni ([Wikipedia](https://en.wikipedia.org/wiki/Tamagotchi); [sciencedesk](https://sciencedesk.blog/how-to-pause-tamagotchi)). This is the exact monetise-the-anxiety pattern Duolingo later scaled up.
- **Keep:** being needed in small ways, a visible life arc, a body that records your history, and generations (heritage).

### Finch
- **Loop:** complete a micro-goal → the pet gets energy → it goes on an adventure → it comes back in the evening with a story and a reflection prompt.
  - The "future return timing" is built into the structure of the day ([note.com teardown](https://note.com/pubvoice/n/n9f2a0fe8d290?hl=en)).
  - The pet asks "what was fun today?", which redirects self-blame into caring for the pet ("projection") ([same](https://note.com/pubvoice/n/n9f2a0fe8d290?hl=en)).
- **Liked:** shame-free, missed days aren't punished, "lazy day" goals ([Sooth Health](https://soothhealth.com/finch-self-care-app-review/); [Habitbox](https://habitbox.app/blog/finch-app-review)).
- **Disliked:**
  - Rainbow-stone currency plus a shop.
  - Billing surprises and a 2.4 rating on Trustpilot against 4.9 on the App Store.
  - Repetitive content, and events that feel promotional ([Mindtastik](https://mindtastik.com/finch-app-review)).
  - Notifications that cause guilt: "Noodle wanted to share something with me" ([justuseapp](https://justuseapp.com/en/app/1528595748/finch-self-care-pet/reviews)).
  - Once the adventure is over, people don't come back.
  - "one more thing to tend in month three" ([Habitbox](https://habitbox.app/blog/finch-app-review)).
  - A psychologist calls the loop "operant conditioning with intermittent reinforcement" ([Sooth](https://soothhealth.com/finch-self-care-app-review/)).
  - Pratt critique: the paywall makes wellness depend on the ability to pay ([Pratt IxD](https://ixd.prattsi.org/2025/09/design-critique-finch-ios-app-2/)).

### Neko Atsume (CEDEC best game design 2015; NA2 2024)
- **Loop:** put out food and toys, close the app, come back to find cats have visited, left gifts, and left a silhouette in the log if you missed them.
  - The game *tells you to leave*.
  - No push notifications. The only effect of neglect is an empty bowl ([pudgycat](https://pudgycat.io/neko-atsume-idle-game-boom-japan/); [Scott Fine](http://scottfinegamedesign.com/design-blog/tag/Neko+Atsume); [Spinoff](https://thespinoff.co.nz/culture/31-12-2015/summer-reissue-this-week-i-played-japanese-cat-pleasurer-neko-atsume)).
- **Mementos:** a cat that has visited "many times" leaves a rare memento "as a sign of friendship". It shows on that cat's Catbook page, next to its visit count and your chosen "best shot" ([Wikipedia](https://en.wikipedia.org/wiki/Neko_Atsume); [Catbook wiki](https://nekoatsume.fandom.com/wiki/Catbook)).
- **Risk:** NA2 added goodies that wear out and need repair (mild decay) and a Cat's Club subscription. Avoid the decay.

### Animal Crossing: New Horizons
- **Real-time clock and seasons.** Short daily sessions, a sense of "progress simulation", and a way to structure days in lockdown ([ACM SIGDOC '24](https://dl.acm.org/doi/fullHtml/10.1145/3641237.3691689)).
  - Players' basic psychological needs were met ([PMC qualitative SDT study](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9022176/)).
  - The Oxford/Nintendo data linked play time to higher wellbeing ([TheGamer](https://www.thegamer.com/animal-crossing-good-for-mental-health/)).
- **Natural stopping points.** Building takes a real day, and shops close at night ([Medium](https://lorgoncewas.medium.com/therapeutic-mechanics-of-animal-crossing-8b5f03276b3b); [ChronicReload](https://www.chronicreload.com/blog/stardew-valley-vs-animal-crossing)).
- **Museum.** Blathers responds to every donation with a short lecture and a personality reaction. The museum starts barren and grows more elaborate. Empty spaces show what is missing.
  - The Cambridge *Public Humanities* paper names "a habit with intermittent rewards and increased access over time" as the lesson ([Cambridge](https://www.cambridge.org/core/journals/public-humanities/article/designing-the-virtual-museum-with-animal-crossing-new-horizons/93606C8166446F088E4B7528694E773B); [Play the Past](https://www.playthepast.org/?p=6880); [AC wiki](https://animalcrossing.fandom.com/wiki/Museum)).
- **Harms:**
  - Coming back after time away means weeds and cockroaches, villagers remarking on your absence, and in New Leaf, dead flowers and villagers who moved out ([Sportskeeda](https://sportskeeda.com/esports/how-get-rid-cockroaches-animal-crossing-new-horizons); [Vocal](https://vocal.media/gamers/what-to-expect-when-you-haven-t-played-animal-crossing-in-a-while)).
  - Players say they dread going back ([Yahoo Tech](https://tech.yahoo.com/gaming/articles/animal-crossings-next-players-revisiting-144500826.html)).
  - Seasonal critters create FOMO for a whole year.

### Pikmin Bloom
- **Design brief:** "make the simple act of walking enjoyable". You open it, plant, and close it again. The developers describe it as "a life log", so they hope for brief daily check-ins ([Scopely 5th-anniversary interview](https://www.scopely.com/en/news/4gamer-pikmin-bloom-turns-five-inside-the-games-mission-to-make-everyday-walks-more-fun)).
- **Mechanics:**
  - Postcards from the places you go.
  - A map that becomes a diary ([Weverse](https://magazine.weverse.io/article/view/1334?lang=en)).
  - Big Flowers that players bloom together anonymously, and a monthly "Flower of the Month" ([Nintendo Life](https://www.nintendolife.com/features/first-look-pikmin-bloom-niantics-walktastic-follow-up-to-pokemon-go-soft-launches-today); [Pikmin Bloom Dec 2026](https://pikminbloom.com/en/news/dec26-flowerforecast)).
- **Risk:** flowers fade after a week, which is a soft decay meant to pull you back. Reviewers say it is "more a fitness app than a game" ([Wikipedia](https://en.wikipedia.org/wiki/Pikmin_Bloom)).

### Kinder World
- **Design:**
  - Plants **can't die**, and you **can't speed up** growth.
  - Two sessions a day. Water is "enriched" by a kindness activity, but plain watering always works.
  - Every plant is procedurally unique.
  - Samy the dog *tells players not to stay too long* ([App Store](https://apps.apple.com/us/app/kinder-world-wellbeing-plants/id1541796687); [TrendWatching](https://www.trendwatching.com/innovation-of-the-day/houseplant-game-kinder-world-blends-play-with-science-backed-self-care)).
- **Feedback:** players say it "never makes you feel guilty". Complaints are grind, paywalled items, and "doesn't feel like a game" ([NZ reviews](https://apps.apple.com/nz/app/kinder-world-cozy-plant-game/id1541796687?see-all=reviews&platform=iphone)).

### Spiritfarer
- **Care as play:** grief becomes small, repeated acts of care ([Kalender, DergiPark](https://dergipark.org.tr/tr/download/article-file/5164736); [Unlocking the Everdoor](https://www.researchgate.net/publication/379111771_Unlocking_the_Everdoor_analyzing_the_serious_game_Spiritfarer)).
- **The hug:** a one-button gesture that raises mood, with an animation unique to each character ([GamesRadar](https://www.gamesradar.com/spiritfarer-takes-you-on-a-deeply-moving-journey-that-reminds-you-those-who-leave-us-are-never-really-gone/); [Beverly wiki](https://spiritfarer.fandom.com/wiki/Beverly)).
- **Favourite foods:** learning what each spirit loves is a form of intimacy ([Gamers Heroes](https://www.gamersheroes.com/game-guides/spiritfarer-food-giving-guide/)).
- **The Everlight:** one tool that never breaks. "No one can ever come to harm", and "I, as a player, also felt cared for" ([GameSpot](https://www.gamespot.com/reviews/spiritfarer-review-purrrgatory/1900-6417533/)).
- **The Everdoor:** a ritual goodbye.

### Unpacking (BAFTA Game of the Year and Narrative, 2022)
- A life told only through objects. Objects come back, wear over time (the plush pig), or get left behind.
- After each level, a snapshot goes into a photo book with a one-line caption.
- Over 14,000 foley effects, a unique sound for every object ([Wikipedia](https://en.wikipedia.org/wiki/Unpacking_(video_game)); [Disegno](https://disegnojournal.com/newsfeed/unpacking-cosy-video-games); [Medium](https://medium.com/@glorc/unpacking-environmental-storytelling-524619ab82a7)).

### Duolingo
- **Streak anxiety:**
  - Logging a lesson at midnight to protect the number, with no real study.
  - The flame animates faster as midnight approaches.
  - Streak Freezes for sale, and unlimited freezes in Super, i.e. "selling permanent immunity from streak anxiety" ([datafield case study](https://datafield.dev/algorithmic-addiction/part-03/chapter-16/case-study-01.html); [Yu-kai Chou](https://yukaichou.com/gamification-analysis/streak-design-gamification-motivation-burnout/); [ALIVE library](https://alivedesignlibrary.com/entries/streaks-as-a-dark-pattern.html)).
- **Guilt notifications:**
  - The "passive-aggressive" reminder ("These reminders don't seem to be working…") is, by Duolingo's own account, one of its most successful notifications ([Solve Marketing](https://solve-marketing.agency/blog/en/ads-cases/duolingo-en/)).
  - Users said "my heart breaks" ([Yahoo/Mashable](https://nz.news.yahoo.com/why-does-duolingo-owl-scare-183652485.html)).
  - Reminders sent 23.5 hours after the last session work best ([Salesflare](https://blog.salesflare.com/duolingo-iconic-product-e3df449017df)).
- **Defence:** freezes cut churn and make the streak "more sustainable" ([UX Mag](https://uxmag.medium.com/the-psychology-of-hot-streak-game-design-how-to-keep-players-coming-back-every-day-without-shame-3dde153f239c)).

### Headspace and Calm
- Headspace shows streaks without emphasising them, softens its messaging after a break, and has no leaderboards ([Trophy](https://trophy.so/blog/headspace-gamification-case-study-streaks-badges-and-retention)).
- **Pressure still shows up:**
  - A user fast-forwarded meditations to keep a streak ([Mindful.org](https://www.mindful.org/what-does-headspace-want/)).
  - Headspace reviewers mention streaks 4.7 times as often, and complain about streak resets demotivating them ([Relative Insight](http://relativeinsight.com/analyzing-mindfulness-app-reviews-calm-vs-headspace/)).
  - Mechanics that create performance pressure or compulsive checking undermine mindfulness ([guul.games summary of Frontiers 2025](https://guul.games/blog/gamification-in-mindfulness-apps-examples-and-results)).
  - Insight Timer's Day-30 retention, roughly double, is credited to its *community* features ([same](https://guul.games/blog/gamification-in-mindfulness-apps-examples-and-results)).

### Research and regulation
- **SDT / PENS.** Autonomy, competence and relatedness each independently predict enjoyment and future play ([Ryan, Rigby & Przybylski 2006](https://www.researchgate.net/publication/225998888_The_Motivational_Pull_of_Video_Games_A_Self-Determination_Theory_Approach); [PENS](https://selfdeterminationtheory.org/player-experience-of-needs-satisfaction-pens/); [Przybylski et al. 2010](https://selfdeterminationtheory.org/wp-content/uploads/2014/04/2010_PrzybylskiRigbyRyan_ROGP.pdf)).
- **Overjustification.** See TL;DR item 4 ([Deci et al. 1999](https://home.ubalt.edu/tmitch/642/articles%20syllabus/Deci%20Koestner%20Ryan%20meta%20IM%20psy%20bull%2099.pdf); contested by [Lepper et al.](https://pubmed.ncbi.nlm.nih.gov/10589298)).
- **Cozy.** Coziness is "the fantasy of safety, abundance, and softness". Cozy sensory cues "can be more powerful for adults" ([Project Horseshoe 2017](https://projecthorseshoe.com/reports/featured/ph17r3.htm); [Lost Garden](https://lostgarden.com/2018/01/24/cozy-games/)).
- **Gamification ethics.** Kim & Werbach's four tests: exploitation, manipulation (works only because the user is unaware of it), harm, and moral character ([Kim & Werbach 2016](https://files01.core.ac.uk/download/219378674.pdf); [MDPI on health tracking](https://www.mdpi.com/1660-4601/18/21/11052)).
- **Eating-disorder evidence:**
  - 75% of ED patients said MyFitnessPal contributed to their eating disorder (Levinson 2017).
  - Fitness tracking was a unique predictor of ED symptoms (Simpson & Mazzeo 2017).
  - Fixation on numbers (Eikey) ([summaries](https://pmc.ncbi.nlm.nih.gov/articles/PMC12547374/); [PMC longitudinal 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11304648)).
  - Perfectionism raises the risk.
- **FTC.**
  - The "Bringing Dark Patterns to Light" report (Sept 2022) found dark patterns do more harm in combination ([FTC](https://www.ftc.gov/reports/bringing-dark-patterns-light)).
  - Epic paid $245M in refunds over purchase dark patterns and cancellation that was hidden ([FTC](https://www.ftc.gov/business-guidance/blog/2022/12/245-million-ftc-settlement-alleges-fortnite-owner-epic-games-used-digital-dark-patterns-charge)).
- **EU.**
  - DSA Art. 25 ([E+H](https://www.eh.at/en/when-user-experience-becomes-a-legal-risk-the-dsa-dark-patterns-addictive-design-and-the-digital-fairness-act/)).
  - The Commission's preliminary February 2026 finding that TikTok's addictive design breached the DSA.
  - DFA Art. 15 bans paid variable rewards for minors, and the DFA would require fiat prices to be shown next to virtual currency ([PGRI](https://www.publicgaming.com/news-categories-m/regulatory-issues/16714-eu-digital-fairness-act-targets-loot-boxes-and-gambling-influencer-ads); [rwa-bible](https://rwa-bible.com/en/news/eu-digital-fairness-act-game-virtual-currency-supercell-candy-crush-2026/)).
- **Stores and ratings:** Apple 3.1.1 requires odds disclosure for randomised paid items ([PC Gamer](https://www.pcgamer.com/apple-now-requires-app-store-games-to-disclose-loot-box-odds/)). Since June 2026, PEGI rates new games with paid random items 16 by default ([tech-insider](https://tech-insider.org/mystery-boxes/mystery-boxes-vs-loot-boxes/)).

---

## 2. 28 mechanics, each with why it works, the risk, and the Slowglass adaptation

Each mechanic is tagged with an SDT need: **A** = autonomy, **C** = competence, **R** = relatedness.

**1. Small Wishes, care without decay** (Tamagotchi needs, Spiritfarer requests; R)
- **Why it works:** being needed is the bond, and "we love what we nurture".
- **Risk:** decaying meters, beeping, and the guilt of the open loop.
- **Adaptation:**
  - Hollis occasionally has *one* small wish about **his** world, never your body: "The stove wants lighting." "I'd like the seed tray sown before the frost."
  - Wishes never decay or expire as failures. If you don't act, he does it himself, slightly badly and deadpan ("Lit it myself. Eyebrows intact.").
  - At most one open wish. Never in push notifications.

**2. Shaped by care, with no bad branches** (Tamagotchi evolution; A)
- **Why it works:** your Hollis becomes visibly *yours*, which feeds identity and the IKEA effect.
- **Risk:** Uni-style care mistakes that lock in a worse adult form.
- **Adaptation:**
  - Hollis's patina, posture habits and bench objects drift toward the *kinds* of care you choose: a reader's spectacles get more worn, a walker's boots get muddier.
  - Every branch is equally handsome, and there is no ranking.
  - The rule lives in `packages/core`: evolution inputs are a ritual-*type mix*, never volume, adherence or weight.

**3. Rings by time, inscribed by ritual** (Tamagotchi body-as-record, tortoise annuli; C)
- **Why it works:** a permanent, cumulative record of time lived that never resets.
- **Risk:** if the ring needs a logged shot, it becomes a contingent reward for medication logging, a disguised streak, and it punishes shortages or medical pauses.
- **Adaptation:**
  - A ring accrues every 7 days (or the pill user's chosen Week Ring day) whether or not you log.
  - The Shot Day ritual *colours and inscribes* it (your line, the week's colour).
  - Unlogged weeks get a plain, lovely "quiet ring".
  - Paused periods lay down a narrow dark **rest band**, which is real annulus biology.
  - The UI never shows a count of consecutive rings.

**4. Brumation, or Winter Rest** (tortoise biology, Tamagotchi pause done right; A) — see §3.

**5. Visitors' Ledger** (Neko Atsume; R)
- **Why it works:** absence becomes the input, and returning gets a small "who came by?" delight with no guilt.
- **Risk:** visit timing tuned to bring you back, and silhouettes that create collection anxiety.
- **Adaptation:**
  - Garden creatures (a wren, a hawk-moth, a toad, a robin in winter, a hedgehog) visit the glasshouse on the real clock and season.
  - Visits happen at a fixed weekly budget, *independent of how often you open the app*. Opening ten times a day earns nothing extra.
  - No visitor push notifications, ever.
  - The ledger entry is Hollis's pencil sketch plus a dry note ("Toad. Sat in the fern for an hour. Didn't explain himself.").

**6. Friendship mementos** (Neko Atsume; R)
- **Why it works:** recurring presence earns a token, and you feel recognised.
- **Risk:** random rare drops create a variable-ratio pull.
- **Adaptation:**
  - A visitor's memento (a wren feather, a shed snakeskin, a snail shell) arrives on a **deterministic** visit count that the user can see ("visits: 7 of a usual 8").
  - It goes on the bench and is never randomised or sold.

**7. Naturalist's Register** (Catbook, AC museum, Blathers; C)
- **Why it works:** the museum grows elaborate, and the curator's commentary teaches something.
- **Risk:** empty silhouettes and completion percentages turn into a compulsion, and seasonal exclusives cause a year of FOMO.
- **Adaptation:**
  - One illustrated register page per visitor, plant and keepsake, each with a short Hollis lecture tied to his pet interests.
  - No percentage, no "complete the set" prompts, and no empty slots shown by default (optional toggle).
  - Everything seasonal *returns next year*, and the Almanac Shelf says when.

**8. Almanac seasons** (AC real-time; A)
- **Why it works:** seasons give the year structure, and novelty arrives in a natural rhythm.
- **Risk:** limited-time events, Pikmin-style promotional events, and hemisphere mistakes.
- **Adaptation:**
  - The glasshouse follows the user's hemisphere and the sun, which the plan already has.
  - Seasonal plants bloom; frost ferns appear on the panes in winter (frost, *not* the rough-day condensation); there are cuttings in spring.
  - No event is ever exclusive or monetised.

**9. Overnight growth** (AC builds take a day, Kinder World's "can't speed up"; C)
- **Why it works:** anticipation, a natural end to the session, and no grinding.
- **Risk:** a "come back tomorrow" pull if it is framed as urgent.
- **Adaptation:**
  - Seeds sown during a ritual show *tomorrow*.
  - Growth is capped per day, so watering five times does nothing.
  - No timers or countdowns. The change is simply there whenever you next look, even three weeks later.

**10. Lamplight hours and "That's enough glass for today"** (AC shops close, Kinder World's Samy; A)
- **Why it works:** the companion modelling a healthy stopping point builds trust and strongly signals premium quality.
- **Risk:** if it is overdone, it reads as a scold.
- **Adaptation:**
  - After about 20 minutes of chat, or late at night local time, Hollis yawns and offers a parting line. One tap continues; there is no hard lock.
  - This doubles as the companion-law break reminder (the plan's 3-hour AI disclosure).

**11. Rambles, send-off and return** (Finch adventures, Tamagotchi Travel; R)
- **Why it works:** a built-in "future return" and a story to come back to.
- **Risk:** Finch's "Noodle wants to share something" guilt, and people dropping off once the adventure ends.
- **Adaptation:**
  - On Shot Day or Sunday, Hollis potters off to the library, the cold frame, or "the Dorset coast, apparently". He returns with one find tied to *your* Field Notes interests: a pressed flower, a clipping about moss, a shanty verse.
  - Return timing is fixed (the next morning). The notification is optional and neutral ("A postcard is on the doormat.").
  - Errands reuse the same choreography, as the plan already says.

**12. Projection prompts** (Finch "what was fun today?"; R)
- **Why it works:** it bypasses self-blame by routing questions through the character.
- **Risk:** disguised surveillance ("did the fern get water?" really meaning "did *you* drink?"), which breaks the "nothing hidden" glass promise.
- **Adaptation:**
  - Projection only for *feelings*: "What was the best five minutes of your week? I'll press it."
  - Never covert health data collection. Any data question is asked plainly and shows the "because…" line.

**13. Fallow days count** (Finch lazy days, Kinder World plain watering; A)
- **Why it works:** removes all-or-nothing perfectionism.
- **Risk:** none of note.
- **Adaptation:**
  - "Rest" is a first-class ritual that grows *moss* (the plan already has moss green).
  - A day you mark as fallow is logged as care, not absence.

**14. Rituals choose the plants** (Kinder World enriched water, SDT autonomy; A, C)
- **Why it works:** a choice of activity plus visible effect gives both competence and autonomy.
- **Risk:** food- and exercise-linked plants carry ED risk, and dose-adherence plants imply medical gamification.
- **Adaptation:**
  - The user maps their own rituals to plants: walk → pear, call a friend → jasmine, sleep → night-blooming cereus.
  - Food-linked mappings are **off by default** and auto-remapped under an ED flag or numbers-free mode.
  - Never map to dose, weight, calories, steps or protein grams.

**15. Unique cultivars** (Kinder World procedural plants; A)
- **Why it works:** ownership, and nobody else's fig looks like yours.
- **Risk:** none.
- **Adaptation:**
  - Each plant is seeded by user ID plus ritual history and rendered from the shared gouache shader's parameter space (the W1 Blender pipeline, with variations baked into Rive).
  - The user can name cultivars ("the Thursday Fig").

**16. Sit With** (Spiritfarer hug; R)
- **Why it works:** a purposeless gesture of affection is the most bonding thing in the game.
- **Risk:** if a reward is attached, it becomes a chore.
- **Adaptation:**
  - Long-press Hollis to sit with him. He leans, with a personalised idle and foley.
  - No reward and no counter, ever.

**17. Learnable preferences** (Spiritfarer favourite foods, Tamagotchi snacks; R)
- **Why it works:** knowing what a friend loves is intimacy, and it gives Hollis his own life (the plan's "never just a mirror").
- **Risk:** food-giving mechanics are ED-adjacent.
- **Adaptation:**
  - Hollis has favourites that aren't food: a particular shanty, dandelion clocks, a type of weather, one Victorian murder trial.
  - The user discovers them through conversation, and Field Notes keeps a page *about Hollis*.

**18. Keepsakes that wear** (Unpacking objects, AC furniture; R)
- **Why it works:** objects carry a life. Patina proves time passed together.
- **Risk:** wear read as damage or decay.
- **Adaptation:**
  - Pressed memories become bench objects (the plan has about 60).
  - Over months they gain *patina, never damage*: a softened label, a sun-faded ribbon.
  - Tap one to reopen its memory.

**19. Snapshot and one-line caption** (Unpacking photo book, Ring Card; C)
- **Why it works:** closure for each chapter, and something to share.
- **Risk:** social comparison if numbers creep in.
- **Adaptation:**
  - Ring Card (9:16, already in the plan).
  - Add a seasonal **Glasshouse Plate**: a still of your glasshouse each solstice and equinox with one caption in Hollis's hand. No numbers, no body.

**20. Foley as reward** (Unpacking's 14k sounds; C)
- **Why it works:** sensory satisfaction with no extrinsic reward, the "soft" in cozy.
- **Risk:** none. Respect silent mode.
- **Adaptation:** a unique sound for each object and each gesture: the stove latch, a seed tray, nib on paper, glass wiped with a cloth.

**21. Pottering** (Tamagotchi cleaning, Unpacking tidying; C)
- **Why it works:** small tactile chores are restful, and the DiGRA-cited cozy mechanics are tidying and craft.
- **Risk:** chores that pile up while you're away.
- **Adaptation:**
  - Optional micro-gestures: wipe a pane, sweep leaves, turn a pot to the light.
  - Nothing accumulates while you're absent, so there are never "weeds".

**22. Pressed Herbarium life log** (Pikmin Bloom map-as-diary; C)
- **Why it works:** passive accumulation becomes a diary.
- **Risk:** fading flowers used as a return lever.
- **Adaptation:**
  - Each ritual leaves a pressed specimen in a herbarium book that never fades.
  - At year end, **The Almanac of Your Year**: a typeset, numbers-free keepsake of rings, visitors, plants and pressed notes, exportable as a PDF (it can reuse the Visit Brief's PDF generator).

**23. Postcards and cuttings** (Pikmin postcards, Tamagotchi generations; R)
- **Why it works:** relatedness beyond the dyad, and heritage.
- **Risk:** a social graph, leaderboards, contacting third parties (T3 in the plan).
- **Adaptation:**
  - The user can send a **cutting**, a link that gives a friend's new Glasshouse a seedling grown from yours, with your engraved line.
  - The user sends it themselves through the share sheet.
  - No friend list, feeds or counts. Defer to v1.1.

**24. The Common Vine** (Pikmin Big Flowers; R, optional)
- **Why it works:** anonymous collective progress, "you're not alone on this medicine".
- **Risk:** privacy, comparison, pressure.
- **Adaptation:**
  - A single vine on the far wall grows from *total anonymous* rings laid down by all users each week. "4,112 rings were laid down this week."
  - Opt-in only, aggregate only, and hidden in numbers-free mode.
  - Defer to v1.2.

**25. Rings counted, never consecutive** (anti-Duolingo; C)
- **Why it works:** a cumulative total keeps the sense of progress without loss aversion.
- **Risk:** any "X weeks in a row" text, a freeze, or an urgency animation.
- **Adaptation:**
  - Lint and eval bans on "in a row", "streak", "don't break", "keep it going", and on countdown visuals.
  - Rings are never lost.

**26. Gracious notification ceiling** (inverse of Duolingo's passive-aggressive reminder; A)
- **Why it works:** trust, and the DFA's on/off switch requirement.
- **Risk:** the "these don't seem to be working" guilt line, the 23.5-hour re-engagement timer.
- **Adaptation:**
  - Only user-scheduled notifications: Shot Day, Sunday Letter, Visit prep, refills.
  - After 3 ignored notes, Hollis *quietly lowers the cadence himself* and says so neutrally on your next visit ("I've been writing less. Tell me if you want more."). It is never framed as hurt.
  - Every proactive type gets its own switch in **Settings → Quiet Glasshouse**.

**27. Informational feedback, the "Hollis noticed" card** (SDT/CET positive feedback, d ≈ +0.33; C)
- **Why it works:** competence support with no controlling reward.
- **Risk:** praise for weight, or praise that feels evaluative.
- **Adaptation:**
  - Already in the plan: SQL patterns with evidence over ≥3 cycles.
  - Phrase as observation, not grade ("Thursdays after your walk, food noise ran quieter. Three weeks running isn't proof. It's interesting.").
  - Never mention weight.

**28. Rooms that open with time** (AC museum expanding, Tamagotchi stages; C)
- **Why it works:** a sense of progression and a world that keeps revealing itself.
- **Risk:** paywalled rooms, or unlocks contingent on engagement.
- **Adaptation:**
  - Small features appear by *calendar time since joining*, the same for everyone, free or paid: the Almanac Shelf in week 3, the cold frame in week 6, the rain barrel at ring 13.
  - Care is never gated. Members get cosmetic glasshouse styles only.

---

## 3. Brumation, or Winter Rest: a full design

**Biology:**
- Temperate pet tortoises brumate for about 2–4 months (Hermann's 12–16 weeks) from Oct/Nov to Mar/Apr in the northern hemisphere.
- They wake gradually over days, then have a warm bath and water ([Turtle Times](https://www.turtletimes.com/turtle-hibernation-brumation-guide/); [Turtle Island](https://turtle-island.org/tortoise-hibernation/); [reptilecoach](https://reptilecoach.com/tortoise-hibernation-complete-brumation-guide-for-beginners/)).
- Each growth break leaves an annulus ([Hermann's study](https://www.researchgate.net/publication/233608881_An_assessment_of_the_reliability_of_growth_rings_counts_for_age_determination_in_the_Hermann's_Tortoise_Testudo_hermanni)).
- **Don't borrow:** the pre-brumation fasting and the weight-loss monitoring. Both are ED-unsafe metaphors. Never reference them.

**How it starts** (all free, never a paid sitter as on the Tamagotchi Uni):
1. **User-invoked:** "Put Hollis down for the winter" for a holiday, burnout, a hospital stay, stopping or tapering the medicine, or just wanting quiet. The user picks a wake date or "when I come back".
2. **Absence-inferred (soft):** after N weeks with no opens (default 4, user-configurable), the *next* open treats the gap as brumation in hindsight: "I slept. Good timing on your part." It is never caused by the user, never sad, and no in-world state degrades.
3. **Seasonal invitation (opt-in, off by default):** at the first frost in the user's hemisphere, Hollis mentions his ancestors would be burrowing about now. It is purely flavour unless accepted.
   - Careful: January is peak resolution and GLP-1-start season, so never auto-dim then.

**While brumating:**
- All proactive notes and visitor notifications pause. Refill and prior-authorisation alerts **continue only if the user opts in**, since supply is a safety need. The crisis card is always reachable.
- The glasshouse dims to a straw-lined box under the bench. Frost-flowers on the panes (beautiful, *not* the rough-day condensation).
- The widget shows the sleeping box and the wake date.
- Plants rest. They never wilt.
- Rings keep accruing as **rest bands**: narrow, dark amber, handsome. In the shell cutaway (Shell Chapters) the rest reads as part of the life.

**Waking (2–3 opens, like the gradual warming):**
1. Hollis surfaces slowly and asks for "a warm bath", a one-tap foley ritual.
2. He shares one dream, built from pressed Field Notes.
3. He asks *one* "what's changed?" question with no catch-up demands.
- No backlog, no "you missed", and visitors come back as normal.
- Waking produces a **Spring Ring Card**.

**Why it's strong:**
- It answers the Tamagotchi nostalgia (the pet's life continues) without the 1996 harm.
- It maps directly onto real life with GLP-1 medicines: supply gaps, side-effect breaks, stopping, maintenance.
- It is the in-world form of the plan's v1.1 Step-Off/maintenance mode.
- It is also a DFA-friendly "pause everything" switch.

---

## 4. The Glasshouse Year: the loops at each timescale

| Cadence | Loop (all optional) | Never |
|---|---|---|
| Glance (widget) | Light, weather, who visited, Hollis's posture | Badges, red dots, counts |
| Visit (any day) | Sit With, Pottering, a Small Wish, chat on the Pane | Timers, daily caps that feel like loss |
| Weekly | The Ring (by time, inscribed by ritual), Ramble find, Sunday Letter, "Hollis noticed" | Consecutive counts, weight |
| Seasonal | Almanac turn, seasonal visitors and blooms, Glasshouse Plate | Exclusives, events, FOMO copy |
| Annual | Almanac of Your Year, Hollis's "hatch day" (your join anniversary) | Leaderboards, "year in numbers" |
| Life chapters | Shell Chapters (dose step, maintenance, a milestone you name), Brumation, Step-Off, cuttings | Failure branches, loss of anything earned |

**Reward contract (testable):**
1. Every reward is **free, unpurchasable and non-transferable**. There is no currency.
2. Timing is **calendar-driven**, so the number of opens doesn't change it.
3. Surprises are in the content, not in the odds.
4. No reward is keyed off weight, food quantity, steps or dose adherence.
5. Nothing that has been earned is ever lost or degraded.
6. Every proactive surface has a switch.

These go in `packages/contracts` as zod enums for reward triggers, with a CI test that fails if any trigger references `weight|calorie|protein_g|steps|dose_taken|session_count`.

---

## 5. Anti-patterns to ban in copy, lint and evals

- **Streak language and visuals:** "in a row", "streak", "don't lose", "keep it going", urgency animation, freezes ([Duolingo](https://datafield.dev/algorithmic-addiction/part-03/chapter-16/case-study-01.html)).
- **Guilt and absence copy:**
  - "I miss you", "Hollis is waiting", "wanted to share something with you" ([Finch guilt](https://justuseapp.com/en/app/1528595748/finch-self-care-pet/reviews); [SB 243 analysis](https://apcp.assembly.ca.gov/system/files/2025-07/sb-243-padilla-apcp-analysis.pdf)).
  - Passive-aggressive re-engagement copy ([Duolingo](https://solve-marketing.agency/blog/en/ads-cases/duolingo-en/)).
- **Decay of any kind:** absence weeds, cockroaches, departing characters ([ACNH](https://sportskeeda.com/esports/how-get-rid-cockroaches-animal-crossing-new-horizons)), and wear-and-repair goods (NA2).
- **Paying to relieve anxiety:** paid pause, sitter, or freeze ([Tamagotchi Uni](https://en.wikipedia.org/wiki/Tamagotchi); [Super Duolingo](https://datafield.dev/algorithmic-addiction/part-03/chapter-16/case-study-01.html)).
- **Monetised randomness:** random drops, gacha, currency of any kind ([DFA Art. 15](https://www.publicgaming.com/news-categories-m/regulatory-issues/16714-eu-digital-fairness-act-targets-loot-boxes-and-gambling-influencer-ads); [Apple 3.1.1](https://www.pcgamer.com/apple-now-requires-app-store-games-to-disclose-loot-box-odds/)).
- **Pressure to complete:** completion percentages and default empty silhouettes. Limited-time seasonal content.
- **Health-adjacent game mechanics:** food-, exercise- or weight-linked gamification by default ([ED review](https://pmc.ncbi.nlm.nih.gov/articles/PMC12547374/)). Sickness or "medicine" mechanics (Tamagotchi illness) entirely, since that is medical adjacency.
- **Covert collection:** data gathered through projection.

---

## 6. Metrics that won't corrupt the design

- **Duolingo and Headspace show Goodhart's law in practice:** users game the streak with midnight lessons and fast-forwarded meditations ([my-senpai](https://my-senpai.com/insights/why-people-quit-duolingo.html); [Mindful.org](https://www.mindful.org/what-does-headspace-want/)).
- **North-star metric:** weeks with at least one inscribed ring per active subscriber, and the in-app "did this week feel a bit lighter?" pulse.
  - Not DAU, session count or time in app.
- **Watch:**
  - Brumation re-entry rate (returning after rest is a *success*).
  - Opt-outs per notification type.
  - Share rate for Ring Cards and Plates.
  - ED-flag users' engagement with remapped plants.
- **Fail-safe eval:** PostHog alarm if any cohort shows bursts of compulsive checking (more than 15 opens a day). Respond with *calmer* surfaces, never by monetising it.

---

## 7. Changes to PLAN.md (for the orchestrator)

1. **Rings:**
   - Change "one ring per Shot Day" to "one ring per week of time lived. The ritual inscribes it, and pauses lay down rest bands."
   - Add the reward contract (§4) to `packages/contracts` and the CI ban test.
2. **Plants:**
   - Food- and exercise-linked mappings are opt-in, and auto-remapped under an ED flag or numbers-free mode.
   - The concept's "fig from protein days" becomes a user-chosen example, not the default.
3. **New v1 scope (small):**
   - Visitors' Ledger with deterministic mementos.
   - Naturalist's Register (no completion %).
   - Sit With.
   - Small Wishes.
   - Overnight growth.
   - The "That's enough glass" stop.
   - Quiet Glasshouse switches (DFA).
   - Brumation (user-invoked plus absence-inferred).
4. **Defer:**
   - Cuttings (v1.1).
   - Common Vine and Almanac of Your Year PDF (v1.2).
   - Unique-cultivar procedural variation (if W1's art budget is tight, ship 3 hand-made variants per plant).
5. **W1 art additions:**
   - Visitor creatures (about 8 for v1).
   - Frost-flower shader. It must be separate from the condensation shader.
   - Brumation box pose.
   - Rest-band ring style.
   - Pressed-specimen style.
6. **Eval and lint additions:**
   - Banned phrases from §5 in persona evals and UI copy lint.
   - A "notifications never reference absence" canary.

---

## Sources

- **Tamagotchi:**
  - [Wikipedia: Tamagotchi](https://en.wikipedia.org/wiki/Tamagotchi)
  - [Tamagotchi effect](https://en.wikipedia.org/wiki/Tamagotchi_effect)
  - [Turkle, LRB](https://www.lrb.co.uk/the-paper/v28/n08/sherry-turkle/diary)
  - [Turkle 2007 PDF](https://www.dhi.ac.uk/san/waysofbeing/data/communities-murphy-turkle-2007.pdf)
  - [Futuremade/Turkle](https://www.futuremade.group/mechine-dialogues/sherry-turkle-artificial-intimacy)
  - [TamaVault Uni](https://tamavault.com/devices/uni/evolution-chart/)
  - [Tamagotchi wiki Care](https://tamagotchi.fandom.com/wiki/Care)
  - [sciencedesk pause](https://sciencedesk.blog/how-to-pause-tamagotchi)
  - [abstractopedia](https://abstractopedia.org/domain-specific/tamagotchi_effect/)
  - [focusdog](https://focusdog.app/magazine/tamagotchi-effect-virtual-pets-and-focus/)
  - [americanpop](https://americanpop.substack.com/p/pocket-mortality-how-tamagotchi-taught)
  - [Affenstunde](https://affenstunde.com/2025/07/25/why-every-product-manager-should-study-tamagotchis/)
- **Finch:**
  - [Sooth Health](https://soothhealth.com/finch-self-care-app-review/)
  - [Habitbox](https://habitbox.app/blog/finch-app-review)
  - [Mindtastik](https://mindtastik.com/finch-app-review)
  - [justuseapp reviews](https://justuseapp.com/en/app/1528595748/finch-self-care-pet/reviews)
  - [note.com teardown](https://note.com/pubvoice/n/n9f2a0fe8d290?hl=en)
  - [Pratt critique](https://ixd.prattsi.org/2025/09/design-critique-finch-ios-app-2/)
  - [Android Authority](https://www.androidauthority.com/finch-habit-tracker-app-hands-on-3537434/)
- **Neko Atsume:**
  - [Wikipedia](https://en.wikipedia.org/wiki/Neko_Atsume)
  - [pudgycat](https://pudgycat.io/neko-atsume-idle-game-boom-japan/)
  - [ludusnovus](https://ludusnovus.net/2015/07/30/the-feline-grace-of-neko-atsume/)
  - [Scott Fine](http://scottfinegamedesign.com/design-blog/tag/Neko+Atsume)
  - [Spinoff](https://thespinoff.co.nz/culture/31-12-2015/summer-reissue-this-week-i-played-japanese-cat-pleasurer-neko-atsume)
  - [Catbook wiki](https://nekoatsume.fandom.com/wiki/Catbook)
- **Animal Crossing:**
  - [ACM SIGDOC '24](https://dl.acm.org/doi/fullHtml/10.1145/3641237.3691689)
  - [PMC SDT study](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9022176/)
  - [TheGamer/Oxford](https://www.thegamer.com/animal-crossing-good-for-mental-health/)
  - [Cambridge Public Humanities](https://www.cambridge.org/core/journals/public-humanities/article/designing-the-virtual-museum-with-animal-crossing-new-horizons/93606C8166446F088E4B7528694E773B)
  - [Play the Past](https://www.playthepast.org/?p=6880)
  - [AC Museum wiki](https://animalcrossing.fandom.com/wiki/Museum)
  - [Medium therapeutic mechanics](https://lorgoncewas.medium.com/therapeutic-mechanics-of-animal-crossing-8b5f03276b3b)
  - [Sportskeeda cockroaches](https://sportskeeda.com/esports/how-get-rid-cockroaches-animal-crossing-new-horizons)
  - [Vocal](https://vocal.media/gamers/what-to-expect-when-you-haven-t-played-animal-crossing-in-a-while)
  - [Yahoo Tech](https://tech.yahoo.com/gaming/articles/animal-crossings-next-players-revisiting-144500826.html)
- **Pikmin Bloom:**
  - [Scopely interview](https://www.scopely.com/en/news/4gamer-pikmin-bloom-turns-five-inside-the-games-mission-to-make-everyday-walks-more-fun)
  - [Nintendo Life](https://www.nintendolife.com/features/first-look-pikmin-bloom-niantics-walktastic-follow-up-to-pokemon-go-soft-launches-today)
  - [Weverse](https://magazine.weverse.io/article/view/1334?lang=en)
  - [Wikipedia](https://en.wikipedia.org/wiki/Pikmin_Bloom)
  - [Dec 2026 forecast](https://pikminbloom.com/en/news/dec26-flowerforecast)
- **Kinder World:**
  - [App Store](https://apps.apple.com/us/app/kinder-world-wellbeing-plants/id1541796687)
  - [NZ reviews](https://apps.apple.com/nz/app/kinder-world-cozy-plant-game/id1541796687?see-all=reviews&platform=iphone)
  - [TrendWatching](https://www.trendwatching.com/innovation-of-the-day/houseplant-game-kinder-world-blends-play-with-science-backed-self-care)
- **Spiritfarer:**
  - [GameSpot](https://www.gamespot.com/reviews/spiritfarer-review-purrrgatory/1900-6417533/)
  - [GamesRadar](https://www.gamesradar.com/spiritfarer-takes-you-on-a-deeply-moving-journey-that-reminds-you-those-who-leave-us-are-never-really-gone/)
  - [Kalender paper](https://dergipark.org.tr/tr/download/article-file/5164736)
  - [Unlocking the Everdoor](https://www.researchgate.net/publication/379111771_Unlocking_the_Everdoor_analyzing_the_serious_game_Spiritfarer)
  - [Beverly wiki](https://spiritfarer.fandom.com/wiki/Beverly)
  - [Gamers Heroes](https://www.gamersheroes.com/game-guides/spiritfarer-food-giving-guide/)
- **Unpacking:**
  - [Wikipedia](https://en.wikipedia.org/wiki/Unpacking_(video_game))
  - [Disegno](https://disegnojournal.com/newsfeed/unpacking-cosy-video-games)
  - [Medium](https://medium.com/@glorc/unpacking-environmental-storytelling-524619ab82a7)
- **Duolingo:**
  - [datafield case study](https://datafield.dev/algorithmic-addiction/part-03/chapter-16/case-study-01.html)
  - [Yu-kai Chou](https://yukaichou.com/gamification-analysis/streak-design-gamification-motivation-burnout/)
  - [ALIVE](https://alivedesignlibrary.com/entries/streaks-as-a-dark-pattern.html)
  - [UX Mag](https://uxmag.medium.com/the-psychology-of-hot-streak-game-design-how-to-keep-players-coming-back-every-day-without-shame-3dde153f239c)
  - [Solve Marketing](https://solve-marketing.agency/blog/en/ads-cases/duolingo-en/)
  - [Salesflare](https://blog.salesflare.com/duolingo-iconic-product-e3df449017df)
  - [Yahoo/Mashable](https://nz.news.yahoo.com/why-does-duolingo-owl-scare-183652485.html)
  - [my-senpai](https://my-senpai.com/insights/why-people-quit-duolingo.html)
- **Headspace and Calm:**
  - [Trophy](https://trophy.so/blog/headspace-gamification-case-study-streaks-badges-and-retention)
  - [Mindful.org](https://www.mindful.org/what-does-headspace-want/)
  - [Relative Insight](http://relativeinsight.com/analyzing-mindfulness-app-reviews-calm-vs-headspace/)
  - [guul.games](https://guul.games/blog/gamification-in-mindfulness-apps-examples-and-results)
- **Research:**
  - [Ryan, Rigby & Przybylski 2006](https://www.researchgate.net/publication/225998888_The_Motivational_Pull_of_Video_Games_A_Self-Determination_Theory_Approach)
  - [PENS](https://selfdeterminationtheory.org/player-experience-of-needs-satisfaction-pens/)
  - [Przybylski et al. 2010](https://selfdeterminationtheory.org/wp-content/uploads/2014/04/2010_PrzybylskiRigbyRyan_ROGP.pdf)
  - [Deci, Koestner & Ryan 1999](https://home.ubalt.edu/tmitch/642/articles%20syllabus/Deci%20Koestner%20Ryan%20meta%20IM%20psy%20bull%2099.pdf)
  - [Lepper comment](https://pubmed.ncbi.nlm.nih.gov/10589298)
  - [Project Horseshoe cozy](https://projecthorseshoe.com/reports/featured/ph17r3.htm)
  - [Lost Garden](https://lostgarden.com/2018/01/24/cozy-games/)
  - [Kim & Werbach 2016](https://files01.core.ac.uk/download/219378674.pdf)
  - [MDPI health gamification ethics](https://www.mdpi.com/1660-4601/18/21/11052)
  - [ED tracking systematic review](https://pmc.ncbi.nlm.nih.gov/articles/PMC12547374/)
  - [Eikey BJPsych Open](https://www.cambridge.org/core/journals/bjpsych-open/article/effects-of-diet-and-fitness-apps-on-eating-disorder-behaviours-qualitative-study/2D1EE739D97AB3EFC6573835E4C527BD)
  - [PMC longitudinal WRSM](https://pmc.ncbi.nlm.nih.gov/articles/PMC11304648)
- **Regulation:**
  - [FTC Dark Patterns report](https://www.ftc.gov/reports/bringing-dark-patterns-light)
  - [FTC Epic](https://www.ftc.gov/business-guidance/blog/2022/12/245-million-ftc-settlement-alleges-fortnite-owner-epic-games-used-digital-dark-patterns-charge)
  - [E+H DSA/DFA](https://www.eh.at/en/when-user-experience-becomes-a-legal-risk-the-dsa-dark-patterns-addictive-design-and-the-digital-fairness-act/)
  - [Taylor Wessing DFA](https://www.taylorwessing.com/en/insights-and-events/insights/2026/10/eu-digital-fairness-act-dark-patterns-and-addictive-designs)
  - [TLT DFA](https://cdn.prod.website-files.com/6809d57c274cc79c237dcb69/6aba80460174513cba85b2f9_TLTD_00350_Digital%20Fairness%20Act%202026_v11.pdf)
  - [PGRI DFA loot boxes](https://www.publicgaming.com/news-categories-m/regulatory-issues/16714-eu-digital-fairness-act-targets-loot-boxes-and-gambling-influencer-ads)
  - [rwa-bible DFA currency](https://rwa-bible.com/en/news/eu-digital-fairness-act-game-virtual-currency-supercell-candy-crush-2026/)
  - [PC Gamer Apple 3.1.1](https://www.pcgamer.com/apple-now-requires-app-store-games-to-disclose-loot-box-odds/)
  - [tech-insider PEGI/Belgium](https://tech-insider.org/mystery-boxes/mystery-boxes-vs-loot-boxes/)
  - [SB 243 Assembly analysis](https://apcp.assembly.ca.gov/system/files/2025-07/sb-243-padilla-apcp-analysis.pdf)
  - [SB 243 Senate analysis](https://sjud.senate.ca.gov/system/files/2025-04/sb-243-padilla-sjud-analysis.pdf)
  - [LegiScan SB 243](https://legiscan.com/CA/text/SB243/id/3267669)
- **Tortoise biology:**
  - [Turtle Times](https://www.turtletimes.com/turtle-hibernation-brumation-guide/)
  - [Turtle Island](https://turtle-island.org/tortoise-hibernation/)
  - [reptilecoach](https://reptilecoach.com/tortoise-hibernation-complete-brumation-guide-for-beginners/)
  - [Hermann's ring study](https://www.researchgate.net/publication/233608881_An_assessment_of_the_reliability_of_growth_rings_counts_for_age_determination_in_the_Hermann's_Tortoise_Testudo_hermanni)
  - [Desert tortoise rings](https://www.researchgate.net/publication/253504126_Using_Growth_Ring_Counts_to_Age_Juvenile_Desert_Tortoises_Gopherus_agassizii_in_the_Wild)

**Caveats:**
- The DFA is a *proposal* (published 12 Nov 2026) and could change.
- SB 243's variable-reward clause is probably not in the chaptered law. Check against Bus. & Prof. Code §22601 et seq.
- The Frontiers 2025 mindfulness finding is cited through a secondary source.
- Finch's ratings come from review aggregators.

Files read: `C:\Users\jchri\Documents\slowglass\docs\PLAN.md` and `C:\Users\jchri\Documents\slowglass\docs\research\02-concept-slowglass.md`. Nothing was written to the repo.