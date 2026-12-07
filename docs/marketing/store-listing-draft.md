# Store listing draft: App Store and Google Play (v2, 2026-12-06)

Status: draft. Nothing here is submitted. Follows `docs/product/positioning-v2.md`. Character counts were checked with a script. Check the field limits in App Store Connect and Play Console before pasting, because consoles change.

Items in **[brackets]** need a fact the founder or counsel must confirm before publishing.

---

## 1. Rules this listing follows

| Rule | What it means for us | Source |
|---|---|---|
| **Apple 5.1.2(i)**: personal data shared with a third-party AI needs clear disclosure and explicit permission | The consent itself happens in the app (W4 onboarding). The listing also says plainly that replies are written by an AI service. Naming the provider in the listing is optional; we do it for honesty. | [Apple developer news](https://developer.apple.com/news/?id=ey6d8onl) |
| **Apple 2.3.7**: no other apps' names, no irrelevant terms in keywords or metadata | No competitor names anywhere. No "ChatGPT", "Replika" or drug brand names in keywords. | App Review Guidelines |
| **Google Play AI-generated content policy**: in-app reporting for AI content | We have "Report message" on every AI message. The listing mentions it. | [Play Developer Program Policy](https://support.google.com/googleplay/android-developer/answer/16933379?hl=en) |
| **Google Play health apps**: every app completes the health apps declaration. Health apps that are not regulated devices must say they are "not a medical device and does not diagnose, treat, cure, or prevent any medical condition" | The disclaimer goes in the long description, in the GLP-1 chapter section. Health declaration: declare the chapter's medication-tracking feature. | Same Play policy page |
| **Play metadata policy**: no ranking or performance claims ("best", "#1"), no emoji or all-caps in the title, no keyword stuffing | Our copy has none. | Play metadata policy |
| **California SB 243 and New York Art. 47 (companion chatbots)**: say clearly that it's an AI; SB 243 also asks for a notice that companion chatbots may not suit some minors | The first line of the description says Hollis is an AI. The minors notice is in the description. **[Counsel to confirm exact wording.]** | 09 §6; `docs/specs/privacy-and-consent.md` |
| **No health claims outside the GLP-1 chapter** (A12) | The core description makes no health or mental-health claims: no "therapy", "anxiety", "wellbeing support". The chapter section stays to logging and preparation. It says "talk to your prescriber" and makes no outcome claims. | `docs/product/positioning-v2.md` §6 |
| **Local-first claims must be exact** | We never say "your data never leaves your phone". Messages go through our relay to the AI provider to write replies. | 06 architecture (A1) |

## 2. Names and short fields

### App Store

| Field | Limit | Draft | Chars |
|---|---|---|---|
| App name | 30 | **Slowglass: Hollis the Tortoise** | 30 |
| Subtitle | 30 | **A slower kind of company** | 24 |
| Subtitle (alternative for a free Product Page Optimization test after launch) | 30 | An AI tortoise who remembers | 28 |
| Promotional text (editable without review) | 170 | Hollis is an old tortoise and an AI. He keeps a glasshouse, a notebook you can read, and opinions about moss. Tell him about your week, and what you've been watching. | 166 |
| Keywords | 100 | `ai,companion,chat,journal,diary,notebook,memory,calm,letters,books,tv,shows,music,reading,glp1,cozy` | 99 |

**Keyword notes:**
- Apple already indexes words in the name and subtitle, so "slowglass", "hollis", "tortoise", "slower", "kind" and "company" are left out.
- `glp1` helps people in that chapter find us. It may also draw health scrutiny in review. If the founder wants the core listing fully health-free, swap it for `friendly`.
- No competitor names (2.3.7).

### Google Play

| Field | Limit | Draft | Chars |
|---|---|---|---|
| App name | 30 | **Slowglass: Hollis the Tortoise** | 30 |
| Short description | 80 | Hollis is an AI tortoise who remembers your week and what you're watching. | 74 |

Play has no keyword field. The long description carries search, so it names the things people search for ("journal", "notebook", "books", "TV") in natural sentences.

## 3. Long description (both stores)

About 3,660 characters with both store-specific lines; each store gets one, so each stays under the 4,000 limit. Same text on both, apart from the store-specific lines marked below.

```text
Hollis is an AI. He's also an old tortoise who has kept a Victorian glasshouse for about 140 years, and he'd like to hear about your week.

A SLOWER KIND OF COMPANY
Write to Hollis the way you'd write a letter. Tell him about the meeting, the dinner, the thing your sister said. He answers in a few plain sentences, deadpan and kind. He doesn't rush you, guilt you or ask you to stay. When you say goodnight, he tucks in.

A NOTEBOOK YOU CAN READ
Hollis remembers what you tell him, and he shows his work. Everything he notes goes into a notebook you can open.
- See where each note came from.
- Correct it, pin it, or strike it out.
- Ask "Why that?" on any reply to see the notes he used.
- Export everything, or wipe it in one tap.

WHAT YOU'RE INTO
Tell him what you watched, read or listened to. He'll remember the book you were halfway through and ask how it ended. He has opinions of his own, mostly about moss documentaries, but he never makes fun of what you like.

THE SUNDAY LETTER
Once a week, a letter in his handwriting looks back on your week, honestly and kindly. At the end, you approve or remove what he wrote down.

THE GLASSHOUSE
Mist the ferns. Warm the lamp. Sit with him for a minute. Every week his shell grows a ring, whether you visited or not. Nothing wilts, nothing is owed, and there are no streaks. If you're away for a while, he sleeps in his straw box and wakes up glad to see you.

LIFE CHAPTERS (OPTIONAL)
Some stretches of life need more than company. Switch on a chapter when you want it and off when you don't. The first chapter is for people taking a GLP-1 medicine: a shot log with site rotation, a refill and prior-authorization watch, side-effect check-ins, and a Visit Brief that gathers your questions before an appointment. Hollis never gives dosing advice. Questions about your medicine are ones for your prescriber, and he'll help you write them down. The GLP-1 chapter is a logging and preparation tool. It is not a medical device and does not diagnose, treat, cure, or prevent any medical condition.

YOUR NOTEBOOK LIVES ON YOUR PHONE
- No account and no sign-up.
- Your notes and history are stored on your phone, encrypted.
- To write Hollis's replies, your messages are sent through our relay, which stores nothing, to [Anthropic], the AI service that writes his words. [Provider data-retention terms: confirm before publishing.] You'll be asked before anything is shared.
- No ads. No tracking pixels. We never sell your data.

WHAT HOLLIS WON'T DO
He isn't a person and won't pretend to be. He isn't romantic. He won't give medical advice. He isn't a therapist or a crisis service. If you're in danger or thinking about suicide, call or text 988 in the US, or call 911. Crisis help in the app is always free and works without a connection.

PRICE, UP FRONT
The price is on the first screen. Slowglass is free to download and keep, with a weekly message allowance, your full notebook, and all of the glasshouse. Membership is [$9.99 a month or $79.99 a year] for more conversation, the full Sunday Letter, and more. Your memory is never behind a paywall. Cancel in two taps.
[App Store only] Payment is charged to your Apple Account at confirmation. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the period. Manage or cancel in your Apple Account settings.
[Google Play only] Manage or cancel anytime in Google Play > Payments & subscriptions.

FOR ADULTS
Slowglass is for adults 18 and over. Companion chatbots may not be suitable for some minors. [Counsel to confirm wording.]

You can report any of Hollis's replies from inside the app.

Terms: [URL]  Privacy: [URL]
```

**Copy checks done:**
- No emoji. No exclamation marks.
- None of the never-use words in positioning-v2 §6 appear. "streak" appears only in "there are no streaks", which is the exception the lexicon allows for describing our policy. W6's copy lint may flag it; if so, reword to "nothing to keep up".
- "Membership" appears in the price section only. That's the house talking, not Hollis.

## 4. Category recommendation

**Recommendation: primary category Lifestyle on both stores. On the App Store, secondary category Entertainment.**

| Option | For | Against |
|---|---|---|
| **Lifestyle (recommended)** | Matches A12: Slowglass is "not a health app". Puts us beside journals and calm, well-made apps instead of shot trackers and calorie counters. Keeps the listing and its screenshots free of health signals, which also keeps us clear of the diet-app crowd. | Smaller charts than Health & Fitness for companion apps. A reviewer may still look hard at the GLP-1 chapter (see below). |
| Health & Fitness | Tolan and Replika both use it as their main App Store category, so it's where companion-app shoppers browse. | It signals "health app", which A12 rejects. It invites closer health-app review, which has already rejected AI health-chat apps even with disclaimers (09 §2). It puts us in the GLP-1-tracker crowd (568+ new apps this year). |
| Entertainment (as primary) | Fits the taste ritual. | Pulls a younger audience, which works against the 18+ positioning. |
| Social Networking | None really. | We have no social graph, so it would be misleading. |

**Can the core app avoid Health & Fitness? Probably yes, with one caveat.** The category is ours to choose. It does not exempt us from health review: App Review and Play judge features, not category labels. The GLP-1 chapter logs medication, so:
- **Apple:** answer the age-rating questionnaire honestly (medical or treatment information, infrequent). Fill in any medical-device regulatory status declaration Apple asks for: "not a medical device". In the review notes, explain that the chapter is optional, off by default, and wellness-only, with no dosing or drug-level features. **[Founder: check current App Store Connect fields at submission time.]** If App Review asks for Health & Fitness, accept it as primary rather than argue; the positioning survives.
- **Google Play:** complete the health apps declaration and declare medication tracking. The "not a medical device" line is in the description. Set the target audience to 18+ only.

**Age rating:** 18+ on the App Store. Play: complete the IARC questionnaire and set target audience to 18 and over.

## 5. Screenshot captions (for when real art exists)

Six frames. Captions in Newsreader, Hollis's voice where marked. Frames must show only real app screens and approved art: no mock-ups passed off as the product.

1. "A slower kind of company." Hollis on his bench, lamp lit. (Frame 1 includes the line "Hollis is an AI." in small type.)
2. "Write to him like a letter." The Pane, correspondence layout.
3. "See everything he remembers." The notebook, with a note's source label visible.
4. "Tell him what you're into." The taste log, a book and a show logged; Hollis's line: "I'll allow that the second season was better. I'm told this is controversial."
5. "A letter every Sunday." The Sunday Letter.
6. "Switch on a chapter when you need one." The chapter list with GLP-1 shown, off. No health data on screen.

None of the frames uses a scale, a body, food portions, numbers about weight, or drug brand names.

## 6. What the founder needs to do

- Confirm the AI provider name and its data-retention terms before the privacy line is published.
- Have counsel confirm the SB 243 / NY Art. 47 wording and the Apple auto-renew text.
- Decide on `glp1` in the keywords.
- Fill in the prices, the Terms URL and the Privacy URL.
- At submission: category Lifestyle (+ Entertainment on iOS), age 18+, health declaration on Play, review notes explaining the optional chapter.
