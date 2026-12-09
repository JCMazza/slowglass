# Google Play store listing (draft for the closed test and v1)

Status: draft. Nothing submitted. **[Brackets]** need a fact the founder or counsel must confirm. Character counts were checked with a script on 2026-12-09; recheck in Play Console, whose limits can change.

This is narrowed from PR #6's two-store draft (`docs/marketing/store-listing-draft.md` on `ws/o-p1-positioning`) to **what closed-test build #1 contains**. Play reviews the listing against the build, so the description must not promise features that aren't there yet. Lines marked **(later)** go in when their feature ships.

What build #1 contains (main plus the p7 branches): the Door with the price first, the age check, "Hollis is an AI", the thinking-service consent, naming Hollis, the six-question personality reading and its card, Meet Hollis, the price plate with the 7-day preview (no payment taken), the ask to send notes, letters in the Pane with the outbox, the crisis card, the Notebook (read), Sit with Hollis. **[Founder or orchestrator: confirm before filing, and strike anything that didn't merge.]**

---

## 1. App name (30 characters)

| Option | Chars | Notes |
|---|---|---|
| **Slowglass: Hollis the Tortoise** (recommended) | 30 | Brand plus the character people search and remember. Same as PR #6. |
| Slowglass: A Slower Company | 27 | The promise, but "company" alone is vague in search. |
| Hollis: Letters to a Tortoise | 29 | Character-first. Loses the brand if Hollis is ever renamed. |
| Slowglass | 9 | Clean, but says nothing to a stranger. |

The USPTO knockout search on "Slowglass" is still open (`docs/FOUNDER-CHECKLIST.md`). The Play title can be changed later; the package name (`app.config`) cannot.

## 2. Short description (80 characters)

| Option | Chars |
|---|---|
| **Write to Hollis, an old AI tortoise who keeps a notebook you can read.** (recommended) | 70 |
| Hollis is an AI tortoise who remembers your week, in a notebook you can see. | 76 |
| A slower kind of company. Hollis is an AI tortoise who writes back. | 67 |

All three say "AI" in the first line a stranger reads.

## 3. Full description (4,000 characters)

Build #1 version. About 2,350 characters, so the (later) sections fit when they ship.

```text
Hollis is an AI. He's also an old tortoise who has kept a Victorian glasshouse for about 140 years, and he'd like to hear about your day.

A SLOWER KIND OF COMPANY
Write to Hollis the way you'd write a letter. Tell him about the meeting, the bus, the thing your sister said. He answers in a few plain sentences, deadpan and kind. He doesn't rush you, guilt you or ask you to stay. When you say goodnight, he tucks in.

A NOTEBOOK YOU CAN READ
Hollis remembers what you tell him, and he shows his work. What he writes down goes into a notebook you can open, with where each note came from. He only keeps what you said. If he isn't sure, he says so.

HE GETS TO KNOW YOU FIRST
Six short questions about how your days go, and Hollis writes up what he noticed. Then you meet him.

SIT WITH HIM
Some evenings you don't want to talk. Sit with Hollis for a minute in the glasshouse. Nothing to log, nothing owed.

YOUR NOTEBOOK LIVES ON YOUR PHONE
- No account and no sign-up.
- Your letters and notebook are stored on your phone, encrypted.
- To write Hollis's replies, your letter and the notes he needs are sent through our relay, which keeps no content, to Anthropic, the AI service that writes his words. Anthropic may not train on them and deletes them within [30] days. You're asked before anything is sent.
- No ads. No tracking. We never sell your data.
- No signal? Your letter is kept and goes when you're back online.

WHAT HOLLIS WON'T DO
He isn't a person and won't pretend to be. He isn't romantic. He won't give medical advice, and he isn't a therapist or a crisis service. If you're in danger or thinking about suicide, call or text 988 in the US, or call 911. Crisis help in the app is always free and works without a connection.

PRICE, UP FRONT
The price is on the first screen, before any question. Slowglass is free to download, with a 7-day preview of Membership and no card needed. Membership is $9.99 a month or $79.99 a year. Your notebook and crisis help are never behind a paywall. Manage or cancel any time in Google Play > Payments & subscriptions.

FOR ADULTS
Slowglass is for adults 18 and over. Hollis is an AI, not a person. Companion chatbots may not be suitable for some minors.

Slowglass is not a medical device and does not diagnose, treat, cure, or prevent any condition.

Privacy: [privacy policy URL]
```

**(later) sections**, added when each ships, from PR #6's draft: THE SUNDAY LETTER; WHAT YOU'RE INTO (the taste ritual); THE GLASSHOUSE (Keeping, rings); LIFE CHAPTERS (OPTIONAL) with the GLP-1 chapter and its "not a medical device" line; and the Notebook editing line ("Correct it, pin it, or strike it out. Ask 'Why that?' on any reply."). Add "You can report any of Hollis's replies from inside the app." once reporting is in the build (Play's AI-generated content policy expects in-app reporting **[confirm it is in build #1; if not, it must land before production]**).

**Copy checks done:** no emoji, no exclamation marks, no ranking claims, no health claims, no diet or body words, no "free trial" (it is a "7-day preview"), no "streak", no competitor or drug names. "Membership" appears only in the price section, which is the house speaking, not Hollis.

## 4. Feature bullets

For the feature graphic, screenshot captions, the website and social bios. Plain register.

- Write to Hollis like a letter. He writes back, briefly.
- A notebook you can read, with where each note came from.
- No account. Your notebook lives on your phone, encrypted.
- The price is on the first screen. Nothing hidden.
- No streaks, no guilt, no nagging. Come back whenever.
- Hollis is an AI, and he says so.
- Crisis help is always free and works offline.

## 5. Category, tags, contact

- **Category: Lifestyle** (PR #6 §4: keeps us out of the health-tracker crowd; Play judges features, not the label).
- **Tags:** pick up to five Play offers that fit, e.g. "Journal", "Lifestyle", "Virtual companion" if offered. **[Founder: choose from the live list.]**
- **Contact email (required):** [support address]. **Website:** optional. **Privacy policy URL (required):** [URL], a public web page, not a PDF, not geofenced.

## 6. Data safety answers (draft)

Source: `privacy/inventory.yaml`, its generated `privacy/generated/store-answers.md`, and `docs/specs/privacy-and-consent.md` §10.3. Checked against the code on 2026-12-09:
- Sentry is in the app but consent-gated, off by default.
- `react-native-purchases` (RevenueCat) is a dependency, but nothing calls it yet, and build #1's price plate takes no payment.
- The relay keeps no content; it keeps a random install token for abuse limits (up to 35 days).
- Anthropic and Cloudflare act on our behalf under their terms, so per Play's service-provider exclusion they are "collected", not "shared". **[Counsel to confirm.]**

Data safety covers the whole app, not one track, so **file the build #1 answers now and update the form in the same release that adds billing or new data types.**

### Overview questions

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (TLS to the relay and from the relay to the AI service) |
| Which account creation methods does your app support? | **My app does not allow users to create an account** |
| Do you provide a way for users to request that their data is deleted? | **[Yes if "Erase everything" is in build #1, else No]**. On-device data is deleted by uninstalling or Erase; Anthropic's copies delete themselves within [30] days; relay counters within 35 days. |
| Independent security review | No |
| Ads | **No ads** (also answer "No" on the Ads declaration, and remove the `AD_ID` permission if any library adds it) |

### Data types (build #1)

| Play category / type | Collected | Shared | Processed ephemerally | Required or optional | Purposes | Why |
|---|---|---|---|---|---|---|
| Messages / Other in-app messages | Yes | No | No | Optional | App functionality | Letters to Hollis go via the relay to Anthropic to write replies, only after the thinking-service consent |
| App activity / Other user-generated content | Yes | No | No | Optional | App functionality | Notebook notes and the reading answers sent with a letter as context; web-search errands **[if in build #1]**; reports **[if in build #1]** |
| Device or other IDs | Yes | No | No | **Required** | App functionality; Fraud prevention, security, and compliance | The Expo update client id is sent by every install (`expo-updates`); the random install token at the first letter. **[Counsel Q13: Required vs Optional for the update id; Required is the safe answer.]** |
| App info and performance / Crash logs | Yes | No | No | Optional | Analytics | Only if the person turns on crash reports; no message text, no identifier. **[Drop if the opt-in switch isn't in build #1.]** |
| App info and performance / Diagnostics | Yes | No | No | Optional | Analytics | Same switch as crash logs |

### Not collected in build #1 (add when they ship)

| Type | When it becomes "collected" |
|---|---|
| Financial info / Purchase history | When billing ships (RevenueCat checks the purchase) |
| Health and fitness / Health info | When health notes or the GLP-1 chapter ship and their context is sent to the AI service |
| Photos and videos / Photos | When image sending ships |
| Audio files / Voice or sound recordings | When voice ships |
| Location, Personal info (name, email, phone), Contacts, Calendar, Files | Never planned. The app asks for none of them. |

Not declared because it never leaves the phone: the encrypted database (letters, notebook, consent ledger, settings, age result), notification scheduling, and an opt-in Android backup that is end-to-end encrypted with the screen lock (spec §10.3).

## 7. Content rating (IARC questionnaire) notes

Fill in the questionnaire honestly in Play Console > App content > Content ratings. Notes for the answers we expect:

- **Category:** the closest non-game category Play offers (an app, not a game). **[Founder: pick at filing; "Entertainment" or "All other app types" are the likely fits. Not "Social": there's no user-to-user contact.]**
- **Violence, sexuality, profanity, crude humour, drugs, alcohol, tobacco, gambling:** No. Hollis is never romantic or sexual and doesn't swear; the persona and guard enforce that.
- **Users interact or exchange content with other users:** No. The only conversation is with Hollis.
- **Shares the user's location with others:** No.
- **Digital purchases:** No for build #1 (no payment taken). **Yes** once billing ships: redo the questionnaire then.
- **Unrestricted internet access or a web browser:** No.
- **Generative AI or chatbot questions, if the questionnaire asks:** Yes, a generative AI character; outputs pass a safety guard; users can report replies. **[Confirm current wording at filing.]**
- **References to suicide or self-harm, if asked:** the app shows crisis resources (988, Crisis Text Line, 911) when risk is detected. It doesn't depict self-harm. Answer factually.
- **Separately, Target audience and content:** **18 and over only.** Not designed for children; no child-appealing store assets (no cartoon-for-kids framing in the icon or screenshots).
- **Health apps declaration (required of every app):** build #1 has no health features (no tracking, no medication, no treatment). **[Founder: read the live list. Don't tick a mental-health or stress-management feature; Sit with Hollis is a quiet minute, not a relaxation treatment.]** Declare medication tracking when the GLP-1 chapter ships.
- **App access (for reviewers):** "No login. All features are available without special access. The app asks for the person's age at start; any birth year 18 or more years ago passes." **[Confirm the age-gate behaviour in the build.]**
- **Government apps, financial features, news:** No.

## 8. Graphics and screenshot shot-list

Required: **icon** 512 × 512 PNG; **feature graphic** 1024 × 500; **2 to 8 phone screenshots** (9:16 portrait, at least 1080 × 1920 to be eligible for featuring).

How to shoot: the Android emulator (Pixel profile) on the **real build**, with a fictional tester persona typed in for the screenshot session. Never a real person's letters. Hollis's replies must be real replies from the build (or approved persona lines in fixture mode); never edit his words. Art only from approved assets (`gouache-pipeline` skill). Captions above the frame, in the design-system type, 2 to 7 words.

| # | Screen | Caption | Notes |
|---|---|---|---|
| 1 | Meet Hollis (wave pose) | **A slower kind of company.** | Small line under the caption: "Hollis is an AI." |
| 2 | The Pane: one short letter from the persona, Hollis's reply | **Write to him like a letter.** | Ordinary content, e.g. the bus was late, read a chapter at the stop. No health, food or body content. |
| 3 | Notebook with a note and its source label | **See everything he wrote down.** | The provenance label must be legible. |
| 4 | The reading card | **He gets to know you first.** | |
| 5 | Sit with Hollis | **Sit with him for a minute.** | |
| 6 | The Door, price first | **The price is on the first screen.** | Shows both plans equally, nothing preselected, as the app does. |
| 7 (optional) | A letter "in the post" while offline | **No signal? Your letter is kept.** | Use the catalogue copy exactly as the build shows it. |

**Feature graphic:** Hollis on his bench under the lamp, glasshouse panes behind, the wordmark and "A slower kind of company." Colourful, warm palette (the founder rejected the muted look). No text beyond those two lines; no device frames.

**Never in any frame:** scales, bodies, plates or portions, numbers about weight, drug names, streak counters, crisis screens used as decoration, fake reviews or star ratings.
