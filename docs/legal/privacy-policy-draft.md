# Slowglass Privacy Policy — DRAFT

> **DRAFT. NOT LEGAL ADVICE. REQUIRES REVIEW BY QUALIFIED US PRIVACY COUNSEL BEFORE PUBLICATION.**
> This is an engineering draft written on 2026-12-06 from `docs/specs/privacy-and-consent.md`. Text
> in `[brackets]` is a placeholder. Blocks marked `<!-- generated -->` are filled at build time from
> provider config and `privacy/inventory.yaml`, so this policy always names the companies that
> actually receive data. The in-app copy and the web copy must be identical for each version (CI
> checks this). Counsel should pay particular attention to the items listed in the "Notes for
> counsel" section at the end.

**Version:** 0.1.0-draft · **Effective:** [date] · **Last updated:** [date]
**Who we are:** [Slowglass LLC], [registered address], United States. Contact: [privacy@domain].

---

## The short version

- **Your Glasshouse lives on your phone.** Your shot log, check-ins, Hollis's notebook and your
  conversations are stored on your device, encrypted. We don't have a copy.
- **There are no accounts.** We never ask for your name, email or phone number to use Slowglass.
- **Hollis's thinking happens on a service you choose to allow.** If you say yes, the message
  you write, plus the notes Hollis needs to answer, is sent to {{primaryRecipient.legalName}} to
  write his reply. They may not train on it, and they delete it within
  {{primaryRecipient.retentionDays}} days (longer only if it's flagged for a safety review or the
  law requires it). If you say no, Slowglass still works: your logs, notebook and rituals stay on
  your phone, and Hollis writes to you from his notebook.
- **No ads, no trackers, no selling, ever.** We don't sell your data or share it for advertising.
- **You're in charge.** You can see who has received your data, change any choice, export
  everything, or erase everything, all from Settings → Privacy, without contacting us.
- **Hollis is an AI, not a person, and not a doctor or therapist.** If you are in danger, call or
  text 988 (US) or call 911. The crisis card in the app always works, even offline.

---

## 1. Who this policy covers

This policy covers the Slowglass app for iPhone and Android and our website [domain]. Slowglass is
for adults 18 and over in the United States. If you live in Washington, Nevada or Connecticut, or
anywhere else that protects health data, please also read our **Consumer Health Data Privacy
Policy** (Part 2 below, and at [domain]/health-data, linked from our homepage).

## 2. What stays on your phone

Almost everything. This includes:

| What | Examples | Where it's kept |
|---|---|---|
| Your medicine and rituals | medicine name, dose day, injection site, supplies, refill and prior-authorization dates | Encrypted database on your device |
| Check-ins | mood, appetite and "food noise", side-effects | Encrypted database on your device |
| Hollis's notebook (Field Notes) | things Hollis has learned about you and the people in your life, and where each note came from | Encrypted database on your device |
| Conversations | your messages and Hollis's replies (kept for 90 days, then summarised into his notebook; off-the-record chats are never saved) | Encrypted database on your device |
| Your choices | every consent you gave or withdrew, with the date and the version of the notice you saw | Encrypted database on your device |
| Your age check result | only "adult" or "not adult" and how it was checked; never your date of birth | On your device |

The database is encrypted with a key that is kept in your phone's secure storage (the iOS
Keychain or Android Keystore) and never leaves the device. We exclude it from iCloud and Google
device backups unless you turn on a backup yourself (see section 7).

Reminders ("A note from Hollis is on the doormat") are scheduled by your phone itself. We don't
use a push-notification server, and by default the reminder text on your lock screen contains no
health details.

## 3. What leaves your phone, who gets it, and why

<!-- generated: one row per DataRecipient in active provider config, plus inventory.yaml infrastructure rows -->

| Who | What they receive | Why | When | How long they keep it | Do they train on it? |
|---|---|---|---|---|---|
| **{{legalName}}** (e.g. Anthropic, PBC, maker of Claude), our AI service provider | Your message; the notes and recent conversation Hollis needs to reply; *only the health categories you chose to bring* (shot log, check-ins, health notes); Hollis's replies, so they can be checked for safety; Hollis's character sheet; a pseudonymous code that changes daily (it contains no name or contact details) | To write Hollis's replies, draft your Sunday Letter and notes, keep his notebook tidy, and check messages and replies for safety | Only if you chose "Let Hollis think with {{shortName}}" | Up to {{retentionDays}} days; up to {{flaggedRetentionDays}} days if flagged by their safety systems; longer if the law requires | **No.** They are contractually barred from it. |
| **Cloudflare, Inc.**, which runs our relay | The same request, passing through on its way to the AI provider; your IP address as part of any internet connection | To deliver your message securely and stop abuse | Each time Hollis thinks in the cloud, and when you send a report or a crisis count | Our relay **stores no message content**. It keeps only abuse-prevention counters tied to a random install code, deleted {{relay.installRetentionDays}} days after last use. Cloudflare's own network logs: [counsel/verify]. | No |
| **Expo (650 Industries, Inc.)**, which delivers app updates | A random update code for this install and your app version; your IP address | To deliver small app updates, including safety content such as crisis resources | When the app checks for updates, after you've seen the "Hollis is an AI" screen | Per their policy [counsel/verify] | No |
| **Us ([Slowglass LLC])** | (a) Messages you choose to report; (b) a daily count of how often the crisis card appeared, with no words and no ID, by US state | (a) To fix safety problems; (b) because California and Washington law asks us to report how often we refer people to crisis services | (a) Only when you tap Send on a report; (b) once a day | (a) 90 days; (b) aggregated counts, kept for 3 years | No |
| **Apple or Google** | Your purchase, through their store | To process your subscription | When you subscribe | Per their policies | — |
| **RevenueCat, Inc.**, our subscription service provider | A random household code (not your name or email) and your store receipt | To unlock Member features on your devices | When the app checks your subscription | Until you erase the app's data, or per their policy | No |
| **[Sentry / Functional Software, Inc.]**, crash reporting | Crash reports and performance data, with no message content, no health data, and no install or household code | To fix bugs | **Only if you turn on "Help improve Slowglass"** (off by default) | [30 days] | No |

<!-- /generated -->

**If we change AI provider.** Slowglass is built so we can change the AI service that powers
Hollis. If a new company would receive your data, or an existing one changes how long it keeps it
or where, we'll show you who and ask again *before* anything is sent to them. Until you say yes,
Hollis keeps working with the services you already allowed, or writes from his notebook. We never
switch you to a new company without asking, even when a service is busy or down.
<!-- generated: shown only when a self-hosted model is enabled -->
**Our own model.** If Hollis is running on a model we host ourselves, your message passes through
our servers only to be answered. We don't log or keep it.
<!-- /generated -->

**Web lookups.** If you ask Hollis to look something up for you (an errand), we'll ask first. Your
search words are sent to {{legalName}}'s search service to find the answer.

**Images.** If you send Hollis a photo, we'll ask first. We strip location and camera data from it
on your phone before sending.

**What we never do.** We don't sell your data. We don't share it for advertising. We don't use
tracking SDKs, ad networks or data brokers. We don't use your health data for marketing. We don't
let our providers train on your conversations.

## 4. Health information

Much of what you keep in Slowglass is health information: your GLP-1 medicine, doses, side-effects,
appetite, mood, and what Hollis infers from them. We ask for your permission separately before the
app keeps any of it ("Keep health notes"). We ask again, separately, before any of it is sent to an
AI provider, and you choose each category. You can say no to either and still use the app. Full
details are in our **Consumer Health Data Privacy Policy** (Part 2).

## 5. About Hollis (AI disclosures)

- Hollis is an AI, a computer program, not a person. We remind you of this when you start talking
  and at least every three hours during a conversation.
- He is not a doctor, nurse, pharmacist or therapist. He never gives dosing advice. Slowglass is
  not a medical device and does not diagnose, treat, cure or prevent any condition.
- Companion chatbots may not be suitable for some minors. Slowglass is for adults only.
- **Memory you can see.** Everything Hollis remembers is in his notebook. You can read, change,
  strike or "forget" any note. Forgotten notes are permanently erased and won't be learned again.
- **Off the record.** When it's on, Hollis won't remember the conversation, and it isn't saved on
  your phone. Your messages are still sent to {{legalName}} so he can reply, and are deleted there
  within {{retentionDays}} days.
- **Crisis protocol.** If you mention wanting to hurt yourself, Hollis stops and shows crisis
  resources (988, the Crisis Text Line, 911). That works without internet and is never behind a
  paywall. Our full protocol is published at [domain]/crisis-protocol.

## 6. Your choices and rights

You can do all of this yourself in **Settings → Privacy**, with no account and without contacting
us:

- **Change or withdraw any permission:** health notes on this phone; Hollis thinking in the cloud
  (per provider); each health category; photos; crash reports; detailed notification text; device
  backup. Withdrawing takes effect from the next message. It doesn't delete what's already on your
  phone; you can do that separately.
- **See who has seen your data:** a list of every company that received data from your app, what
  kinds, and on which days.
- **Export:** a complete copy of your data as a file (JSON, readable by other software), or a
  printable notebook. The plain export isn't encrypted, so keep it safe. Choose a Keepsake if you
  want it encrypted.
- **Erase everything:** permanently deletes your Glasshouse from this phone, destroys its
  encryption key so the copy on this phone can't be recovered, cancels reminders, deletes the
  backup key on this phone, and asks our relay and RevenueCat to delete what they hold about your
  install.
- **Report a message:** long-press any Hollis message. You'll see exactly what will be sent before
  you send it. You get a receipt code, and you can withdraw the report later.

**What erasing can't reach.** Keepsake files you saved elsewhere can still be opened with your
Spare Key: delete them or destroy the card (or use "Retire my Spare Key" first). Your phone's own
cloud backup may hold an encrypted copy until its next backup; the app refuses to restore anything
older than your erase. Copies held by the AI provider delete themselves within their retention
period (section 3), and we can't speed that up. Purchase records are kept by Apple or Google.
Cancelling your subscription is done in your store account; we link you there.

**Requests to us.** <!-- generated: conditional on whether a self-hosted model is enabled -->Because
we don't hold your conversations or health data, most requests are answered by the app itself. For anything we do hold (reports, identified by your receipt code), or
any question, email [privacy@domain]. We'll respond within 45 days. If we need more time, we'll
tell you why, and the extension won't exceed another 45 days. Requests are free (at least twice a
year). You never need to create an account. If we decline a request, you can appeal by replying
"Appeal" to our answer, and we'll respond within [45/60] days. If you live in Washington and are
unhappy with the result, you may contact the Washington State Attorney General at
[atg.wa.gov/file-complaint]. We will not treat you differently for exercising any right.

**State rights.** Residents of California, Washington, Nevada, Connecticut, Virginia, Colorado,
Texas, Oregon and other states may have rights to know, access, correct, delete, port, and opt out
of sale, sharing, targeted advertising and profiling. We do none of the opt-out activities, and
the in-app tools above provide the rest. Authorised agents may contact us at [privacy@domain].
[Counsel: confirm state list and any state-specific wording.]

## 7. Backups and moving phones

Backups are **off** until you turn them on.

- **Keepsake file (iPhone and Android):** an encrypted copy of your Glasshouse that you save
  wherever you choose (Files, AirDrop, a USB drive, or a cloud drive you pick). It can only be
  opened with your Spare Key, a recovery code we show you once. We never see the Spare Key or the
  Keepsake.
- **Android device backup (optional):** if you turn it on, your phone's Google backup includes an
  encrypted copy of your Glasshouse, only on phones where Google's backup is end-to-end encrypted
  with your screen lock.
- **iPhone:** to follow Apple's rules on health data, Slowglass doesn't write your health data to
  iCloud itself. A random backup key and your household code may be stored in your iCloud Keychain
  (end-to-end encrypted by Apple) so that moving to a new iPhone is easy. These contain no health
  data.

If you lose your phone with no backup and no Spare Key, we cannot recover your data, because we
never had it. Your subscription can still be restored through your app store.

## 8. How long things are kept

| Data | Kept for |
|---|---|
| Everything on your phone | Until you erase it, delete a part of it, or uninstall the app (conversation text: 90 days) |
| AI provider copies | Up to {{retentionDays}} days; up to {{flaggedRetentionDays}} days if flagged for safety; longer if legally required |
| Our relay's abuse-prevention counters | {{relay.installRetentionDays}} (35) days after the install's last use |
| Reports you send | 90 days, then deleted. Only if you tick "Let Slowglass keep a de-identified copy" is a rewritten copy, with nothing identifying, kept as a safety test case. |
| Crisis-card counts | Daily counts by state, kept 3 years for legal reporting |
| Crash reports (if you opted in) | [30 days] at [Sentry] |

## 9. Security

- Your data is encrypted on your phone (SQLCipher, AES-256) with a key in the iOS Keychain or
  Android Keystore, and encrypted in transit (TLS).
- Our relay verifies that requests come from a genuine copy of Slowglass (Apple App Attest or
  Google Play Integrity), to protect against abuse. It doesn't store what you write.
- Our team's access to the little we hold (reports and counts) is limited to the people who need it.
- If a breach affects you, we'll notify you and the authorities as the law requires (for example,
  the FTC Health Breach Notification Rule and state breach laws).

No system is perfectly secure. Keeping most of your data on your device, rather than on our
servers, is the main way we reduce the risk.

## 10. Children

Slowglass is only for adults 18 and over. We use the age signal from your phone's operating
system or app store where it's available (Apple's Declared Age Range, Google Play Age Signals), or
ask for your birth year and month, which we don't store. If we learn that someone under 18 is using
Slowglass, cloud features stop. Anything already on the phone stays under the user's control to
export or erase. We do not knowingly collect personal information from children under 13. Our
age-assurance approach is described at [domain]/age.

## 11. No selling, no ads, and what happens if we close

We have never sold personal data and never will. If [Slowglass LLC] is sold, merges, or closes,
the small amount of data we hold on our servers (reports and counts) will be **deleted, not
transferred**. Your Glasshouse is on your phone and stays yours. We'll give you notice in the app
and time to export.

## 12. Improving Hollis

We don't train AI models on your conversations, and our AI providers are contractually barred from
doing so. We improve Hollis with test conversations we write ourselves, and with problems you
report and allow us to keep (an unticked option on the report sheet). Those are rewritten to remove
anything identifying before they're used as test cases.

## 13. Where your data is processed

Slowglass is offered in the United States. AI processing and our relay run in the United States
and on Cloudflare's global network. [Counsel: confirm provider locations; add an international
section, legal bases, and the EU representative before any non-US launch.]

## 14. Changes to this policy

We'll show changes in the app (on the Almanac Shelf) and on our website, with a dated changelog.
If a change adds a new kind of data, a new purpose, or a new company receiving your data, we'll ask
for your permission before it applies to you. Until then, nothing changes for you.

## 15. Contact

[Slowglass LLC], [address]. Email: [privacy@domain]. We read every message, and we answer safety
reports within [7 days], or the same day for anything about self-harm.

---

# Part 2 — Consumer Health Data Privacy Policy (Washington, Nevada, Connecticut and similar laws)

> DRAFT, for counsel review. Publish as a separate page at [domain]/health-data, linked
> prominently from the website homepage (RCW 19.373.020), and show it in the app.

**Effective:** [date]

**What counts as consumer health data here.** Information that identifies your past, present or
future physical or mental health, including inferences. In Slowglass that means:

| Category | Examples |
|---|---|
| Medicine use | That you use a GLP-1 or GIP/GLP-1 medicine, its name, dose day, injection site, supply and prior-authorization dates |
| Symptoms and body | Side-effects, appetite, "food noise", anything about your body you choose to log or mention |
| Mental and emotional state | Mood check-ins; things you tell Hollis about how you feel |
| Inferences | Patterns Hollis notices (for example, "rough days tend to be day 2 after your shot"); safety flags, such as when the crisis card was shown |
| Health-related conversation | Anything health-related you write to Hollis, and his notes about it |

**Sources.** You (what you log or write), and inferences made by the app or the AI provider from
what you log or write. We don't collect health data from other sources. If we ever add Apple Health
or Health Connect, we'll ask first.

**How we use it.** Only to provide the features you ask for: your shot log, rituals and reminders,
the Week Dial patterns, Hollis remembering how you are and replying to you, your Sunday Letter, and
safety features. Never for advertising, marketing or selling.

**Where it is processed.**
- On your phone, after you agree to "Keep health notes".
- At our AI service provider ({{legalName}}), only the categories you chose to bring, and only if you
  agreed to "Let Hollis think with {{shortName}}". Retention is up to {{retentionDays}} days
  (longer only if flagged for safety or required by law). No training.

**Categories shared, and with whom.** We **do not share** consumer health data with third parties
or affiliates, and we do not sell it. We disclose it only to processors that act on our
instructions under contract:
<!-- generated: processors receiving CHD -->
- {{legalName}}, AI processing.
- Cloudflare, Inc., which carries the request through our relay without storing it.
<!-- /generated -->

Crisis-card counts are de-identified: daily totals by state with no words and no identifiers. We
publicly commit not to try to re-identify them, and we require the same of anyone who receives
them.

**Your consent.** We ask separately, before collecting or sending health data, and never inside
our Terms. You can withdraw at any time in Settings → Privacy; it applies from your next message.

**Your rights.** You may confirm whether we collect your health data and access it (including a
list of every third party and processor that received it, with contact information), delete it,
and withdraw consent. Use Settings → Privacy (Export, "Who has seen my data", Erase everything), or
email [privacy@domain]. No account is needed. We respond within 45 days, extendable once by 45 days
with notice. If we deny a request, you can appeal by replying to our decision. Washington residents
may contact the Attorney General if an appeal is denied. Processors are notified of deletion
requests; AI provider copies delete themselves within their retention period.

**Contact.** [Slowglass LLC], [address], [privacy@domain].

---

## Notes for counsel (remove before publishing)

1. Confirm that "local-first" processing on the user's own device, by our code, is described
   correctly as collection under MHMDA ("infer, derive, or otherwise process").
2. Confirm that the Anthropic DPA (via the Commercial Terms) and the Cloudflare DPA (free plan)
   make both processors under MHMDA §.060, and that Cloudflare transit isn't a "share".
3. Confirm the legal basis for sending the content-free crisis count when cloud AI is declined
   (CA SB 243 §22603; WA HB 2225).
4. CA CMIA §56.06 "deemed provider" exposure for a medicine log.
5. Appeal timelines and the state-rights list (CO, CT, VA, TX, OR, NV and others).
6. Whether a local-only consent ledger is enough to demonstrate consent.
7. Apple "Linked" vs "Not linked" for health and user content (spec §10.1).
8. Breach-notification wording under the FTC HBNR, given that data is encrypted on the device.
9. Whether to include an arbitration clause in the separate Terms (not in this policy).
10. Retention wording: Anthropic's API docs say conversation content "is not retained by default"
    (except Covered Models), while its Privacy Center says inputs and outputs are deleted "within
    30 days". This draft uses "up to 30 days", the conservative reading. Both were read
    2026-12-06:
    https://platform.claude.com/docs/en/build-with-claude/api-and-data-retention and
    https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
11. The anonymous one-shot proof for reports and crisis counts, and labelling the SB 243 figure
    "device-reported".
12. Whether Expo's update client id needs its own consent or is covered by disclosure on S2.
13. Wording of the Erase limits (Spare Key, OS backup) against FTC §5 and MHMDA deletion duties.
