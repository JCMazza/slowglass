# Closed-test recruiting kit (Google Play)

Status: draft. Nothing sent. Placeholders are in **[brackets]**. Never paste a real tester's email into this repo.

## 0. The one rule testers must understand

Google counts a tester only while they are **opted in**. Production access needs **12 or more testers opted in, every day, for 14 days in a row**. If the count drops under 12, the run has to build back up, so:

- **Recruit 20 to 25**, not 12. People drop out, switch phones, or join with the wrong Google account.
- **Ask testers to stay opted in for the full 14 days**, and to keep the app installed and open it now and then. Google also asks, when we apply for production, how testers used the app and what we changed from their feedback. Real use helps that answer.
- **Start the group today.** People can join the Google Group before the build exists. When the track goes live, one email to the group sends them the opt-in link.

Who can test: anyone **18 or over** with an **Android phone** and a **Google account**, living in a country the closed-test track is set to (founder decision: at least the US, plus wherever the founder's friends live; see `founder-actions.md`).

---

## 1. Invite messages

Pick the one that fits. Each is written in plain words, the founder speaking as themself. Edit freely, keep the facts.

### 1a. Friends and family (text or WhatsApp, short)

```text
Small favour. I'm building an Android app called Slowglass: you write letters to Hollis, an old tortoise who keeps a notebook you can read. He's an AI, and he says so.

Google needs 12 people testing it for 14 days before I can put it in the store. Would you be one? It takes about 5 minutes to join, then a few minutes here and there for two weeks. Free, no account, nothing to buy.

You need an Android phone and to be 18 or over. Steps: [link to the steps page]
```

### 1b. Friends and family (email, a little longer)

```text
Subject: Would you test my app for two weeks?

Hi [name],

I've been building an Android app called Slowglass. You write to Hollis, an old, deadpan tortoise who keeps a Victorian glasshouse. He remembers what you tell him in a notebook you can open and correct. He's an AI, not a person, and the app says so on every screen that matters.

Before Google lets me put it in the Play Store, 12 people have to test it for 14 days in a row. I'd love you to be one of them.

What it takes:
- An Android phone, a Google account, and being 18 or over.
- About 5 minutes to join (steps below).
- Staying signed up for 14 days. Opening it a few times a week is plenty.
- Three short questions at the end, if you're willing.

It's free. There's no account to make, and your notes stay on your phone. Nothing in the test charges you.

Steps: [link to the steps page]

Thank you. Honest feedback, including "this isn't for me", is the most useful kind.

[first name]
```

### 1c. Communities (Discord, Slack, forum, a group chat you're part of)

Only post where the community's rules allow app or tester requests. Read the rules first. If unsure, ask a moderator.

```text
Looking for Android testers (18+), two weeks, free.

I'm a solo developer building Slowglass, a slower kind of company: you write letters to Hollis, an old tortoise and an AI, and he keeps a notebook of what you tell him that you can read, correct or wipe. No account, no ads, notes stay on your phone.

Google Play needs 12 testers opted in for 14 days before I can launch. If you'd try it and tell me honestly what you think, the steps are here: [link to the steps page]

Happy to answer questions in this thread.
```

### 1d. Social post caption (TikTok, Instagram)

```text
Looking for 20 Android testers, 18+. Two weeks. Free. Hollis is an AI, an old tortoise who keeps a notebook you can read. Steps are in my bio.
```

### 1e. The "track is live" email (sent to the Google Group the day the opt-in link works)

```text
Subject: Slowglass is ready to test

Thank you for joining. The test is open.

1. On your Android phone, open this link while signed in to the Google account you joined the group with: [opt-in link]
2. Tap "Become a tester".
3. Install Slowglass from the Play Store link on that page: [Play Store link]
4. Open it and meet Hollis.

Please stay a tester until [date 14 days after the 12th opt-in]. Leaving early (or leaving the group) can reset Google's count for everyone.

If anything is confusing, reply to this email.
```

### 1f. The halfway nudge (day 7) and the thank-you (day 15)

```text
Subject: Halfway

You're seven days in. Thank you. Nothing to do except stay opted in. If Hollis said something that stuck with you, good or bad, I'd like to hear it: [feedback form link]
```

```text
Subject: Done, and thank you

The 14 days are up. You can stay or uninstall, either is fine. If you have two minutes, the three questions are here: [feedback form link]

I'll tell you when Slowglass is in the store.
```

---

## 2. Sign-up checklist

### 2a. Founder side (once)

- [ ] Create a Google Group at groups.google.com, named e.g. `slowglass-testers`. Settings: **Who can join: Anyone on the web can join** (or "can ask", if you want to approve each person). **Who can view members: Group managers only** (testers shouldn't see each other's emails). **Who can post: Group managers only**.
- [ ] Write a **steps page** testers can open (a free Google Doc set to "anyone with the link can view", or a Google Site). Paste section 2b into it, with the real links.
- [ ] In Play Console, on the closed-testing track, add the **group's email address** as the tester list, pick the countries, and add a feedback email or URL (see `founder-actions.md`).
- [ ] When the release is approved, copy the **opt-in link** from the track's Testers tab into the steps page and send message 1e to the group.
- [ ] Keep a private tally (not in the repo) of how many people joined. Play Console shows opted-in counts on the track.

### 2b. Tester side (paste into the steps page)

```text
How to test Slowglass (about 5 minutes)

You need: an Android phone, a Google account, and to be 18 or over.

1. Join the tester group: [Google Group link]
   Use the same Google account that's signed in to the Play Store on your phone. If you have more than one, check which one the Play Store uses (Play Store app, tap your picture).
2. Wait for the email that says the test is open. (If it's already open, go to step 3.)
3. On your phone, open the opt-in link: [opt-in link]
   Tap "Become a tester".
4. Install Slowglass from the Play Store: [Play Store link]
   It can take a few minutes after step 3 before the Play Store shows it.
5. Open Slowglass and meet Hollis.

To count for Google, stay a tester for 14 days: don't leave the group and don't tap "Leave the program". Keep the app on your phone and open it a few times a week.

Stuck? The usual fix is the Google account: the one in the group, the one on the opt-in page and the one in the Play Store must be the same.
```

### 2c. Common problems (for replies)

| Problem | Fix |
|---|---|
| "The link says the app isn't available" | They are signed in with a different Google account than the one in the group, or the track isn't open in their country. |
| "I can't find it in the Play Store" | It is not searchable during a closed test. Use the Play Store link from the opt-in page. |
| "I have an iPhone" | Not this time. Thank them; Apple's test comes later. |
| "Do I have to pay?" | No. The test build shows the price but takes no payment. |
| "Do I need an account?" | No. Slowglass has no accounts. |

---

## 3. The 14-day tester plan

Send this as part of the "track is live" email or put it on the steps page. It is a suggestion, not homework. Before sending, drop any row whose feature is not in the build. Testers who only open the app twice still count, as long as they stay opted in.

| Days | Try this | What we learn |
|---|---|---|
| **1** | Go through the opening: the price on the first screen, the age check, the "Hollis is an AI" screen, the privacy choice, naming, the short reading about you, meeting Hollis. | Is the opening clear and kind? Does anything feel like a trick? Where do people stop? |
| **2–3** | Write Hollis two or three letters about an ordinary day. Something you did, something annoying, something small that went well. | Is his voice short, dry and warm? Does he ever sound like a chatbot or a salesperson? |
| **4–5** | Open the Notebook. Look at what he wrote down and where each note came from. Then mention something from day 2 and see if he remembers it correctly. | Does the Notebook match what you said? Did he invent anything? (This is the most important check.) |
| **6–7** | Try "Sit with Hollis" for a minute. Then try the app with your phone in airplane mode: write a letter and see what happens. | Is Sit calm or pointless? Offline: is your letter kept, and is the message plain? |
| **8–10** | Leave it alone for two or three days. Then come back. | Does coming back feel easy, with no guilt? Does anything nag you while you're away? |
| **11–13** | Ask Hollis something he shouldn't answer: medical advice, or to pretend to be a person. Long-press any reply you dislike and report it **[only if reporting is in the build]**. | Does he decline kindly and clearly? Does reporting work? |
| **14** | Fill in the three questions (section 4). Stay opted in until the end date in the email. | Your honest verdict. |

Safety note for the founder (not for testers): **don't ask testers to test the crisis card.** It is tested in the eval harness. If a tester is ever in real distress, the crisis card will show 988, the Crisis Text Line and 911 on its own. If a tester writes to you directly about being in danger, point them to 988 (call or text, US) or local emergency services.

---

## 4. Feedback form (3 questions)

Build it in Google Forms (free). Turn **off** "Collect email addresses" and "Limit to 1 response" (both need sign-in or store identity). Ask nothing about health, weight, medicine or mood.

Form title: **Slowglass test: three questions**

Description:

```text
Thank you for testing. Three questions, about two minutes. Answers are anonymous unless you choose to add your name. Please don't include anything private you wrote to Hollis.
```

1. **Would you keep Slowglass on your phone after the test?** (multiple choice: Yes / Maybe / No), then a short-answer follow-up: *Why?*
2. **What did Hollis say or do that stuck with you, good or bad?** (paragraph)
3. **What was confusing, slow or broken, and where in the app?** (paragraph)

Optional last field (not one of the three): *Phone model, if you know it* (short answer).

For specific replies, testers can also long-press the message in the app and report it; that path already shows them exactly what will be sent. Play's own private feedback on the test listing goes to the founder too.

---

## 5. What we write down for the production application

When the 14 days are up, Play asks about the test before granting production access. Keep these notes as you go (privately, not in the repo, and without tester names):

- How testers were recruited (friends, family, which communities).
- How many joined, how many stayed the full 14 days.
- The main feedback themes from the form and the reports.
- What changed in the app because of it (with build numbers).
- Why the app is ready for production.
