## speed
# Delivery review: fastest path to production on both stores

**Bottom line:** the plan's engineering is sound, but its schedule is set by the wrong things. The real critical path is **(1) Google's personal-account rule (12 testers opted in for 14 days, then a production-access review), (2) whether native code is frozen early enough to get through Apple's first review before the holidays, and (3) the pending concept and character art.** The code itself is not the long pole if parallel sessions are fanned out correctly. Realistic targets are **iOS live about Tue Jan 5, 2027** and **Android live about Tue Jan 12, 2027**, with Jan 19 as the buffer. Launching in early January also catches the New Year weight-loss peak for a GLP-1 audience, which is a real commercial reason to keep these dates.

Store rules below are from memory up to mid-2026. Re-check them in Play Console and App Store Connect on day 0, especially the 12x14 rule, the Play Age Signals status and Apple's age-rating questionnaire.

---

## 1. Critical path (today is Sun Dec 6, 2026)

| # | Chain | Earliest done | Notes |
|---|---|---|---|
| **A** | Play personal account → ID + device verification (1–3d) → store listing + policy forms → first AAB on closed track → closed-track review (hours to days for a new account) → **12 testers opted in** → **14 continuous days** → production-access application (up to ~7d, slower over holidays) → production release review (1–7d) | **~Jan 8–12** | **This is the launch-gating chain.** If production access is rejected (common when testers don't engage), testing must continue, usually about +14d, landing late January. |
| **B** | Apple individual enrollment (enroll in the Apple Developer iPhone app, often hours to 48h) → Paid Apps Agreement + bank + tax → IAP products → TestFlight external (Beta App Review ~1d) → **App Review of v1.0 with its first subscription** | **~Dec 23 if submitted ~Dec 18–21** | Expect 1–2 rejections: AI companion + subscriptions + health-adjacent content = 3.1.2, 5.1.1, 5.1.2(i), 1.4.1, 2.1. Every rejection loop costs 1–3 days, more over Dec 23–27. |
| **C** | Concept decision → name + trademark knockout → character design → **Rive rig** → integration | **~Dec 28 at the earliest** | The character is the premium-feel long pole. Its quality from Claude plus the Rive MCP is unproven, so commission a Rive animator on day 0 and have Claude build a placeholder rig. |
| **D** | Anthropic API org → prepay → rate-limit tier climbs with spend and time | Days to weeks | Low starting tiers would throttle launch-day traffic. Create the org and prepay on day 0. |
| E | LLC + EIN + D-U-N-S (org accounts) | Mid/late January (holidays, D&B queue) | **Not on the critical path, so don't block on it.** Ship on personal accounts; transferring apps later is supported by both stores (confirm the current transfer criteria). |

**Key derived rule: freeze the native dependency set by about Mon Dec 14.** Every native module (Rive, RevenueCat, MMKV, Skia, Reanimated, notifications, Sentry, PostHog, apple-auth, age-range APIs) must be in the binary Apple reviews and in the closed-test AAB. After that, polish, copy, prompts, paywall layout and wardrobe content ship through EAS Update, or as remotely loaded `.riv` files and config, with no new store review. This is what collapses the schedule.

---

## 2. Day 0 (today): items only the user can do, ordered by lead time

1. **Google Play personal account ($25)**: start ID verification and Android device verification now. Also start the **payments/merchant profile** (bank verification takes days). Check whether a monetizing account displays a public address; if it does, use a virtual business address.
2. **Apple Developer individual ($99)** through the Apple Developer app on the iPhone. Then the Paid Apps Agreement, banking, tax (W-9) and Small Business Program enrollment. RevenueCat sandbox products don't work until the agreement is active.
3. **Recruit 20–25 Android testers**, not 12, through a Google Group opt-in link. If anyone drops out, the 12-tester count can break. Real GLP-1 users are best because Google asks about engagement and feedback. Tester-swap communities with zero engagement are a top cause of rejection.
4. **Concept decision, timeboxed to 24h.** Pick a name, run a USPTO knockout search, and choose a **permanent, concept-neutral bundle ID / package name** (e.g. `com.jcmazza.<codename>`). Both are irreversible. Reserve the name in App Store Connect.
5. **Domain + support email + static site** (Vercel or GitHub Pages) with privacy policy, terms/EULA, support page, **web account deletion page**, **WA MHMDA Consumer Health Data Privacy Policy** (linked from the homepage), and the SB 243 crisis-protocol disclosure. Play requires a privacy policy URL before *any* track goes live.
6. **Commission the character artist + Rive animator** (2–3 week turnaround) once the concept lands. Give them a brief built from the Figma direction.
7. **Anthropic org + prepay**, then **Supabase Pro** for prod (no pausing, backups), **EAS paid plan** (priority iOS build queue matters a lot when there's no Mac), and a Firebase project for FCM. Create the APNs key once Apple is active.
8. **Windows prep (admin/reboot):** Docker Desktop + WSL2, enable long paths (registry + `git config core.longpaths true`), and enable Developer Mode on the iPhone.
9. **LLC decision:** form one in parallel (liability for an AI + health-data product is real) but don't gate launch on it. Flag: Apple guideline 5.1.1(ix) can reject *healthcare* apps from individual developers. Position v1 as a **wellness companion with a shot/routine log, not a medical app**. No dosing advice and no therapy claims (Illinois/Nevada-type laws, Utah's mental-health-chatbot law). If the concept moves deep into health, an org account becomes necessary.

---

## 3. Calendar

| Date | Engineering (parallel sessions) | External / user |
|---|---|---|
| **Sun Dec 6 (D0)** | Wave 0: scaffold, CI, contracts v0, `LLM_MODE=fixture`, EAS profiles, identifiers | Accounts, testers, domain, concept timebox |
| **Tue Dec 8** | First AAB that already includes `react-native-purchases`. Play won't let you create subscription products until a build with the BILLING permission is uploaded. | Play listing placeholders + all App content forms (data safety, health apps declaration, AI-generated content, IARC 18+, target audience 18+) |
| **Thu Dec 10** | **Closed-test build #1 = real streaming chat + memory v0** (not a hello-world) | Testers opt in → **14-day clock starts** |
| **Mon Dec 14** | **Native dependency freeze.** Closed-test build #2. Dev builds on iPhone (`eas device:create`). | Apple active, IAP products created |
| Dec 14–18 | Paywall, entitlements, deletion, report-message, safety, onboarding, shot log, customization v1 | TestFlight external beta |
| **Fri Dec 18–Mon Dec 21** | **iOS review candidate** submitted with manual release + first subscription; closed-test build #3 | Apple review before the holiday slowdown |
| Dec 22–Jan 3 | Polish via OTA: eval thresholds, Maestro green, final Rive drop-in, store screenshots | Answer Apple rejections fast. Log "changes based on tester feedback" for Google's questionnaire. |
| **~Dec 24–26** | | **Apply for Play production access** |
| **~Jan 5** | | **iOS release (US only)** |
| **~Jan 8–12** | | **Android production review → release** |

Don't hold iOS back for Android. Staggering by about a week costs nothing and halves the risk.

---

## 4. Parallel Claude Code sessions: how to fan out without making things worse

**Wave 0 (1 session, ~half a day, blocking):** monorepo, CLAUDE.md (DoD, commands, port map), contracts v0 (zod), fixture LLM, Supabase init, `pnpm verify`, CI required checks, EAS config. **Nothing fans out until this merges.** Contracts-first is what lets the other lanes avoid conflicts.

**Wave 1 (D1–D7, 5 lanes, each in its own git worktree, branch and PR):**

| Lane | Scope | Depends on |
|---|---|---|
| A Backend | migrations, RLS + pgTAP, `chat` SSE edge fn, `memory-extract`, `llm_usage` | contracts |
| B Brain + evals | companion-brain, safety router/crisis classifier, persona v0, promptfoo + gate | contracts, fixture |
| C Mobile core | router, onboarding (XState), age gate, consent/AI disclosure, chat UI against the fixture | contracts |
| D Design | Figma direction, tokens, motion/haptics spec, placeholder Rive, dev-only component gallery | concept |
| E Release ops | website/legal drafts, store listings, Play forms, privacy labels, `eas submit` config, review notes, tester comms | concept (name) |

**Wave 2 (D7–D14):** F RevenueCat + paywall + webhook; G shot log + open-loop check-ins + push; H customization v1 + Rive data binding; I account deletion (in-app + web + Apple token revoke) + report-message; J Maestro flows + eval CI gates.

**Wave 3 (D14+):** hardening, polish and review-response lanes. One **integrator session** owns `main`, rebases, and runs `pnpm verify` + Maestro.

Windows/parallelism gotchas the plan doesn't cover:
- **Port collisions.** Supabase local uses fixed ports and Metro defaults to 8081. Run **only lane A with Docker Supabase**; the others use hosted dev or MSW fixtures. Assign Metro ports per worktree in CLAUDE.md. There is one Android emulator, so give it to one E2E lane.
- **Human review is the throughput cap.** Auto-merge on green for low-risk lanes (ops, tokens, tests). Human review only for prompts/safety, paywall copy, migrations and the native-dependency list.
- **Usage limits:** 5+ concurrent sessions will exhaust quota quickly. Put lanes D/E/J on cheaper models and keep the plan's Fable 5.2 fallback.
- **EAS concurrency:** batch native builds (about 3 per week, timed to the closed-test drops) and use EAS Update for everything else. **Cut per-PR preview builds** and use Update channels instead.
- **Expo SDK 58 / RN 0.88:** before freezing, confirm that Rive, RevenueCat, MMKV and Skia support that exact SDK. If any lags, drop one SDK version. Never upgrade during the launch window. If Metro chokes on pnpm symlinks on Windows, use `node-linker=hoisted`.

---

## 5. What can be stubbed (safe, invisible to users and reviewers)

- `LLM_MODE=fixture` for E2E and previews; RevenueCat **Test Store** until Apple and Play products exist.
- A placeholder character (Skia blob or simple Rive) until the commissioned rig arrives. It ships later as a remote `.riv` asset, with no review.
- Supabase **dev + prod only** (drop staging; local Docker plus hosted dev cover it).
- **90-day transcript purge job**: state the policy now; no data turns 90 days old until about March. Ship it in v1.1.
- SB 243 annual reporting (first report due mid-2027): document only.
- Persona and onboarding copy: placeholders until the concept lands. Prompts and copy are OTA-able.

**Never stub anything a reviewer can see.** No "coming soon" voice or video buttons (rejection risk under 2.1/2.3, and it reads as cheap). Paywall, restore, deletion, report, the crisis card and disclosures must all be real in the review build. Provide review notes plus a path to reach every feature (anonymous auth means no demo credentials are needed).

---

## 6. Cut from v1 (no hit to quality or premium feel)

| Cut / defer | Why safe |
|---|---|
| Voice, video, widgets, sharing | Already in v1.1/v1.2. Keep them entirely out of the UI. |
| Batch API nightly consolidation + Opus nightly jobs | Per-session extraction is enough at launch volume. Add once there are users. |
| Anti-repetition *regenerate loop* | Inject the recent-questions ledger into the prompt and measure it in evals. A regenerate loop adds latency, which hurts premium feel more than an occasional repeat. |
| LLM-drafted proactive messages via cron | v1: open-loop check-ins scheduled at extraction time, templated plus a short model touch, 1–2/day, quiet hours. |
| Wardrobe economy, currency, store | v1 customization = name, color, personality sliders, 6–10 items, 2–3 place themes, all **free or included in Premium**. This avoids Tolan's "devalued paid cosmetics" 1-star driver. |
| Storybook RN | Use a dev-only gallery route. |
| Contract JSON-Schema breaking-change CI, OTA rollout gated on Sentry | A simple zod snapshot test plus a manual 10%→100% rollout is enough for v1. |
| Maestro ~10 flows → **5** | onboarding→chat, memory edit/delete, purchase/restore, crisis sheet, delete account |
| HealthKit / Health Connect, med-level curves, charts | Medical-claim and review risk. A shot log with dose/day/site/notes is the GLP-1 differentiator for v1. |
| iPad (`supportsTablet: false`), localization, EU/UK | US-only, English. This skips iPad screenshots and review, DSA trader public disclosure, GDPR and the EU AI Act for v1. |
| Email OTP auth | Anonymous-first, then "Save your companion" via Sign in with Apple (iOS) / Google (Android). No SMTP setup needed. |

**Do not cut (these drive premium feel and store approval):** streaming latency (first token under ~1.5s; Haiku plus 1h cache), the **user-visible memory notebook** (the moat), a crash-free cold start, typography/motion/haptics polish, an honest paywall placed *after* first value (not right after the emotional match, which is Tolan's #1 1-star driver), and the crisis card plus disclosures. Add an eval case so the model never gives dose-change advice.

---

## 7. Risks to the plan as written

1. **"M4 week 4 → submit" leaves Google gated until mid-January anyway.** Starting the closed test on D0–D4 with a real build is the single highest-leverage action. Fix: the plan currently says "start immediately" but doesn't say *what build*. It needs to be a functioning chat, with updates every 3–4 days.
2. **The concept is still pending** and blocks lanes D and E, the name and bundle ID, and onboarding. About 60% of the work is concept-agnostic (harness, backend, chat, memory, safety, monetization, deletion, release ops), so start that today and give the judge panel a hard 24h deadline.
3. **First Apple review is the riskiest single event.** Submit by Dec 18–21 so rejection loops land before Christmas, not in the dead week.
4. **The plan says the Google org route "skips 12x14 but needs D-U-N-S".** D-U-N-S over the holidays is slower than 12x14, so don't wait on it.
5. **Health positioning creates review exposure** (Apple 1.4.1 / 5.1.1(ix), Play health declaration, WA MHMDA). Wellness framing, an explicit health consent and a no-medical-advice eval gate are mandatory.
6. **Anthropic rate tier and cost:** set per-user daily caps that degrade gracefully (shorter replies), not silent cutoffs, which were a Tolan 1-star driver. Add a `llm_usage` alert before launch.

No files were written. The source plan is `C:\Users\jchri\.claude\plans\c-users-jchri-downloads-tolan-rebuilt-s-zippy-rain.md`.
