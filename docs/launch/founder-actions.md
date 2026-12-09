# Founder actions: Google Play closed test to production

Only the founder can do these: they need your identity, your money, your Google account or your say-so. Times are hands-on time, with waiting in brackets. Nothing here has been started for you.

## Today (no build needed)

| # | Action | Time | Notes |
|---|---|---|---|
| 1 | **Decide: personal or organization developer account** | 10 min | Organization accounts skip the 12-testers-for-14-days rule, but need a legal entity and a free D-U-N-S number (often 1 to 4 weeks). Personal is faster to open; the 14-day test then sets the pace. For money soon, **personal now** is usually quicker unless you already have an LLC with a D-U-N-S. |
| 2 | **Create the Google Group** for testers and the steps page (`closed-test-recruiting.md` §2a) | 20 min | Free. People can join before any build exists. |
| 3 | **Send the first invites** by hand (messages 1a to 1c) | 30 min | Aim for 20 to 25 people. Personal asks convert best. |
| 4 | **Set up TikTok and Instagram** for the week of posts (`launch-content.md` §4) | 3–4 h | Free. Only you post. |

## Play Console setup (costs $25, once)

| # | Action | Time | Notes |
|---|---|---|---|
| 5 | **Create the Play developer account** at play.google.com/console and pay the **$25** registration fee | 30 min | Your "we're ready" spend. Use a Google account you'll keep for years. |
| 6 | **Verify your identity** (government ID; for an organization, the D-U-N-S and organization details) and your contact email and phone | 20 min (1–3 days, sometimes longer) | Personal accounts also have to prove access to a real Android phone through the Play Console mobile app. Have an Android phone signed in. |
| 7 | **Publish a privacy policy page** at a public URL (free: GitHub Pages or Google Sites) | 1 h | From `docs/legal/privacy-policy-draft.md`, placeholders filled. Counsel review is still listed in `docs/FOUNDER-CHECKLIST.md`; decide whether the closed test goes out on the draft. |
| 8 | **Create the app** in Play Console: name, default language, App, Free (with in-app purchases later) | 15 min | The listing text is in `store-listing-play.md`. A free app can't become paid later; subscriptions are fine. |
| 9 | **Fill in App content**: privacy policy, ads (none), app access, content rating (IARC), target audience (18+), Data safety, health apps declaration, news/government/financial (no) | 1.5–2 h | Answers drafted in `store-listing-play.md` §6 and §7. Confirm the bracketed items first. |
| 10 | **Fill in the main store listing**: short and full description, icon 512 × 512, feature graphic 1024 × 500, 2 to 8 screenshots, contact email | 1 h | Graphics come from the shot-list in §8 of the listing draft. |
| 11 | **Create the closed-testing track**, add the Google Group's email as testers, choose countries, add a feedback email | 20 min | Countries: at least the US (launch market) plus where your testers live. |

## The build (needs your "ready")

| # | Action | Time | Notes |
|---|---|---|---|
| 12 | **Decide how Hollis thinks during the test** | 15 min | Testers' phones can't reach a local Ollama model. Real replies mean real LLM calls through the relay: roughly $0.25 to $2 per active user a month on a small model (`docs/FOUNDER-CHECKLIST.md`; detail in `docs/research/pricing/costs.md`), so about **$5 to $50** for 20 to 25 testers over two weeks. Set a hard spend limit in the provider's console. Without it, Hollis can only answer from fixtures, which testers will notice. |
| 13 | **Set the secrets and deploy the relay**: `wrangler secret put` for the provider key, then deploy to Cloudflare (free plan) | 30 min | Agents never handle keys. The free plan stops for the day at its daily limit (00:00 UTC reset); fine for 25 testers, see the checklist for launch. |
| 14 | **Make the first store build**: `eas build -p android --profile production` (an AAB) | 15 min (EAS free queue: up to an hour or more) | Free tier. Agents don't create store builds without your go. |
| 15 | **Upload the AAB** to the closed-testing track (Console upload, or `eas submit` once a service-account key is added) and accept **Play App Signing** | 30 min | First release on the track. |
| 16 | **Send the release for review** | 5 min (a few hours to a few days) | When approved, copy the opt-in link from the Testers tab. |
| 17 | **Email the group** that the test is open (message 1e) | 10 min | The 14-day clock starts once 12 or more are opted in. Check the opted-in count daily. |

## Days 1–14 of the test

| # | Action | Time | Notes |
|---|---|---|---|
| 18 | Read feedback and reports; ship fixes as new builds to the same track | 20 min a day | Each change is a line in your private notes for the production application. |
| 19 | Send the day-7 and day-15 notes (1f) | 10 min each | |

## After 14 days

| # | Action | Time | Notes |
|---|---|---|---|
| 20 | **Apply for production access** in Play Console (Dashboard) and answer the questions about the test | 30–45 min (review usually 7 days or less) | Use the notes in `closed-test-recruiting.md` §5. |
| 21 | **Set up the payments profile** (merchant account, tax and bank details) and create the subscription products ($9.99 a month, $79.99 a year) | 1 h (verification can take days) | Needed before anyone can pay. Do it during the 14 days so it isn't the last blocker. Update the Data safety form and IARC answers in the same release that adds billing. |
| 22 | **Roll out to production** (start with a staged rollout) | 30 min (normal review on top) | The first money arrives after the 7-day preview of the first members. |

## Rough calendar (personal account)

| When | What |
|---|---|
| Day 0 | Group, invites, social accounts; Play account paid and verification started |
| Days 1–4 | Verification clears; listing, App content and privacy page done; first AAB built and uploaded |
| Days 4–6 | Closed-test review; the track opens; testers opt in |
| Days 6–20 | The 14-day run (12+ opted in every day) |
| Days 20–27 | Production access review |
| About day 28 | Production release review, then live |

Total spend in this list: **$25** to Google, plus **about $5 to $50** of LLM usage if you choose real replies for the test. Everything else is free.
