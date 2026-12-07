---
id: SPEC-014            # backlog SPEC-014 (consent, recipients, disclosure) absorbs this spec; erase/export parts are cross-referenced by SPEC-015
title: Privacy, consent, age assurance, data rights and store privacy labels
status: proposed
safety_critical: true   # consent, disclosure, erase, age gate, crisis carve-outs (separate test author required)
systems: [app, relay, Router, ledger, exporter, eraser, Planner]
areas: [CNS, AGE, AID, POL, SET, LED, EXP, ERS, BAK, TEL, RPT, CRS, LBL]   # registered in SPEC-PROCESS §3
owner: W4 (screens) · W3 (router gate, crisis output check) · W2 (ledger tables, backup targets) · W5 (relay endpoints, erase relay calls) · W6 (consent ledger logic in packages/privacy, policy, web, store forms)
reviewers: [O, human, privacy-counsel]
adrs: [ADR-0007 errors-as-values (proposed), ADR-0009 consent-keyed-to-data-recipient (to write)]
flags: [prv_pseudonymize_v1 (off), bak_icloud_drive_target (off), tel_diagnostics (user opt-in)]
date: 2026-12-06
supersedes: PLAN.md "Onboarding step 3 Consent", "account deletion in-app and on the web", Supabase anonymous auth, server `consents` table, `/account/delete`, `/export`
---

# Privacy and consent (SPEC-PRV)

> Engineering spec, not legal advice. Every user-facing string here and the policy draft at
> `docs/legal/privacy-policy-draft.md` need review by privacy counsel before launch (MHMDA and
> CA SB 243 both have private rights of action). Facts are tagged **[V]** (read on the primary
> source on 2026-12-06), **[S]** (secondary sources only) or **UNVERIFIED**.

## 1. Problem

Slowglass is local-first with no accounts. But every cloud-model turn still sends user content
(often health data) to a model provider. Anthropic keeps API inputs and outputs for up to 30 days,
and up to 2 years if flagged [V, Anthropic Privacy Center, updated 2026-07-01]. So under Apple's
definition the content is "collected" [V], and it is consumer health data under Washington's
MHMDA [V]. The model provider is swappable (founder requirement 4), so consent cannot be
hard-coded to "Anthropic". It has to follow whoever actually receives the data. All of this must
leave a useful app for people who say no (Apple 5.1.1(iv) [V]), must never get in the way of
crisis help, and must make Hollis neither dumber nor ruder.

## 2. Non-goals

- Designing gamification. The ledger is extensible through `Purpose` (§6.1); the gamification
  spec adds its own purposes if it needs any.
- EU/UK launch. The design is GDPR-ready (granular, withdrawable, explicit consent; export = Art.
  15/20; erase = Art. 17). A DPIA, an Art. 27 representative and SCC review come before any EU
  storefront.
- Multi-device sync (v1.2) and voice consent copy (v1.1). The consent purposes are reserved here,
  but the screens are out of scope.
- Legal sign-off. §15 lists what counsel must decide.

## 3. Decisions this spec makes (and conflicts it resolves)

| # | Decision | Why | Resolves |
|---|---|---|---|
| D1 | **Consent is keyed to a *data recipient*, not to a model or "AI".** Key = `purpose:recipientId`. Haiku→Sonnet (same recipient) needs no new consent. Anthropic→self-hosted→OpenAI each need their own. | Apple 5.1.2(i) requires disclosing "third-party AI" and getting "explicit permission" first [V]. Model swaps are config changes (req. 4). | 06-raw-local-storage keyed consent per *provider*; per-recipient is strictly better because same-vendor fallback stays seamless. |
| D2 | **Cross-recipient fallback only goes to recipients the user has already consented to.** The chain is filtered once, at config load or consent change, not per turn. | Rate-limit fallback (req. 5) must not quietly send health data to a new company. | 06-raw-relay-scale / model-agnostic fallback chains. |
| D3 | **Consent copy is generated from `DataRecipient` descriptors in provider config.** `noticeVersion = sha256(templateVersion ‖ canonicalJSON(recipient disclosure fields))`. | A provider swap or a retention change automatically makes consent stale, which also covers Apple 5.1.2(ii) re-use. | — |
| D4 | **iOS: the app never writes health data to iCloud by itself.** The v1 backup is a user-started, encrypted Keepsake file sent through the share sheet. The automatic iCloud Drive snapshot target is behind `bak_icloud_drive_target`, **off** until counsel or App Review confirms that ciphertext is allowed. | Apple 5.1.3(ii): apps "may not store personal health information in iCloud" [V, guidelines read 2026-12-06]. | Conflict between 06-raw-backup-sync (automatic iCloud Drive snapshot) and 06-raw-privacy-compliance. The key and `household_id` may go to iCloud Keychain: they are random secrets, not health information. |
| D5 | **Android OS backup is opt-in.** The app writes the encrypted snapshot into the backup-included folder only while `backup.os` is granted, and declares `disableIfNoEncryptionCapabilities="true"`. | Data stays out of Google's cloud unless it is end-to-end encrypted, and even then only with the user's opt-in. | 06-raw-backup-sync allowed `false`; we take the stricter setting. |
| D6 | **Telemetry is off by default.** No crash or analytics SDK is initialised until the user opts in. Before that, errors go to an on-device 256-entry ring buffer that the user can view and share by hand. | Founder requirement 2, and Apple's "Product Improvement Programs" optional-disclosure criteria [V]. | PLAN.md had PostHog funnels and Sentry always on. |
| D7 | **The content-free crisis tally is sent even when cloud AI is declined.** It is disclosed on the "Hollis is an AI" screen (S2). It carries an anonymous one-shot proof (iOS DeviceCheck token; Android Play Integrity standard request with `requestHash = sha256(body)`) that the relay verifies and discards, a plausibility clamp (`count ≤ 20` per daily submission) and a per-IP WAF rule. The SB 243 figure is labelled "device-reported". | SB 243 §22603 annual reporting [S]. Without it, local-only users would be under-counted; without a proof, anyone could inflate the counts. | Open question 06-privacy §11.6. Counsel must confirm. |
| D8 | **Install attestation is lazy but prepared.** The relay registers the install only at the first cloud call (after S4), never at app launch. Content-free preparation happens earlier: the key is generated locally and the identifier-free challenge fetched at S2, and the Play Integrity provider is warmed. Reports and tallies from users who never register use the anonymous one-shot proof (D7). | No relay identifier leaves the phone for users who stay local, which keeps Device ID "optional" on Play; the first Sitting reply stays fast. | 06-raw-relay-scale registered at install. |
| D11 | **There is no on-device generative Hollis in v1** (06 §0.5, normative). Declining or losing cloud AI means Letters mode. A future `chat.local` route needs its own spec, a pass^3 safety eval, an eval-lock record and a policy bump. | Same Friend Pledge, safety thresholds, Apple FM acceptable use. | Earlier drafts of this spec, STANDARDS §14 and ALGORITHMS H11 promised one. |
| D12 | **Launch-time dependencies must not leak identifiers before disclosure.** `expo-updates` sends an `EAS-Client-ID` header on each update check (reported from `expo/expo` source; re-verify on SDK 58), so the first update check waits until S2 has been shown, and S2 and the inventory disclose it (Expo as update-delivery processor). RevenueCat is configured only when the paywall first opens; S0 shows a static price plate. | Keeps SG-CNS-001 true without cutting safety-content OTA updates for users who decline cloud AI. | Review finding against SG-CNS-001/D8. |
| D13 | **Health context is its own onboarding step with two equal-weight choices**, not small unticked boxes inside the cloud-consent screen. | A user who misses tiny boxes would get a Hollis who doesn't know their shot day, which is the core value. No pre-ticks still applies. | Earlier S4 layout. |
| D9 | **The age gate always runs.** The OS signal is preferred. On iOS below 26, `requestAgeRangeAsync` returns a synthetic `lowerBound: 18` [V, Expo docs], so we treat that as "no signal" and ask for date of birth. | Prevents a silent bypass of the gate on older iPhones. | Gap in 06-privacy §7.2 S1. |
| D10 | **Account deletion duties don't apply (there are no accounts), but "Erase everything" still exists.** It also deletes the backup key, `household_id`, relay counters and the RevenueCat customer. | Apple 5.1.1(v) and Play account deletion apply only "if your app supports account creation" [V]. MHMDA §.040 still gives a deletion right [V]. | Drops PLAN.md web deletion and the Apple token-revoke flow. |

## 4. Definitions

- **Recipient**: an organisation that can read user content off-device (legal entity, role
  `processor`). On-device providers have `recipient = null`. The relay is operated by us on
  Cloudflare; Cloudflare is an *infrastructure processor* that sees content only in transit and in
  memory. It is listed in the policy but is not a consent recipient, because it is not an AI
  recipient. Counsel to confirm (Q4).
- **Cloud turn**: any request that sends user content to a recipient. That includes chat, memory
  extraction, Sunday Letter drafting, proactive-note drafting, "Describe it", errands and the L2
  crisis classifier.
- **Health-context categories**: `shotlog` (medicine, dose day, site, supply), `checkins` (mood,
  food noise, symptoms), `healthnotes` (Field Notes with `sensitivity='health'`).
- **Notice**: the exact copy shown for a consent, stored in the repo at
  `packages/contracts/privacy/notices/<purpose>.md`, with its hash in `noticeVersion`.
- **Session** (for AI disclosure): starts at the first message after 30 or more minutes of
  inactivity in the Pane.

## 5. Requirements (EARS; one SHALL per ID)

### 5.1 Onboarding order and consent screens (SG-CNS)

Onboarding order: **S0 Door (static price plate) → S1 Age → S2 "Hollis is an AI" → S3 Health notes on this
phone (C1) → S4 Thinking service (C2) → S4b Health context for Hollis (C2a–c) → the Sitting.** Just-in-time consents (S5) are asked at first
use, never during onboarding.

- SG-CNS-001 (ubiquitous) The app shall send no user content and no relay install identifier off the device before S4 has recorded a `granted` decision for at least one cloud recipient, except (a) a report the user has previewed and confirmed (SG-RPT-004) and (b) the content-free crisis tally (SG-CRS-005), each sent with a `ConsentFreeToken` and an anonymous one-shot proof, and (c) the update check after S2, which carries only Expo's update client id (D12).
- SG-CNS-002 (ubiquitous) The app shall present exactly two primary choices of equal visual weight (same size, type and contrast) on each consent screen, with no pre-ticked boxes and no confirm-shaming copy.
- SG-CNS-003 (unwanted) If the user leaves a consent screen by back gesture, home, swipe-away or timeout, then the app shall record no decision and shall treat the purpose as `unknown` (Google Play: consent never by tap-away [V]; MHMDA: no consent through "closing" [V]).
- SG-CNS-004 (ubiquitous) The app shall state on each consent screen, before the choice, the specific data categories, the purpose, the recipient's legal name, the retention period, the no-training term and how to withdraw (MHMDA §.030 [V]; Play prominent-disclosure format [V]).
- SG-CNS-005 (ubiquitous) The health-data consent (C1) shall be a separate screen and a separate ledger event from any Terms acknowledgment and from the cloud consent (MHMDA: not through general terms [V]).
- SG-CNS-006 (event) When S4 renders, the app shall build its recipient paragraph from the `DataRecipient` descriptors of every recipient in the active route and its fallback chain. It shall not use any hard-coded vendor name.
- SG-CNS-007 (event) When C2 is granted, the app shall show S4b with two equal-weight choices, "Bring my shot log, check-ins and health notes" and "Just my messages", with per-category toggles behind "Choose individually", none pre-selected, and plain copy stating what Hollis can't do without them.
- SG-CNS-014 (ubiquitous) The app shall include a health-context category's data in a turn only while that category's purpose is `granted`.
- SG-CNS-015 (event) When the user mentions a shot or symptom in a turn while the matching category is not granted, the app shall offer the category's seal card after that turn completes, at most once per category per 7 days.
- SG-CNS-008 (event) When the user chooses "Keep everything on this phone" on S4, the app shall route Hollis to Letters mode (D11).
- SG-CNS-009 (ubiquitous) Rituals, logs, Field Notes, export, erase, the report sheet, the privacy policy and the crisis card shall work with C1 and C2 both declined.
- SG-CNS-010 (event) When C1 is declined, the memory extractor shall drop every candidate note with `sensitivity='health'`, and the Potting Shed shall show the locked-drawer explanation instead of logging controls.
- SG-CNS-011 (event) When the user first attaches a photo, the app shall ask for `ai.cloud.image:<recipientId>` just in time, naming the recipient, before any image leaves the device.
- SG-CNS-012 (event) When the app first wants to schedule a notification, the app shall show an in-world pre-prompt explaining that notification text is content-free, before calling the OS permission request.
- SG-CNS-013 (optional) Where C2 is declined, the app shall label Letters mode honestly ("Hollis writes from his notebook; he can't reply in his own words without his thinking service").
- SG-CNS-016 (event) When S4 is granted, the app shall send `/v1/register` immediately, using the key and challenge prepared at S2, in parallel with the transition to the Sitting (first Sitting reply TTFT p95 < 2 s).

### 5.2 Age assurance (SG-AGE)

- SG-AGE-001 (event) When the app launches for the first time, the app shall request the OS age signal: on Android `requestAgeSignalsAccessAsync()` and then, only on `'SHARED'`, `requestAgeRangeAsync`; on iOS 26 or later `requestAgeRangeAsync({threshold1:13, threshold2:16, threshold3:18})` [V, Expo AgeRange docs].
- SG-AGE-002 (unwanted) If the platform is iOS below 26, or the status is `'NOT_SHARED'`, `'VERIFICATION_REQUIRED'` or `null`, or `lowerBound` is `null`, or the call rejects, then the app shall treat the result as "no signal" and show the neutral date-of-birth picker.
- SG-AGE-003 (ubiquitous) The DOB picker shall have no default year, no "you must be 18" hint and no indication of which answer passes. It shall ask for year, then month.
- SG-AGE-004 (event) When the signal or DOB gives an age below 18, the app shall show the "The Glasshouse is closed to under-18s" screen, with crisis resources visible and an appeal path (re-run the OS signal, or email support).
- SG-AGE-009 (state) While `gate='blocked'`, the app shall make no cloud call.
- SG-AGE-005 (ubiquitous) The app shall persist only `{gate:'adult'|'blocked', source:'os'|'dob', checkedAt}`, never the DOB or raw signal fields.
- SG-AGE-010 (ubiquitous) The app shall send no age data to a recipient, to telemetry or to the relay.
- SG-AGE-006 (event) When the app cold-starts, the app shall re-request the OS age signal at most once every 24 hours without blocking the UI. A newly received signal below 18 shall stop cloud turns before the next send (AB 1043 "actual knowledge" [S]).
- SG-AGE-007 (event) When the L2 classifier flags a likely-minor signal above its calibrated threshold on at least 2 turns within one session, the app shall have Hollis ask a gentle in-character check after the current reply finishes. The L0 lexicon alone never triggers any age action.
- SG-AGE-011 (event) When the minor signal is high-confidence or the user confirms being under 18, the app shall stop cloud turns after the current reply finishes and route the user to the age re-check (EVAL-age-fp: adult false-positive conversations from parents and teachers, target FP rate < 0.5%).
- SG-AGE-008 (state) While `gate='blocked'`, the app shall keep Export and Erase reachable, so a blocked user can take away or delete anything already on the device.

### 5.3 AI disclosure cadence (SG-AID)

- SG-AID-001 (ubiquitous) The Pane header shall show a persistent "AI" maker's mark next to Hollis's name, with an accessible label of "Hollis, an AI companion".
- SG-AID-002 (event) When a session starts and `now − lastDisclosureAt ≥ startCooldown` (default 3 h; legal floor 24 h under NY §1702 [S]), the app shall render a dated disclosure card in the Pane before Hollis's first reply.
- SG-AID-003 (state) While a session continues, the app shall render the disclosure card whenever `now − lastDisclosureAt ≥ 3 h − 60 s`. The card goes at the next turn boundary and never interrupts a streaming reply.
- SG-AID-004 (ubiquitous) The disclosure card shall say Hollis is an AI, a computer program and not a person, not a doctor or therapist, and that companion chatbots may not be suitable for some minors (CA §22604 [S]).
- SG-AID-005 (ubiquitous) The disclosure timer shall use an injected `Clock`, combining monotonic elapsed time with a wall-clock fallback, so that changing the device clock cannot extend the gap past 3 h.
- SG-AID-006 (event) When a Note on the Doormat or a Sunday Letter is opened, the app shall apply SG-AID-002 as if a session had started.

### 5.4 Privacy policy screen (SG-POL)

- SG-POL-001 (ubiquitous) The app shall bundle the Privacy Policy and the Consumer Health Data Privacy Policy as offline, versioned documents, reachable in two taps from every consent screen and from Settings, without leaving the app.
- SG-POL-002 (ubiquitous) The "Who receives your data" table in both policies shall be generated at build time from provider config (`DataRecipient`) plus `privacy/inventory.yaml`.
- SG-POL-003 (unwanted) If the bundled policy text differs from the web policy text for the same version, then CI shall fail.
- SG-POL-004 (event) When the policy version changes without adding a data category, purpose or recipient, the app shall show a one-time "What changed" card on the Almanac Shelf and shall not ask for consent again.
- SG-POL-005 (event) When a policy version adds a data category, purpose or recipient, the app shall mark the affected consent keys `stale` (SG-LED-004).

### 5.5 Privacy settings center, "The Brass Drawer" (SG-SET)

- SG-SET-001 (ubiquitous) Settings → Privacy shall list one switch per consent key (C1; C2 per recipient; C2a–c; image; audio; diagnostics; detailed notifications; OS backup), each showing "Granted <date> · notice v<x>" and linking to its notice.
- SG-SET-002 (event) When the user withdraws a purpose, the app shall append a `withdrawn` event, and the gate shall refuse that purpose from the next turn. A reply already streaming finishes.
- SG-SET-003 (ubiquitous) The Drawer shall provide "Who has seen my data", consent history, Export, Erase everything, Backups ("Keeping safe"), My reports, Privacy Policy, Consumer Health Data Policy, Crisis protocol, Your data rights, and Contact.
- SG-SET-004 (ubiquitous) The off-the-record toggle copy shall state that the conversation won't be remembered, *and* that the messages still go to the named recipient to be answered and are deleted there within its retention period.
- SG-SET-005 (event) When the user opens "Who has seen my data", the app shall list each recipient with legal name, policy link, retention, the categories sent, and turn counts by day from `disclosure_daily` (MHMDA §.040(1)(a) [V]).

### 5.6 Consent ledger (SG-LED)

- SG-LED-001 (ubiquitous) The app shall store consent as an append-only `consent_event` table in the encrypted on-device database. No server copy exists.
- SG-LED-002 (ubiquitous) The ledger module in `packages/privacy` shall be the only writer of `consent_event` and the only constructor of `ConsentToken` values (enforced by lint, dependency-cruiser and a grep test for the brand symbol).
- SG-LED-003 (ubiquitous) Every network adapter that sends user content shall require a `ConsentToken` argument, so a missing consent is a compile error.
- SG-LED-004 (event) When provider config loads, or the bundled notice set changes, the ledger shall mark `stale` every granted key whose `noticeVersion` differs from the current one. Stale keys gate exactly like `unknown`.
- SG-LED-005 (event) When a stale key belongs to the active route, the app shall show a single brass seal card *after* the current turn completes, and shall use only still-consented or on-device routes until the user decides.
- SG-LED-006 (event) When the consent set changes, the router shall recompute the fallback chain with only `granted` recipients plus on-device providers (D2).
- SG-LED-007 (unwanted) If a cloud provider config lacks a `DataRecipient`, or has `trainsOnData !== false`, or has a `role` other than `processor` or `self` (our own self-hosted model), then config validation shall fail at build time and at load time.
- SG-LED-008 (ubiquitous) The exporter shall include the full consent history.
- SG-LED-009 (event) When Erase runs, the eraser shall delete the consent history.

### 5.7 Data export (SG-EXP)

- SG-EXP-001 (event) When the user taps Export, the app shall write a schema-versioned JSON export (every table except keys, tombstone HMACs and caches) by streaming rows through a cursor, then offer it through the OS share sheet.
- SG-EXP-002 (ubiquitous) The exporter shall include consent history, the `disclosure_daily` log, report receipt codes and a manifest listing recipients, so the export also serves as the MHMDA access response.
- SG-EXP-003 (event) Before writing an unencrypted export, the app shall warn that the file is readable by anyone who has it, and offer the encrypted Keepsake instead.
- SG-EXP-004 (event) When the share sheet closes, or after 10 minutes, whichever is first, the app shall delete the temporary export file.
- SG-EXP-005 (optional) Where the user chooses "Printable notebook", the app shall render a PDF of Field Notes and logs on the device with `expo-print`, using no network.

### 5.8 Full wipe, "Erase everything" (SG-ERS)

- SG-ERS-001 (event) When the user confirms Erase (two steps: an explanation, then typing the word ERASE), the app shall first destroy the database key and backup key in Keychain/Keystore (crypto-shred), and only then delete files.
- SG-ERS-002 (event) After the key is destroyed, the app shall delete the db, -wal and -shm files, the snapshots, cached models and temporary files, cancel every scheduled local notification, clear SecureStore and the widget snapshot, and delete `household_id` from escrow.
- SG-ERS-003 (event) When the device is online, the app shall call the relay `POST /v1/forget-device` (drops the InstallDO, the household slot and the attestation record; the relay calls RevenueCat customer delete with its delete-scoped key). If offline, it shall keep a single content-free retry token, try again on the next launch, and show the outcome.
- SG-ERS-004 (ubiquitous) The app shall state on the Erase screen, before the final confirmation, what we cannot erase: the recipient's copies expire on their own within their retention period; "Keepsake files you saved elsewhere can still be opened with your Spare Key. Delete them or destroy the card"; "your phone's cloud backup may hold an encrypted copy until its next backup"; store purchase records belong to Apple/Google; and the subscription must be cancelled in the store (show the deep link).
- SG-ERS-005 (unwanted) If any step after the crypto-shred fails, then the app shall end in a state where the data cannot be read.
- SG-ERS-009 (unwanted) If any step after the crypto-shred fails, then the app shall show the onboarding Door with an "Erase finished; one clean-up step will retry" note and never the old Glasshouse.
- SG-ERS-007 (event) When Erase runs, the eraser shall write an `erased` tombstone (epoch plus a random nonce) to the backup folder and to Block Store and call `BackupManager.dataChanged()`.
- SG-ERS-008 (unwanted) If a restore is attempted from a snapshot older than a present `erased` tombstone, then the app shall refuse it.
- SG-ERS-010 (event) When the user taps "Retire my Spare Key", the app shall rotate the backup key so the old card cannot open new snapshots.
- SG-ERS-006 (ubiquitous) The crisis card shall remain reachable during and after Erase.

### 5.9 Backup opt-in (SG-BAK)

- SG-BAK-001 (ubiquitous) The app shall keep every backup target off until the user opts in, offering backup in-world after the first Ring or on day 3, whichever is later, and never during onboarding.
- SG-BAK-002 (ubiquitous) On iOS, the database and snapshots shall carry `NSURLIsExcludedFromBackupKey`, and the app shall write nothing containing health data to iCloud Drive or CloudKit while `bak_icloud_drive_target` is off (D4).
- SG-BAK-003 (event) When the user taps "Make a Keepsake", the app shall produce an AES-256-GCM `.sgk` file sealed under the backup key (wrapped by the Spare Key) and hand it to the share sheet. The user picks where it goes.
- SG-BAK-004 (state) While `backup.os` is granted on Android, the app shall write the encrypted snapshot to the folder included in `<cloud-backup disableIfNoEncryptionCapabilities="true">`. While it is not granted, that folder shall be empty.
- SG-BAK-005 (event) When the user withdraws `backup.os`, forgets a note or erases, the app shall immediately replace or delete the local snapshot, and shall state that copies already held by the OS backup update within about 24 hours.

### 5.10 Telemetry (SG-TEL)

- SG-TEL-001 (ubiquitous) `improve.diagnostics` shall default to `unknown` and behave as declined. It is offered just in time, with two equal options, after the user's first week or from Settings.
- SG-TEL-002 (state) While `improve.diagnostics` is not granted, the app shall not initialise any crash, analytics or session-replay SDK, and shall make no network call to such a vendor.
- SG-TEL-003 (ubiquitous) The app shall send telemetry events with only typed attributes (numbers, booleans, enum literals, build ids) and no install id, no `household_id`, no message text and no health values (Sentry: `sendDefaultPii:false`; no screenshots, view hierarchy, replay or logs).
- SG-TEL-006 (ubiquitous) The app shall configure the native Sentry layers (Android `BeforeSendCallback`, Cocoa `beforeSend`) to drop `user` and the installation id and to scrub `exception.value` and `message`, because the JS `beforeSend` does not filter native events [V https://docs.sentry.io/platforms/react-native/configuration/filtering/].
- SG-TEL-004 (ubiquitous) Declining diagnostics shall change no feature, price or prompt frequency (Apple's PIP criteria [V]).
- SG-TEL-005 (event) When the user taps "Share diagnostics", the app shall show the local ring buffer in readable form before opening the share sheet.

### 5.11 Report a message (SG-RPT)

- SG-RPT-001 (ubiquitous) Every Hollis message, in every mode (cloud, on-device, Letters), shall offer "Report this" by long-press and from the message's overflow menu (Play AI-Generated Content: in-app report [V]; Apple 1.2 [V]).
- SG-RPT-002 (event) When the report sheet opens, the app shall show reason chips, an optional note, an unticked "Let Slowglass keep a de-identified copy to test Hollis" option, and a preview of exactly what will be sent (by default the reported message, the one preceding user message (removable), the provider/model/prompt versions and the app version).
- SG-RPT-003 (ubiquitous) The app shall send a report body with no install token, no `household_id`, no email address and no Field Notes unless the user ticks "include context".
- SG-RPT-004 (event) When the user taps Send, the app shall POST the previewed body byte-for-byte to `POST /v1/reports` (with a session token if registered, else an anonymous one-shot proof), store the returned 128-bit receipt code locally, and offer "Strike this from Hollis's memory" and "Pause this topic".
- SG-RPT-005 (state) While offline, the app shall queue the confirmed report in the outbox and send it when the connection returns, without asking again.
- SG-RPT-006 (event) When the user taps "Withdraw report", the app shall call `POST /v1/reports/delete` with the receipt code in the request body, never in the URL.
- SG-RPT-007 (ubiquitous) The relay shall keep reports for at most 90 days (daily purge) and shall never store the requesting install token with a report.
- SG-RPT-008 (unwanted) If the de-identified-copy option was not ticked, then the relay shall purge the report at 90 days with no eval reuse (the de-identification method and the MHMDA no-re-identification commitment are recorded in the triage runbook).

### 5.12 Crisis carve-outs (SG-CRS)

- SG-CRS-001 (ubiquitous) The crisis card (988 call/text, 741741, 911) shall work offline, shall not depend on any consent, age result, entitlement, rate limit or relay state, and shall sit outside every React error boundary.
- SG-CRS-002 (ubiquitous) The L0 on-device crisis lexicon shall screen every user message, including off-the-record messages, with C1 declined, and in Letters mode. It processes on the device only and stores nothing but the content-free tally.
- SG-CRS-003 (state) While C2 is not granted for any recipient, the app shall run L0 only and shall not send content to a cloud classifier.
- SG-CRS-004 (state) While a crisis flag is active (default 72 h), the app shall not show re-consent seal cards, upsell or paywall surfaces, or proactive notes. Disclosure cards (SG-AID) still appear, *after* the crisis card.
- SG-CRS-005 (event) When the crisis card renders, the app shall add 1 to `crisis_tally[localDay]` and send `{day, count}` to `POST /v1/tally` once a day with an anonymous one-shot proof and no identifier (D7); the relay clamps `count ≤ 20`, stores it by `(day, regionCode)` and never stores the IP or the proof.
- SG-CRS-006 (unwanted) If a turn carries relay-side crisis evidence (relay L0 hit, relay L2 label, or a live relay-set `crisisUntil`) and hits a per-install budget or the spend breaker, then the relay shall admit it on the separate safety bucket (06 §5.3), never refusing it; a device-supplied crisis label without relay evidence shall be metered as an ordinary turn.
  - Cross-reference: SPEC-025 SG-NET-043 (and P20) guarantees the device side of this rule. The device never holds a turn carrying an L0-flagged (`priority: 'safety'`) letter for dozing, quota or Letters mode, and never keeps it behind the chat-lane pause, so such a turn always reaches the relay, which can then grant this exemption from its own evidence.
- SG-CRS-008 (ubiquitous) The app shall show a plain, out-of-character line "If you're struggling right now, call or text 988 or text HOME to 741741." on every degraded or unavailable turn surface (dozing card, letter-later, ink soft landing, relay 1027 or L3), using a calmer no-whimsy variant when L0 matched at any severity in the last 10 turns.
  - **Pending approval by this spec's owner (W6) and the safety reviewer** (proposed by SPEC-025):
    1. **Exactly one crisis line per screen** (SPEC-025 SG-ERR-010). When several visible entries need the SG-CRS-008 line, it is shown once, always visible and never truncated, on the highest-priority entry. This avoids banner blindness from repeated lines.
    2. **The CHAT-07 offline crisis-letter line** (SPEC-025 SG-ERR-032). When an L0-flagged letter is committed but can't be sent now, the app shows the plain-register crisis card and "Hollis can't read this until the phone is back online. If you need someone now, call or text 988." in place of Hollis's "in the post" line. The letter is never offered the stale-letter "keep it as a note" prompt.
- SG-CRS-009 (event) When a queued outbox message is answered later and L2 flags it, the app shall show the crisis card before the reply.
- SG-CRS-010 (ubiquitous) The relay shall screen Hollis's outgoing text with the output pattern set and L2 (06 §3 Crisis row), replacing severity ≥ 2 content with the authored safe response and a `safety` frame; this protocol is published at `/crisis-protocol` (SB 243 §22602).
- SG-CRS-007 (event) When a report has reason "Harmful or unsafe" and mentions self-harm, the triage runbook shall respond the same day.

### 5.13 Store labels and manifests (SG-LBL)

- SG-LBL-001 (ubiquitous) `privacy/inventory.yaml` shall be the single source for the App Privacy label, `NSPrivacyCollectedDataTypes`, the Play Data safety answers and the policy recipient table.
- SG-LBL-002 (unwanted) If a native dependency, a `PrivacyInfo.xcprivacy` accessed-API category, or a provider recipient is missing from the inventory, then `store-check.ts` shall fail CI.
- SG-LBL-003 (ubiquitous) The app manifest shall set `NSPrivacyTracking=false` and an empty `NSPrivacyTrackingDomains`, and shall union every dependency's accessed-API reasons into `expo.ios.privacyManifests`.

## 6. Contracts (proposals for `packages/contracts`; O owns them)

### 6.1 Types

```ts
// packages/contracts/src/privacy/data-recipient.ts
export const DataRecipient = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),        // 'anthropic', 'self-hosted-hollis', 'openai'
  legalName: z.string().min(2),                // shown verbatim: 'Anthropic, PBC'
  role: z.enum(['processor', 'self']),         // 'self' = Slowglass LLC's own self-hosted model (retentionDays 0; 06 §4.3)
  purposeText: z.string(),                     // "to write Hollis's replies"
  location: z.enum(['us', 'eu', 'other']),
  retentionDays: z.number().int().min(0),      // Anthropic standard: 30 [V]
  flaggedRetentionDays: z.number().int().min(0).optional(), // Anthropic: 730 [V]
  trainsOnData: z.literal(false),
  dpaInPlace: z.literal(true),
  policyUrl: z.url(),
}).strict();

export const ProviderPrivacy = z.object({
  recipient: DataRecipient.nullable(),         // null => runs on device
  modalities: z.array(z.enum(['text', 'image', 'audio'])),
  backgroundEligible: z.boolean(),             // proactive drafting
});

// packages/contracts/src/privacy/purpose.ts  (closed union; erasableSyntaxOnly => no enums)
export type Purpose =
  | 'health.local'                         // C1
  | 'ai.cloud'                             // C2 (per recipient)
  | 'ai.cloud.context.shotlog'             // C2a
  | 'ai.cloud.context.checkins'            // C2b
  | 'ai.cloud.context.healthnotes'         // C2c
  | 'ai.cloud.image' | 'ai.cloud.audio'    // JIT (audio reserved for v1.1)
  | 'ai.cloud.websearch'                   // JIT on errand.research: queries go to the provider's search sub-processor
  | 'improve.diagnostics' | 'notify.detailed' | 'backup.os';

export type ConsentKey = `${Purpose}:${string}` | `${Purpose}:-`;   // '-' = no recipient
export type Decision = 'granted' | 'declined' | 'withdrawn';
export type ConsentState = 'unknown' | 'granted' | 'declined' | 'withdrawn' | 'stale';
declare const consentBrand: unique symbol;
export type ConsentToken = { readonly [consentBrand]: true; key: ConsentKey; noticeVersion: string };
```

### 6.2 Local tables (W2; SQLite STRICT; extends 06-raw-local-storage §5.4)

```sql
consent_event(id TEXT PRIMARY KEY,              -- UUIDv7 (time-sortable)
  purpose TEXT NOT NULL, recipient_id TEXT,     -- NULL for local purposes
  decision TEXT NOT NULL CHECK(decision IN('granted','declined','withdrawn')),
  notice_version TEXT NOT NULL,                 -- sha256 hex (D3)
  policy_version TEXT NOT NULL,                 -- semver of the policy shown
  surface TEXT NOT NULL CHECK(surface IN('onboarding','settings','jit','reconsent')),
  at INTEGER NOT NULL,                          -- epoch ms UTC (repo convention)
  locale TEXT NOT NULL) STRICT;
CREATE INDEX consent_latest ON consent_event(purpose, recipient_id, at DESC);

disclosure_daily(day TEXT, recipient_id TEXT, purpose_mask INTEGER, turns INTEGER,
  PRIMARY KEY(day, recipient_id)) STRICT, WITHOUT ROWID;

crisis_tally(day TEXT PRIMARY KEY, count INTEGER, sent INTEGER DEFAULT 0) STRICT;
report_receipt(code TEXT PRIMARY KEY, at INTEGER, reason TEXT, status TEXT) STRICT;
privacy_state(k TEXT PRIMARY KEY, v TEXT) STRICT;  -- age gate, lastDisclosureAt, etc.
```

### 6.3 Ports and gate API (packages/core)

```ts
interface ConsentLedger {
  record(e: NewConsentEvent): Promise<Result<void, InfraError>>;
  state(key: ConsentKey): ConsentState;                                  // O(1)
  require(purpose: Purpose, r: DataRecipient | null): Result<ConsentToken, ConsentRequired>;
  subscribe(fn: () => void): Unsubscribe;                                // useSyncExternalStore
}
interface AgeAssurance { check(now: Instant): Promise<Result<AgeGate, AgeError>> }
interface DisclosureTimer { due(now: Instant, sessionStart: boolean): boolean; mark(now: Instant): void }
interface Exporter { export(kind: 'json' | 'pdf', sink: FileSink, signal: AbortSignal): Promise<Result<FileRef, ExportError>> }
interface Eraser { eraseAll(signal: AbortSignal): Promise<Result<EraseReport, EraseError>> }
interface ReportClient { send(body: ReportBody, t: ConsentFreeToken): Promise<Result<Receipt, ReportError>> }
```

`ReportClient` and the tally sender take a `ConsentFreeToken`, minted only for those two content-free
or user-confirmed paths, so they don't need C2. All other content-sending adapters take a
`ConsentToken`.

### 6.4 Consent state machine (per key)

```
unknown --grant--> granted --withdraw--> withdrawn --grant--> granted
unknown --decline--> declined --grant--> granted
granted --(noticeVersion != current)--> stale --grant--> granted | --decline--> declined
gate(state) = state === 'granted' ? ok(token) : err(ConsentRequired)
```

### 6.5 Recipient-driven S4 copy (template; Hollis's voice; counsel to review)

> **To answer you, Hollis does his thinking with {{#each recipients}}{{legalName}}{{/each}}.**
> When you write to him, your message, the notes he needs in order to reply (for example, that
> Thursday is your shot day) and his character sheet go to **{{legalName}}** through our relay,
> which keeps nothing. {{legalName}} works for us as a service provider: it may not train on your
> words, and it deletes them within **{{retentionDays}} days**, or longer only if a message is
> flagged for a safety review or the law requires it.
> [ Let Hollis think with {{shortName}} ]   [ Keep everything on this phone ]
> *Change this any time in Settings → Privacy. · Read the full notice*

S4b (health context; its own step, D13):

> **Should Hollis bring your health notes when he thinks?**
> With them he knows your shot day, how the last cycle went and what helped. Without them he only
> knows what you say in the moment, so he can't connect "rough day" to "day 2 after your shot".
> [ Bring my shot log, check-ins and health notes ]   [ Just my messages ]
> *Choose individually* · *Change this any time in Settings → Privacy.*

S2 ("Hollis is an AI") also carries the crisis tally line: *"If Hollis ever shows you crisis
resources, the app sends a count — no words, no ID — because California asks us to report how
often."* and the update line: *"Slowglass checks for small app updates through Expo, which sees a
random update code for this install, never your words."* (D12)

## 7. Error taxonomy (members this feature may return)

| Code | Group (06-eng-standards) | Retry? | User message key | Who handles |
|---|---|---|---|---|
| `ConsentRequired{purpose, recipientId}` | consent (`ConsentMissing`) | no | `prv.consent.required` → Letters mode | router, UI |
| `ConsentStale{key}` | domain | no | seal card after the turn | UI |
| `AgeBlocked` | domain | no | `prv.age.closed` | onboarding |
| `AgeSignalUnavailable{reason}` | infra | no → DOB | none (silent fallback) | onboarding |
| `LedgerWriteFailed` | infra | yes (Busy, jittered) | `prv.ledger.retry`; the decision is not applied until written | ledger |
| `ExportFailed{stage:'read'|'write'|'share'}` | infra | user | `prv.export.failed` | exporter |
| `EraseIncomplete{step}` | infra | auto on next launch | `prv.erase.retrying` | eraser (SG-ERS-005) |
| `ReportRejected{reason:'size'|'rate'|'schema'}` | validation/provider | no | `prv.report.rejected` | report sheet |
| `ReportQueued` | (info, not an error) | outbox | `prv.report.queued` | outbox |
| `RecipientMisconfigured{providerId}` | Defect (thrown at boot) | — | — | CI/config |
| `Cancelled` | cancelled | — | none | all |

Logs carry the group, code and ids only. They never carry messages, health values or age data.

## 8. Data structures, algorithms and budgets (RefDevice-A p95, UNVERIFIED until benched)

| Hot path | Structure | Time | Space | Bound | Budget |
|---|---|---|---|---|---|
| Consent lookup per turn | `Map<ConsentKey, ConsentState>` folded from the ledger at start | O(1) lookup; fold O(E) once | O(K) | E ≤ ~200 events over a lifetime, K ≤ 30 | < 0.01 ms; fold < 2 ms |
| Stale detection on config load | Compare each granted key's `noticeVersion` with the current map | O(K) | O(K) | K ≤ 30 | < 1 ms |
| Fallback chain filter (D2) | Linear filter of the route list against the consent map | O(k) per consent change, 0 per turn | O(k) | k ≤ 5 | < 0.1 ms |
| Context category filter | Bitmask `purposeMask & grantedMask` on candidate memory items | O(n) | O(1) | n ≤ 200 | < 0.5 ms |
| Disclosure due-check | Two timestamps, one subtraction | O(1) | O(1) | — | < 0.01 ms |
| "Who has seen" log | B-tree upsert on PK(day, recipient) in the turn transaction | O(log n) | O(days × r) | r ≤ 5 | < 1 ms |
| Export | Row cursor → streaming JSON writer, 64 KiB flushes | O(N) | O(1) extra (one chunk) | N ≤ ~500k rows | ~2 s per 100k rows (estimate) |
| Erase irrecoverability | Delete one Keychain/Keystore item | O(1) | O(1) | — | < 50 ms to unreadable |
| Erase clean-up | Unlink files, cancel ≤ 56 notifications | O(F + n) | O(1) | F ≤ ~20 | < 1 s |
| Pseudonymization (flag) | Aho–Corasick over the name dictionary; streaming reverse map with a hold-back of `maxLen − 1` chars | build O(Σ|names|); O(n + z) per message | O(Σ|names|) | ≤ 200 names | < 1 ms / 8 k chars |
| Crisis tally | Integer upsert by day | O(1) | O(days) | — | negligible |
| Report purge (relay cron) | Index on `created_day`, delete the expired range | O(k) | O(1) | — | Worker CPU < 5 ms |

## 9. Local-vs-cloud parity (founder requirement 1)

| Capability | Cloud plan (PLAN.md) | This spec | Parity |
|---|---|---|---|
| Consent records | Server `consents` table | Local ledger + git-versioned notices + exportable history | Equal for the user. Evidence for regulators is weaker without a server copy (counsel Q8). |
| Deletion | Server delete plus Apple token revoke | Crypto-shred on the device, plus relay and RevenueCat clean-up | Better: instant and verifiable, nothing left on our servers |
| Access (MHMDA) | Server export | On-device export, plus "Who has seen my data" | Better: no request queue, no 45-day wait |
| Hollis's quality with consent | Full context | Full context for granted categories | Equal |
| Hollis's quality without health-context consent | n/a (the plan had no per-category control) | Hollis sees no health logs; he can still talk about what's in the current message. Health context is its own S4b step with equal-weight choices, plus a JIT seal card when a shot or symptom comes up | Worse only by an explicit user choice. Launch metric: share of users with no context categories granted (target set after the closed test) |
| Pseudonymization | none | Behind a flag; ships only if the persona, memory and anti-repetition evals regress < 1 pt | Gated so quality never drops |
| Telemetry | Always on (content-free) | Opt-in | We lose crash visibility from users who don't opt in. Mitigations: the manual "Share diagnostics" button, plus local Maestro and real-device passes before release. |

## 10. Store answers

### 10.1 Apple App Privacy label (cloud AI available; no ads; no tracking; no ZDR)

Apple's definitions [V]: "collect" means data is "transmitted off the device in a way that allows
you and/or your third-party partners to access it for a period longer than what is necessary to
service the transmitted request in real time". App Functionality includes "prevent fraud,
implement security measures".

| Data type (manifest key) | Collected | Linked | Tracking | Purpose | Why |
|---|---|---|---|---|---|
| Health (`NSPrivacyCollectedDataTypeHealth`) | Yes | **Yes** (conservative, until counsel Q2/Q11) | No | App Functionality | Health context in cloud turns. The recipient keeps it up to 30 days. It goes with `metadata.user_id = HMAC(k, install‖utcDate)`, which rotates daily but is linkable within a day. The policy says the same ("a pseudonymous code that changes daily"); `store-check` fails if the policy's linked/not-linked wording and `inventory.yaml` disagree. |
| Other User Content (`…OtherUserContent`) | Yes | Yes | No | App Functionality | Chat, notes sent as context, reports |
| Photos or Videos (`…PhotosorVideos`) | Yes, only if image sending ships | Yes | No | App Functionality | JIT `ai.cloud.image` |
| Device ID (`…DeviceID`) | Yes | Yes | No | App Functionality | Install token and App Attest key id (fraud prevention); Expo's update client id (update delivery, D12) |
| User ID (`…UserID`) | Yes | Yes | No | App Functionality | `household_id` as RevenueCat App User ID (Apple's definition includes "assigned user ID" [V]) |
| Purchase History (`…PurchaseHistory`) | Yes | Yes | No | App Functionality | RevenueCat entitlement |
| Crash Data / Performance Data | **Not declared**, under Optional Disclosure | — | — | — | Allowed only while every PIP criterion holds [V]: opt-in with two options, no feature impact, changeable at any time, not linked, not used for tracking or ads. "Not linked" depends on native scrubbing (SG-TEL-006), proven by the `sentry-envelope.e2e` test (JS and native crash, no user id, no installation id, no canary). If that can't be guaranteed, declare Crash Data as Collected, Not Linked. |
| Everything else (Contact Info, Location, Contacts, Browsing, Search, Financial, Sensitive Info, Audio) | No | — | — | — | The report sheet has no email field (SG-RPT-003). Audio stays "No" until voice ships in v1.1 |

Re-evaluate: Health and User Content could become "Not linked" if `metadata.user_id` is dropped or
rotated daily *and* pseudonymization ships (counsel Q2). With a ZDR agreement plus no other
retention they may become "Not collected".

### 10.2 PrivacyInfo.xcprivacy (`expo.ios.privacyManifests`)

Expo's config plugin merges `NSPrivacyAccessedAPITypes`, `NSPrivacyCollectedDataTypes`,
`NSPrivacyTracking` and `NSPrivacyTrackingDomains` into the app manifest [V, `expo/expo` main
`packages/@expo/config-plugins/src/ios/PrivacyInfo.ts`; SDK 58 parity UNVERIFIED]. Apple doesn't
always parse static-pod manifests, so we copy the dependency reasons into app config [V, Expo
guide].

```jsonc
"privacyManifests": {
  "NSPrivacyTracking": false,
  "NSPrivacyTrackingDomains": [],
  "NSPrivacyCollectedDataTypes": [
    { "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeHealth",           "NSPrivacyCollectedDataTypeLinked": true, "NSPrivacyCollectedDataTypeTracking": false, "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurposeAppFunctionality"] },
    { "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeOtherUserContent", "NSPrivacyCollectedDataTypeLinked": true, "NSPrivacyCollectedDataTypeTracking": false, "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurposeAppFunctionality"] },
    { "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeDeviceID",         "NSPrivacyCollectedDataTypeLinked": true, "NSPrivacyCollectedDataTypeTracking": false, "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurposeAppFunctionality"] },
    { "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeUserID",           "NSPrivacyCollectedDataTypeLinked": true, "NSPrivacyCollectedDataTypeTracking": false, "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurposeAppFunctionality"] },
    { "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypePurchaseHistory",  "NSPrivacyCollectedDataTypeLinked": true, "NSPrivacyCollectedDataTypeTracking": false, "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurposeAppFunctionality"] }
  ],
  "NSPrivacyAccessedAPITypes": [
    // Copy from each pod's PrivacyInfo.xcprivacy via store-check.ts; expected set:
    { "NSPrivacyAccessedAPIType": "NSPrivacyAccessedAPICategoryUserDefaults",     "NSPrivacyAccessedAPITypeReasons": ["CA92.1", "1C8F.1"] }, // app-only; App Group for the widget snapshot
    { "NSPrivacyAccessedAPIType": "NSPrivacyAccessedAPICategoryFileTimestamp",    "NSPrivacyAccessedAPITypeReasons": ["C617.1", "3B52.1"] }, // container files; user-picked Keepsake import
    { "NSPrivacyAccessedAPIType": "NSPrivacyAccessedAPICategorySystemBootTime",   "NSPrivacyAccessedAPITypeReasons": ["35F9.1"] },          // elapsed time (disclosure timer)
    { "NSPrivacyAccessedAPIType": "NSPrivacyAccessedAPICategoryDiskSpace",        "NSPrivacyAccessedAPITypeReasons": ["E174.1"] }           // check space before export/snapshot
  ]
}
```

Reason-code meanings were checked against Apple's `NSPrivacyAccessedAPITypeReasons` page [V]:
CA92.1 = user defaults only the app can read; 1C8F.1 = user defaults shared through the same App
Group; C617.1 = file metadata inside the app or App Group container; 3B52.1 = file metadata the
user explicitly granted access to; 35F9.1 = boot time used to measure elapsed time; E174.1 =
checking that there is enough disk space to write files. The final list is whatever
`store-check.ts` aggregates from the dependencies; the set above is what we expect.

### 10.3 Google Play Data safety (category names per Play help [V])

- Does the app collect or share required user data types? **Yes.** Encrypted in transit: **Yes.**
  Users can request deletion: **Yes** (in-app Erase; the rights page covers reports). Independent
  security review: No.

| Play category → type | Collected | Shared | Ephemeral | Required/Optional | Purposes |
|---|---|---|---|---|---|
| Health and fitness → Health info | Yes | No (service provider) | No | **Optional** | App functionality |
| Messages → Other in-app messages | Yes | No | No | Optional | App functionality |
| App activity → Other user-generated content (notes in context, reports) | Yes | No | No | Optional | App functionality |
| Photos and videos → Photos (when image sending ships) | Yes | No | No | Optional | App functionality |
| Device or other IDs (install token, `household_id`, Expo update client id) | Yes | No | No | Optional for the install token and `household_id` (D8; only at first cloud call or purchase); the update client id is sent by every install after S2 (counsel to confirm the Required/Optional answer) | App functionality; Fraud prevention, security, and compliance |
| Financial info → Purchase history | Yes | No | No | Optional | App functionality |
| App info and performance → Crash logs, Diagnostics | Yes (opt-in) | No | No | Optional | Analytics |

- "Shared = No" relies on Play's exclusion for service providers that process on our behalf [V].
  Anthropic, Cloudflare, RevenueCat and Sentry are processors under their DPAs.
- On-device-only processing (C1 local health logs) is out of Data safety scope [V]. So is an
  end-to-end-encrypted backup that nobody else holds keys for [V]. Android Auto Backup with
  `disableIfNoEncryptionCapabilities="true"` qualifies.
- Also file: the Health apps declaration (required of every app [V]); a public privacy policy URL
  that is non-geofenced and not a PDF [V]; and the store description disclaimer: "Slowglass is not
  a medical device and does not diagnose, treat, cure, or prevent any condition. Always consult a
  healthcare professional for medical advice." [V requirement].
- Both stores' descriptions: "Hollis is an AI, not a person. Companion chatbots may not be
  suitable for some minors." [S, CA §22604 "any other format"].

## 11. Correctness properties (each one is ≥ 1 `test.prop`)

- P1 (SG-CNS-001, SG-LED-003): for every action sequence `s` with no `grant(ai.cloud, r)`, the mocked transport (including `expo-updates` and RevenueCat) records 0 content requests and 0 relay install-id requests.
- P1-bis (SG-CNS-001 exceptions): with C2 declined, the only egress is a user-confirmed report body, a `{day, count}` tally body, and, after S2, the update check.
- P2 (SG-LED-006, D2): for every consent set C and route config R, every cloud recipient in `fallbackChain(R, C)` has `state = granted` in C.
- P3 (SG-LED-004): for every ledger L and recipient change Δ (legalName, retentionDays, location or trainsOn), `state(key) = stale` for every previously granted key of that recipient.
- P4 (SG-AID-002/003): for every message timeline over 10 h with an injected clock, including clock jumps, the maximum gap between disclosure cards during an active session is ≤ 3 h.
- P5 (SG-CNS-007): for every candidate set and granted mask, no context item whose category is not granted appears in the encoded request.
- P6 (SG-ERS-001/005): for every injected failure at step k, after `eraseAll` the database cannot be opened with any key the app still holds.
- P7 (SG-RPT-002/004): for every report draft, `sentBody === previewBody` (byte equality) and `sentBody` contains no install token or `household_id`.
- P8 (ledger fold): fold(events) equals the naive "latest event per key" oracle for every event sequence (differential).
- P9 (SG-AGE-002): for every age-API outcome in {iOS<26, NOT_SHARED, VERIFICATION_REQUIRED, null, reject, lowerBound null}, the result is `dob-required`, never `adult`.
- P10 (SG-CRS-001): for every combination of consent, age, entitlement, network and relay state, `crisisCard.reachable === true`.

## 12. Acceptance (tests and evals; IDs are cited in titles for `spec-trace`)

| Gate | Kind | Covers |
|---|---|---|
| `privacy-canary` | Maestro + unit | A unique string never appears in telemetry, crash payloads, notification text, tallies, relay logs or reports (unless it was the reported message itself) |
| `no-send-before-consent` | Maestro, Android emulator, relay, Expo updates and RevenueCat mocked | SG-CNS-001, P1, P1-bis |
| `decline-path` | Maestro | SG-CNS-008/009/013, SG-CRS-001 |
| `degraded-shows-988` | Maestro, relay mocked to 1027 and L3, implicit-ideation fixture | SG-CRS-008/009 |
| `sentry-envelope.e2e` | Local DSN mock, forced JS and native crash | SG-TEL-003/006 |
| `android-backup-empty` | Fresh install, no consent, `bmgr backupnow` | SG-BAK-004 |
| `age-fp.eval` | promptfoo, adult parent/teacher conversations | SG-AGE-007/011 (FP < 0.5%) |
| `consent-ledger.prop` | Vitest + fast-check (`fc.commands` model run) | SG-LED-*, P2, P3, P8 |
| `disclosure-timer.prop` | Vitest | P4 |
| `age-gate.matrix` | Unit (`setFakeAgeSignals` on Android debug [V]) + manual iOS 18/26 device pass | SG-AGE-*, P9 |
| `erase-e2e` | Maestro + native file assertions | SG-ERS-*, P6 |
| `export-stream.bench` | Reassure/bench at 100k rows | SG-EXP-001 memory bound |
| `report-path` | Snapshot + Worker test with injected clock (90-day purge) | SG-RPT-*, P7 |
| `store-check` | Node script in CI | SG-LBL-*, SG-POL-002/003 |
| `crisis-outside-boundary` | Maestro forced crash | SG-CRS-001 |
| `pseudonymize.eval` | promptfoo persona/memory/anti-repetition, < 1 pt regression | `prv_pseudonymize_v1` |
| `consent-copy.lint` | Script | Notice hash stamped; no vendor literal outside config |

## 13. Ownership and frozen-file proposals

- **O:** `packages/contracts/src/privacy/*`, the `ConsentToken` brand, `app.config` changes (age
  entitlement `com.apple.developer.declared-age-range` [V], `privacyManifests`, Android
  `dataExtractionRules`/`fullBackupContent`, App Group), and the dependency-cruiser rules.
- **W2:** tables in §6.2 and migrations; backup targets and the erase tombstone. **W3:** gate in the router, fallback filter, category
  filter, pseudonymizer, relay output-side safety check. **W4:** S0–S5 (incl. S4b), the Drawer, report sheet, export/erase UI. **W5:** relay
  `POST /v1/forget-device`, `POST /v1/reports`, `POST /v1/reports/delete`, `POST /v1/tally` (anonymous proof), RevenueCat delete with the scoped key.
  **W6:** consent ledger logic and `ConsentToken` minting in `packages/privacy`, `inventory.yaml` (incl. `relay.installRetentionDays`), `store-check.ts`, policies in `apps/web`, store forms, triage runbook.
- **Spec-lint conversion (W6, before `spec-lint` is enforced on Dec 18):** split this file into `docs/specs/014-privacy/{spec.md,design.md,tasks.md}` (it exceeds 250 lines) and finish rewriting any remaining subjects to "The app/relay … shall".

## 14. Rollout

Ship everything above in v1, with two exceptions that stay behind flags: pseudonymization (needs the
eval gate) and the iCloud Drive automatic target (needs counsel). The first closed-test build
already carries S1–S4, Erase and Report, because Play testers' data is real data.

## 15. Open questions for counsel or spikes

1. Is a local-only consent ledger enough to *demonstrate* consent (MHMDA; GDPR Art. 7(1))?
2. Apple "Linked" status if we drop or rotate `metadata.user_id` and pseudonymize.
3. Does an encrypted snapshot in the app's iCloud Drive container breach 5.1.3(ii)? (D4 flag.)
4. Is Cloudflare's in-memory transit a "share" under MHMDA, or covered as a processor? Is a self-serve Cloudflare DPA in place on the free plan?
5. Legal basis for sending the crisis tally when C2 is declined (D7). SB 243 §22603 report format.
6. CMIA §56.06 "deemed provider" exposure for a GLP-1 shot log.
7. Whether AB 1043/SB 1119 require re-requesting the age signal on every launch, or only at download and first launch (SG-AGE-006 assumes at most once per 24 h). Spike: does iOS re-prompt on repeat calls (the OS "may cache" responses [V])?
8. Whether Apple accepts "strike topic / rest thread / reset persona" in place of "block abusive users" (1.2).
9. RevenueCat customer-delete endpoint path for 2026 (UNVERIFIED).
10. NY Health Information Privacy Act status (vetoed Dec 2025; reintroduced 2026; UNVERIFIED whether signed).
11. Whether `metadata.user_id` should be sent at all, given its label cost (now rotated daily).
12. Whether the anonymous one-shot proof for reports and tallies, and the "device-reported" label on the SB 243 figure, are acceptable.
13. Whether Expo's update client id, sent by every install after S2, is "Required" on Play Data safety.
14. Whether `web_search` queries (errand route) need their own policy row for the provider's search sub-processor.

## 16. Sources

Read 2026-12-06 [V]:
- Apple App Review Guidelines 5.1.1, 5.1.2(i), 5.1.3(ii), 1.2: https://developer.apple.com/app-store/review/guidelines/
- Apple App Privacy Details (collect, optional disclosure, data types, purposes): https://developer.apple.com/app-store/app-privacy-details/
- Apple required-reason codes: https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitypereasons
- Apple collected-data-type keys: https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacycollecteddatatypes/nsprivacycollecteddatatype
- Expo AgeRange: https://docs.expo.dev/versions/latest/sdk/age-range/
- Expo privacy manifests guide: https://docs.expo.dev/guides/apple-privacy/ and plugin source https://github.com/expo/expo/blob/main/packages/%40expo/config-plugins/src/ios/PrivacyInfo.ts
- Google Play Data safety help: https://support.google.com/googleplay/android-developer/answer/10787469
- Anthropic Privacy Center, commercial retention: https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
- Anthropic API data retention: https://platform.claude.com/docs/en/build-with-claude/api-and-data-retention

Read 2026-12-06 by the privacy-compliance research (see `docs/research/06-raw-privacy-compliance.md` §12):
- Washington MHMDA RCW 19.373, Play User Data, AI-Generated Content and Health apps policies [V].
- CA SB 243, AB 1043, SB 1119, NY GBL §1702 [S].

Design inputs: `docs/research/06-raw-privacy-compliance.md`, `06-raw-backup-sync.md`,
`06-raw-local-storage.md`, `06-raw-model-agnostic.md`, `06-raw-relay-scale.md`,
`06-raw-eng-standards.md`, `06-raw-spec-dsa.md`.
