# 08 (raw) — Error UX and the Slowglass error-copy catalogue

Status: **raw research draft** (2026-12-06). Research topic: `error-ux`, founder requirement C ("friendly error messages"), with links to B (connectivity) and A (guardrails).
Owner of the eventual spec: W4 (screens, i18n `errors.*`), with W5 (paywall and limits copy), W2 (storage and backup states) and W3 (stream and continuation states). `packages/core/src/errors/policy.ts` is a frozen interface: every change to `userMessageKey` below is a **proposal to O**, not an edit.

**Evidence legend.**
- **[V]**: read directly from the source on 2026-12-06, by fetching the page with `curl` and stripping the HTML. WebFetch was broken in this session.
- **[V-ctx7]**: confirmed in Context7 docs.
- **[S]**: from a WebSearch summary only; the page itself was not read.
- **UNVERIFIED**: not checked.

Repo inputs read: `docs/PLAN.md`, `02-concept-slowglass.md`, `06-local-first-architecture.md` (§0, §3, §5), `docs/engineering/STANDARDS.md` §4 and §7, `docs/specs/privacy-and-consent.md` (SG-CRS), and `07-gamification-keeping.md` (banned lexicon).

---

## 0. TL;DR

1. **Every message has three parts, in this order:** what happened (plain), what it means for you (what is safe, what is paused), and what you can do (one or two specific actions). Hollis's flavour is an *optional extra clause*. It never replaces any of the three.
2. **There are three voice registers:**
   - **Plain:** the house voice, no character.
   - **Tinted:** one in-world clause, then the plain sentences.
   - **Hollis:** first person, only inside the Pane transcript.

   Plain is required for crisis, money, data at risk, keys and backups, consent and legal, OS permissions and security. It is also required in crisis-calm mode (SG-CRS-008), and for any error the user has already seen once this session.
3. **Honesty preconditions.** Copy may only claim "saved", "will send by itself", "nothing was lost", "you haven't been charged" or "back at 7:40" when the code *knows* it. Each such claim maps to a checkable condition (§2.6).
4. **The user's text is never lost.** The composer draft is persisted locally. A failed send becomes a queued letter in the transcript ("In the post"), and is never cleared or bounced back. Form inputs, such as the Spare Key, survive every error.
5. **Accessibility:**
   - Status is always text plus an icon, never colour alone.
   - Banners announce politely and never steal focus.
   - Blocking sheets move focus to the title.
   - Actionable notices never auto-dismiss.
   - Streaming text is announced once, when it completes.
   - Reference IDs are spelled out for screen readers.
6. **Support reference.** A short local reference (`Ref K7M-2QX`) sits behind "Details for support". It holds no content and no identifiers, and it matches the user's own "Share diagnostics" export. Nothing else technical is shown.
7. The **catalogue in §6** covers 58 states, from offline to an unknown error. **§7** maps every `AppError` code to an entry, and proposes finer `userMessageKey` splits to O.

---

## 1. What the guidance says (external sources)

### 1.1 Converging rules

| Rule | Source(s) | Slowglass application |
|---|---|---|
| Use plain, human-readable language. No jargon. Hide error codes, or show them only for diagnostics. | NN/g [V]; GOV.UK bans "form post error", "unspecified error" and "error 0x…" [V]; Google tech-writing course: "aim at the target audience" [S] | No codes, no "server/relay/API/model/token/timeout" in UI copy (§2.5). The only technical artefact is the reference ID, kept behind a disclosure. |
| Describe the specific problem. Generic "An error occurred" is not acceptable. | NN/g [V]; GOV.UK "Be specific" [V]; Apple HIG: avoid titles like "Error" or "Error 329347 occurred" [V]; Microsoft Win32: a separate message for each known cause [S] | One catalogue entry per cause we can detect. The generic entry (UNK-03) is the only fallback, and it still says what is safe and what to do. |
| Offer constructive next steps. | NN/g [V]; GOV.UK: "Describe what has happened and tell them how to fix it" [V]; Google: "Explain how to fix the problem" [S] | Every entry has 0–2 actions. Zero only when nothing is needed (auto-recovery). |
| Don't blame the user. Avoid "invalid", "illegal", "incorrect", "you forgot", "forbidden". | NN/g [V]; GOV.UK [V]; Microsoft Manual of Style: third person avoids blaming [S] | "That Spare Key doesn't match this Keepsake", not "Invalid key". Never "you're offline" as a reproach (the subject is the phone or the connection). |
| Preserve the user's input. | NN/g: "Preserve the user's input" [V]; GOV.UK (Jan 2024): keep entered information after a validation error, and store previously entered answers so a journey can resume when the service is back [V] | Composer draft persistence, queued letters, form fields kept (§3). |
| Match the surface to severity. Modals only for blocking errors. | NN/g: toasts and banners for minor issues, modals for severe ones [V]; Apple HIG: "Use alerts sparingly", and don't show an alert at launch for "no network connection"; prefer cached data plus a non-intrusive label [V]; M1/M2 Material: snackbars for peripheral, transient errors, with at most one action, and not for critical or persistent ones [S] | Offline is a persistent banner, never an alert. Alerts only for destructive or irreversible decisions (Start a new notebook, Erase). Full screens only when the app cannot do its core job (key missing). |
| Don't show errors early. | NN/g: premature errors are "a hostile pattern" [V] | Debounce connectivity banners (§2.7). No validation errors while the user is still typing the Spare Key. |
| Never rely on colour (or animation) alone. | NN/g [V]; WCAG 2.2 SC 1.4.1 Use of Color [V]; 3.3.1 Error Identification: "the error must be indicated in text" [V] | Icon plus text label plus shape for every state (§4). |
| Avoid humour in errors, because it goes stale on repeat. The exception is "novelty" in dire, rare outages, and only when input isn't at risk. | NN/g [V]; GOV.UK bans "oops" [V]; Mailchimp: "always more important to be clear than entertaining … If you're unsure, keep a straight face" [V] | Hollis flavour shows at most once per error type per session (§2.3). Never in serious contexts. NN/g's novelty exception fits the *dozing card* (a long, rare, total outage) and nothing else. |
| Button labels name the result. Use "Cancel" for cancelling. Avoid "OK" except in purely informational alerts. | Apple HIG [V] | Use "Try Again", "Open Settings", "Restore from Keepsake", "Start a New Notebook". Use "OK" only for purely informational alerts (rare). |
| Use the destructive style only for actions the user didn't deliberately choose, and always give a Cancel. | Apple HIG [V] | "Start a New Notebook" in STO-02 is destructive-styled, with Cancel. |
| Status messages must reach screen readers without moving focus. | WCAG 2.2 SC 4.1.3 Status Messages [V]; M3 snackbar: announce the message, don't move focus, don't trap focus (quoted second-hand) [S] | `accessibilityLiveRegion="polite"` on Android, `announceForAccessibility` on iOS. Details in §4. |
| Track how often errors are seen. | GOV.UK "Track errors" [V] | Content-free counters by catalogue ID only, behind telemetry consent (D6). Before consent, ring buffer only. |

### 1.2 Where the sources disagree, and what we pick

| Question | Positions | Slowglass decision |
|---|---|---|
| **"Sorry"** | GOV.UK input errors: don't say "sorry", it "does not help fix the problem" [V]. But GOV.UK's own *service-problem* pages open with "Sorry, there is a problem with the service" [V]. Microsoft: say sorry only for serious problems (data lost, can't continue, must contact support, product failure) and only when it is the product's fault; don't apologise for things outside the product, like waiting for a network [S]. Google: "Don't be overly apologetic" [S]. | **Apologise only when it is our fault *and* it costs the user something**: notebook can't be opened, update didn't finish, Keepsake couldn't be made, purchase not applied, unknown crash. Use "We're sorry" in the plain register. Never apologise for the user's connection. Hollis never grovels. |
| **"Oops" / "Hmm"** | GOV.UK bans "oops" [V]. Microsoft suggests "Oops/Hmm" for problems outside the product [S]. | **Banned.** Hollis is deadpan, and "oops" is a register he doesn't have. |
| **Mascot speaking in errors** | Mailchimp: Freddie "does not talk. Don't write in his voice" [V]. NN/g: novelty can salvage total failure [V]. | Slowglass is character-led, so Hollis *does* speak, but only in the Pane, and only for transport states (letters, post, ink). Everywhere else is house voice. This is the main design choice of this doc (§2.2). |
| **"Please"** | GOV.UK bans it ("implies a choice") [V]. The Microsoft MoS 3rd edition says avoid it, but current Microsoft examples use it [S]. | Avoid it in instructions. Hollis may say "please" in a social sense in the Pane, but not in an instruction. |

### 1.3 Crisis and safe messaging (applies to every degraded surface)

- Action Alliance *Framework for Successful Messaging*: avoid sensational content and method detail. Promote a positive narrative with "action steps, how to access resources". A 2026 toolkit adds: give a clear call to action [S] ([framework](https://suicidepreventionmessaging.org/framework), [988 messaging](https://suicidepreventionmessaging.org/988messaging)).
- I found no chatbot-specific tone guidance from the Action Alliance [S]. Research on mental-health chatbots scores responses partly on whether they *efficiently offer situation-specific resources such as 988* ([arXiv 2408.04650](https://arxiv.org/pdf/2408.04650)) [S].
- **Consequence for us:**
  - Error copy near a crisis never jokes, never personifies the outage and never makes the user wait to see help.
  - The crisis resources are actions (call, text), not prose.
  - SG-CRS-008 already fixes the plain line: *"If you're struggling right now, call or text 988 or text HOME to 741741."* This doc reuses that string verbatim (`safety.degradedLine`) and does not reword it.

---

## 2. Slowglass error-copy rules (proposal for the W4 copy spec)

### 2.1 Message anatomy

```
[icon + short title]          ≤ 40 chars; sentence case; says what happened, from the user's side
[body]                        ≤ 2 sentences, ≤ 160 chars: what is safe/paused + what happens next
[flavour]                     optional, tinted register only, ≤ 60 chars, one clause, never the only info
[primary action] [secondary]  verbs that name the result; 0–2 actions
[Details for support ▸]       only where §5 says so; reveals "Ref K7M-2QX  [Copy]"
[crisis line]                 SG-CRS-008 string, on every degraded turn surface (§2.4)
```

- **Order.** Plain facts first, then flavour. Screen readers read the plain title and body *before* the flavour (§4). If the copy is cut for length, cut the flavour first.
- **Subjects.** Use the phone ("This phone isn't connected"), the connection, the service, Hollis, or Slowglass. Never make "you" the subject of a failure. Use "you" for what is safe or what you can do: "Your letter is saved."
- **Readability.** Proposed target: Flesch–Kincaid grade ≤ 7 for body text, checked in copy lint. The tool choice is UNVERIFIED. GOV.UK: "Read the message out loud to see if it sounds like something you would say" [V].

### 2.2 Registers

| Register | Who speaks | Where allowed | Example |
|---|---|---|---|
| **Plain** | The house (impersonal, or "Slowglass", or "we" in apologies) | Everywhere. **Required** in the contexts in §2.3. | "Slowglass can't open your notebook on this phone." |
| **Tinted** | The house, with one in-world clause | Banners and cards about chat transport, limits and the outbox | "The post hasn't come. This phone isn't connected to the internet. Hollis will write back when it is." |
| **Hollis** | Hollis, first person, in the transcript | Only inside the Pane (and Sunday Letter or doormat cards), and only for: continuations, refusals, "I don't know", errand outcomes and the tombstone affirmation | "That's one for your prescriber. Shall I add it to your Visit Brief?" |

**Hollis-voice constraints** (these extend the persona card):
- He never claims feelings about the failure ("I'm so sad I couldn't reply").
- He never blames or guilt-trips ("you left me", "I was waiting"; the 07 lexicon bans "waiting", "needs you", "miss you" and "lonely").
- He never jokes about health.
- He never presents an outage only as fiction. "Dozing in the sun" must sit next to the plain fact and time.
- No emoji.

**Rig state during errors:** neutral (reading, writing, looking up). Never distressed, sad or "sick", because the sad-mascot pattern is guilt by another route.

### 2.3 When NOT to use character voice (normative proposal)

The plain register is required in all of these cases:
1. **Crisis.** The crisis card, any surface showing crisis resources, and the whole app while the crisis flag is active (72 h, SG-CRS-004) or in **crisis-calm mode** (L0 matched in the last 10 turns, SG-CRS-008). In crisis-calm mode, tinted entries drop their flavour clause.
2. **Money.** Paywall errors, purchase pending/failed/restored, membership moved, cancel. Hollis never sells (pledge), so he also doesn't apologise for billing.
3. **Data at risk or possibly lost.** Notebook key missing or unreadable, migration, restore, Keepsake creation, export, erase, disk full.
4. **Consent, legal, age gate, AI disclosure.**
5. **OS permissions and security.** Notifications, calendar, exact alarms, attestation. OS dialogs are plain, and our pre- and post-copy should match them.
6. **Repeats.** The second time the same catalogue ID appears in one app session, it is shown without flavour (NN/g: humour goes stale [V]).
7. **Screen-reader primary label.** The accessible label is plain title plus body. The flavour is appended after, or omitted when the screen reader is on, depending on founder preference (§10).
8. **Notifications and lock screen.** Push and local notification text stays content-free anyway (privacy spec). Error-related notifications are plain.

The tinted or Hollis register is **allowed** for:
- offline, slow, stream dropped, relay down, overloaded;
- the outbox states;
- the ink-well soft landing and the L2 dozing card;
- Letters mode;
- refusals and "I don't know" in the Pane;
- errand outcomes in the Pane;
- forget (tombstone) confirmations;
- success confirmations (restored, back online).

### 2.4 Crisis line placement

- `safety.degradedLine` (the SG-CRS-008 string) appears on **every degraded or unavailable turn surface**. That covers every NET, CHAT, SRV and LIM entry below. It is rendered as text plus two inline actions, **Call or text 988** (`tel:988` / `sms:988`) and **Text 741741** (`sms:741741&body=HOME`). The `sms:` body syntax differs by platform; UNVERIFIED, W4 to test.
- In crisis-calm mode the line moves **above** the title, the actions become full-width buttons, and any flavour disappears.
- The line is never hidden behind "Details" and never truncated.
- It is not shown on non-chat errors (purchase, export, permissions) unless crisis-calm is active. Showing it everywhere would teach users to ignore it.

### 2.5 Word list

**Banned in all error and status copy** (CI copy lint over `i18n/*/errors.json`, the paywall namespace and the authored line corpus; this extends 07's lint):
- **Technical:**
  - error (in titles), failed or failure (in titles), invalid, illegal, forbidden, denied (say "off"), corrupt or corrupted, fatal, crash, exception, unexpected error;
  - server, relay, API, endpoint, backend, model, LLM, AI provider (by name, except in consent copy), token, quota, rate limit, 429/500/529/1027 or any status number, timeout or timed out, request, sync, cache, attestation, integrity, database, SQL, cipher, encryption key (say "the key that unlocks your notebook"), stack.
- **Tone:** oops, uh-oh, whoops, yikes, hmm, unfortunately, please (in instructions), you must, you forgot, you need to, simply, just (as a minimiser), "something went wrong" (unless followed by what is safe and what to do).
- **The 07 lexicon:** streak, in a row, don't break, keep it going, you missed, miss you, waiting (about Hollis or the user), needs you, lonely, plus the paywall bans: lose, forget (in paywall), your progress, Hollis will miss.

**Preferred terms** (glossary for translators):

| Concept | Say | Don't say |
|---|---|---|
| Chat message from user | letter | message, prompt, request |
| Queued message | "in the post", "will send by itself" | pending, queued, retrying |
| Local DB | notebook | database, storage, data store |
| Backup file | Keepsake | backup, .sgk, snapshot |
| Recovery code | Spare Key | recovery key, BK, passphrase |
| OS settings | your phone's Settings | system preferences, OS |
| In-app settings | the label visible on screen (e.g. "the Brass Drawer") | — |
| Device | phone | device, install, client |
| Cloud AI outage | "the service Hollis uses to write" | AI, model, Claude, Anthropic (except consent and disclosure) |

### 2.6 Honesty preconditions (copy ↔ code contract)

A sentence that states a fact about the user's data or money may appear only if its precondition is true. This list is the test oracle for the catalogue.

| Claim in copy | Precondition the code must hold |
|---|---|
| "Your letter is saved." | The outbox row is committed (the transaction resolved) *before* the copy renders. |
| "…will send by itself" | The outbox lane is not blocked and `next_attempt_at` is scheduled. While the device is offline, the trigger is the reachability-restored event. |
| "It isn't your connection." | The reachability probe succeeded, or we received an HTTP response from our edge (5xx, 1027, or a typed `error` frame). |
| "back at {time}" | `retryAt` comes from a signed `quota` receipt, the L2 card, or `DomainError.retryAt`. Otherwise use "later today" or "soon", never a made-up time. |
| "Nothing was lost" / "Nothing has been changed" | The operation is atomic (migration in one transaction with a pre-migration snapshot; restore into a fresh DB plus atomic swap, per 06 §6). If the migration spec cannot guarantee this, the copy must change. |
| "You haven't been charged." | Only for `PURCHASE_CANCELLED_ERROR`, `PURCHASE_NOT_ALLOWED_ERROR` and `PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR` (RevenueCat codes 1, 3, 5 [V-ctx7]). Even for these, "no charge" is inferred, not documented (UNVERIFIED). For every other code, use the conditional wording in PAY-03. |
| "Membership is on." | The entitlement is active per CustomerInfo *and* (for chat) the relay token tier is Member. If they disagree, use PAY-05. |
| "Hollis was asked to forget that." | A tombstone exists for that (s, p, o) HMAC. |

### 2.7 Timing and surfaces

| Surface | Use for | Behaviour |
|---|---|---|
| **silent** | Auto-recovered or cancelled: retries before the first byte, token refresh, attestation fallback to probation, `Busy`, `DeviceLocked` in the background, purchase cancelled by the user | Logged to the ring buffer only. Never a toast. |
| **inline status** (under a letter or field) | Outbox states, slow reply, field-level problems (Spare Key) | Text plus icon. Live region polite. |
| **banner** (top of the Pane or Bench, persistent, non-modal) | Offline, captive portal, relay down, L3 | Shown after debounce (below). Dismissible on the Bench only; persistent in the Pane while it applies. |
| **card in transcript** | L2 dozing, ink-well soft landing, refusal, continuation notes | Part of the correspondence; scrolls with it. |
| **sheet** (bottom, blocking that task) | Purchase states, permission explainers, export, Keepsake | Focus moves to the sheet title. |
| **alert** (system) | Destructive confirmations only | Apple HIG button rules [V]. |
| **screen** | Notebook can't open, update required, root boundary | Crisis entry point always visible (outside every boundary, STANDARDS §7). |

**Debounce proposals** (W3/W4 should align these with the connectivity spec):
- Airplane mode, or `isConnected === false`: show the offline banner after **1.5 s**. Network switches (Wi-Fi to cellular) often blip under 1 s, and NN/g warns against premature errors.
- `isConnected === true && isInternetReachable === false`: show NET-02 only after the app's own probe fails twice.
  - NetInfo's default reachability URL is `https://clients3.google.com/generate_204` [V-ctx7]. That sends a request to Google. Configure `reachabilityUrl` to a static asset on our own relay domain (static assets are free and need no Worker [V via 06 §5]), with `reachabilityTest` matching it. Privacy note for W6.
  - `isInternetReachable` is `null` when the state is unknown [V-ctx7]. Treat `null` as "unknown, no banner", not as offline.
- Slow reply: "Still on its way" after **8 s** with no first token. "Send later instead" appears after **20 s**. This is safe because `clientTurnId` is idempotent (06 §5.1).
- Recovery: hide the banner on the first successful probe, and announce "Back online" once (polite).

---

## 3. Never lose what the user typed

1. **Composer draft.** Persist the text field to the local DB (`draft` row per conversation). Debounce at 300 ms, and also save on `AppState` → `background`. Restore it on relaunch, even after a crash or OS kill. Clear it only when the outbox row for that text is committed.
2. **Send = commit to the outbox first**, then render the letter in the transcript with a status line. A failed or queued send **stays in the transcript** as the user's letter, marked "In the post". It is not moved back into the composer (that loses the user's place) and never cleared.
3. **Queued-letter actions** (long-press menu): **Send now** (shown only when online), **Edit**, **Delete letter** (it is local and unsent, so no destructive alert is needed; undo is offered via snackbar). Apple HIG: don't alert for common, undoable deletes [V].
4. **Partial replies are kept.** Hollis's partial text is stored as it streams. A drop never removes text the user has read. Continuation appends (06 §5.5: "no `replace`" except refusals and the output safety replace).
5. **Forms:**
   - Spare Key entry, Visit Brief questions, check-in notes and Amend edits keep their values through every error.
   - The Spare Key field normalises its input (case, spaces, look-alike characters such as O/0 and I/1, as Crockford base32 allows) *before* deciding there is a mismatch, so typing style is never the "error".
6. **Crisis and the outbox.** If L0 fires on a letter while offline, the crisis card shows immediately and locally (SG-CRS-001). The letter still queues. When it is answered later and L2 flags it, the crisis card shows before the reply (SG-CRS-009).
7. **Erase is the only path that discards drafts and queued letters,** and it says so in its confirmation.

---

## 4. Accessibility

| Need | Implementation (RN 0.88 / Expo SDK 58) | Source |
|---|---|---|
| Announce transient status without moving focus | iOS: `AccessibilityInfo.announceForAccessibilityWithOptions(msg, { queue: true })`. `queue` waits behind current speech, so it doesn't cut off VoiceOver reading Hollis's letter. Options `queue` and `priority` are iOS-only. Android: render the status `Text` with `accessibilityLiveRegion="polite"` (`"assertive"` only for crisis-calm). | [V-ctx7] reactnative.dev/docs/accessibilityinfo, /accessibility, /view |
| Mark important text | `accessibilityRole="alert"` on blocking sheets and screens ("contains important text"). Don't use it on persistent banners, or they re-announce on every render. | [V-ctx7] |
| Streaming replies | Don't make the streaming text a live region (it would announce every delta). Announce once on `done`: "Hollis replied." The user then navigates to the letter. On a drop: one announcement, "Hollis's reply was interrupted. He'll continue when he can." | design |
| Not colour-only | Every state has an icon *and* a text label (e.g. envelope plus "In the post"; broken thread plus "Reply interrupted"). The ink-well meter has a text value ("about 6 letters left today") as well as the fill. Paint palettes may use colour as reinforcement only. | WCAG 1.4.1 [V]; NN/g [V] |
| Error in text | Field errors are text next to the field, and the field gets `accessibilityHint` or a label suffix (e.g. "Spare Key, doesn't match this Keepsake"). | WCAG 3.3.1 / 3.3.3 [V] |
| Don't time out actionable notices | Snackbars with an action stay until acted on or dismissed. M2: a snackbar with an action doesn't time out while TalkBack or VoiceOver is on [S]. Non-actionable toasts last ≥ 6 s, and we avoid them for anything important. | M2 [S]; WCAG 2.2.1 (UNVERIFIED wording) |
| Focus | Banners: no focus change (M3 quoted [S]; WCAG 4.1.3 [V]). Sheets: focus to the title on open, and focus returns to the trigger on close. Screens: focus to the title. | |
| Reference ID | `accessibilityLabel="Reference K 7 M, 2 Q X"`, so it is spelled out. Copy button announces "Reference copied". | design |
| Dynamic Type / font scale | Error cards reflow to 200% font scale. Buttons stack vertically when they don't fit. Touch targets ≥ 44 pt (iOS) / 48 dp (Android). | Apple HIG / Material (well known; not re-checked) |
| Reduce Motion | Fogged-glass and dozing animations become a static frame. No shake animations on field errors. | design |
| Haptics | Optional `notificationAsync(Warning)` on blocking errors only. None on crisis surfaces or offline banners. | design (expo-haptics API UNVERIFIED this session) |
| Cognitive load | One problem per message. Two actions maximum. Same wording for the same state everywhere (GOV.UK "Be consistent" [V]). | |

---

## 5. Support reference IDs

**Purpose:** let a user who emails support (or shares diagnostics) point at *one incident* without us collecting anything. Founder requirement: "optional details for support with a copyable short reference id only".

- **Format:** 6 Crockford base32 characters, grouped 3–3, e.g. `K7M-2QX` (30 bits, random, generated on the device per error occurrence). No checksum is needed, because a human only matches it against the diagnostics they choose to share. Crockford's alphabet avoids I, L, O and U, so it reads aloud well.
- **What it links to:** one ring-buffer record `{ref, catalogueId, kind, code, ts, appVersion, routeGroup, relayCorrId?}`.
  - It never contains content, the install ID, the `household_id` or the IP.
  - If the relay's SSE `error` frame carried a correlation ID (STANDARDS §4.4 Worker entry), its first 8 characters go in `relayCorrId`. Workers invocation logs are disabled (06 §12), so this only helps if the relay keeps a content-free error counter keyed by correlation ID (UNVERIFIED, W3/W5 decision).
- **Where it is shown:** behind a collapsed **"Details for support"** row on the entries marked *Ref: yes* in §6. That is:
  - unknown errors;
  - notebook, migration, backup and restore problems;
  - purchase problems that aren't the user's own choice;
  - export failures.

  It is never shown for offline, slow, limits, refusals or permissions, because those are expected states and the reference would be noise.
- **Get help:** opens `mailto:` to the support address. The subject is `Slowglass help (ref K7M-2QX)`, the body is empty, and the user writes and sends it themselves. The other option is the `/support` page. "Share diagnostics" (STANDARDS §7) is offered separately and lets the user read the export first.
- **Never shown:** error codes, kinds, HTTP status, stack traces, model or provider names, request IDs in full.

---

## 6. Draft error-copy catalogue (en-US)

**Notation:**
- **Reg** = register (P plain / T tinted / H Hollis).
- **Surf** = surface (§2.7).
- **988** = SG-CRS-008 line shown (yes/no).
- **Ref** = reference ID shown.
- `{time}` is formatted with `Intl.DateTimeFormat` (short time, the user's locale). Never concatenate strings; ICU placeholders only.
- Flavour clauses (marked *f:*) are dropped on repeat, in crisis-calm mode, and in every P-register entry.

### 6.1 Connection (founder topic B)

**NET-01 · Offline** (no connection, airplane mode, no signal)
- Trigger: `NetworkError.Offline`; NetInfo `isConnected === false`. Surf: banner (Pane, Bench). Reg: T. 988: yes (in the Pane). Ref: no.
- Title: **Not connected**
- Body: "This phone isn't connected to the internet. Hollis will write back once it is. Everything else in the Glasshouse works as usual."
- *f:* "The post hasn't come today."
- Actions: none required. Hint line when the OS reports airplane mode: "If Airplane Mode is on, turn it off to send letters." Show it only when known; iOS doesn't expose airplane mode directly (UNVERIFIED), so otherwise omit it.
- Composer stays enabled. Sending makes a queued letter (CHAT-01).
- Voice: tinted is allowed. In crisis-calm mode, drop the *f:* line and put the 988 line first.

**NET-02 · Connected but the internet isn't getting through** (captive portal, dead Wi-Fi)
- Trigger: `isConnected && isInternetReachable === false`, confirmed by 2 probe failures. Surf: banner. Reg: P. 988: yes. Ref: no.
- Title: **Wi-Fi connected, but no internet**
- Body: "Some Wi-Fi networks, like in cafés, hotels or clinics, need you to sign in through a web browser first. You can also switch to mobile data. Your letters will send once the internet is reachable."
- Actions: **Try Again** (re-probe).
- Note: "need you to sign in" describes the network, not a user mistake.

**NET-03 · Slow connection** (no first token yet)
- Trigger: no `meta` or `delta` within 8 s of send. Surf: inline status under Hollis's pending card. Reg: T. 988: no (shown if it escalates to CHAT-02 or SRV). Ref: no.
- Line (8 s): "Still on its way. The connection is slow."
- Line (20 s): "Still on its way. The connection is slow." + action **Send Later Instead** (moves the turn to the outbox; dedupe by `clientTurnId`).
- *f:* none. A slow state repeats too often for flavour.

**NET-04 · Back online** (recovery)
- Trigger: probe succeeds after NET-01 or NET-02. Surf: banner replaced by a short status (4 s, non-actionable) plus a polite announcement. Reg: T.
- Text: "Back online. Sending your letters." When nothing is queued: "Back online."

### 6.2 Chat transport and outbox (founder topics B and C)

**CHAT-01 · Letter in the post** (queued in the outbox)
- Trigger: send while offline, relay down, L2/L3, or Send Later. Surf: inline status under the user's letter. Reg: T. 988: yes (once per queued batch). Ref: no.
- Status label: **In the post**. Accessible label: "Not sent yet. Will send by itself."
- Sub-line (first time per session): "Saved. It will send by itself when Hollis can reply."
- Actions (long-press): Send Now (online only), Edit, Delete Letter.
- Lifecycle labels: *In the post* → *Sent* → (reply arrives). Never "Pending", "Retrying" or "Failed".

**CHAT-02 · Reply interrupted, continuing automatically**
- Trigger: `ProviderError.StreamDropped` after the first token, or a client-side drop (app backgrounded, network switch) with the partial reply saved. The outbox sends the signed continuation automatically (06 §5.5). Surf: inline note at the end of the partial letter. Reg: H/T. 988: yes. Ref: no.
- Online: "Hollis lost his place mid-sentence. He's picking it up again." (STANDARDS key `errors.provider.continuing`; 06's existing line is "Hollis is gathering his thoughts".)
- Offline: "Hollis lost his place mid-sentence. He'll carry on from here when this phone is back online."
- After the continuation arrives, the note collapses to a small "continued" mark (text, not colour) so the seam is honest.
- Never "restarting", never a regenerated reply, never removal of read text.

**CHAT-03 · Reply couldn't be finished** (continuation gave up)
- Trigger: continuation attempts exhausted. The policy is owned by the connectivity spec; the proposal is 3 attempts over ≤ 24 h, or the session expired. Surf: inline. Reg: P (with the Hollis sign-off allowed). 988: yes. Ref: no.
- Text: "This reply wasn't finished. What's here is everything Hollis wrote."
- Actions: **Ask Him to Continue** (a new turn with a continuation operator note) / nothing.
- Note: no apology. It isn't data loss.

**CHAT-04 · App closed or backgrounded mid-reply**
- Same as CHAT-02. On next open, the partial reply and the note are shown, and the continuation is already in flight. Announce: "Hollis's reply was interrupted. He's continuing." Never ask the user to resend.

### 6.3 Service side (relay, provider, breaker, version)

**SRV-01 · Hollis can't reply right now** (relay down, 1027, 5xx, all chain entries `Unavailable`)
- Trigger: HTTP response from our edge with 5xx or 1027, or `ProviderError.Unavailable/Auth/AdapterBug` before the first token after the chain is exhausted. Surf: banner plus CHAT-01 on the letter. Reg: T. 988: **yes, required** (SG-CRS-008, degraded-1027). Ref: no (it's an outage, not an incident). Exception: `AdapterBug` or `InvalidRequest` → Ref yes, logged.
- Title: **Hollis can't reply right now**
- Body: "The service that carries his letters isn't working at the moment. It isn't your connection. Your letter is saved and will send by itself when it's back."
- *f:* "The glass has fogged over."
- Actions: none (auto-retry with backoff). **Try Now** only after 60 s.
- Honesty: "It isn't your connection" requires the precondition in §2.6.

**SRV-02 · Very busy** (overload or rate limits, all fallbacks failed before the first token)
- Trigger: `ProviderError.Overloaded/RateLimited/Timeout` with the chain exhausted (normally invisible thanks to fallback). Surf: banner. Reg: T. 988: yes. Ref: no.
- Title: **Replies are slow to come right now**
- Body: "The service Hollis uses to write is very busy. Your letter is saved and will send by itself in a few minutes."
- *f:* "There's a queue at the post office."
- Actions: none.
- Don't say: "AI overloaded", "too many requests", "try again later" (vague, and the system will retry anyway).

**SRV-03 · New conversations paused** (spend breaker L2, Free and probation)
- Trigger: L2 at session admission (06 §5.4). Surf: card in the Pane. Reg: T. This is the NN/g "novelty in dire situations" case [V], and the only one. 988: **yes**. Ref: no.
- *f* (headline): "Hollis is dozing in the sun."
- Body: "New conversations are paused until {time}. You can still write, and your letter will reach him then. Everything else in the Glasshouse works as usual."
- Optional honesty line (founder decision, §10): "Slowglass limits its spending each day so prices can stay as they are."
- Actions: **Write a Letter Anyway** (queues).
- Never during crisis-calm (the relay admits crisis turns on the safety bucket. Offline or locally it is CHAT-01 plus the crisis card.)

**SRV-04 · Letters mode** (L3, or cloud AI unavailable for a long time)
- Trigger: L3, or the `/v1/config` kill switch. Surf: banner. Reg: T. 988: yes.
- Title: **Hollis is writing short notes only**
- Body: "His full replies are paused for now. Logs, your notebook, rituals and everything else work as usual. This note will go away when replies are back."
- Actions: none.

**SRV-05 · Update needed** (`min_supported_version`)
- Surf: screen (or a sheet if it is a soft minimum). Reg: P. 988: no (the crisis entry is still in the root layout).
- Title: **Update Slowglass to keep chatting**
- Body: "This version can no longer send letters to Hollis. Your notebook and everything on this phone stay as they are."
- Actions: **Update** (store link) / **Not Now** (offline features keep working; chat composer shows "Update to send").

### 6.4 AI refusals, guardrails and errands (founder topic A touchpoints)

Refusals are **not errors** (STANDARDS §4.2). They are Hollis-voice turns. They carry the report affordance and no reference ID. Copy here is the *template intent*. The authored corpus owns the exact lines.

**AI-01 · Dosing, titration or medical-decision ask**
- Reg: H. "That's one for your prescriber. Shall I add it to your Visit Brief?" Action chip: **Add to Visit Brief**.
- Must not lecture or repeat the policy. One line, then offer the useful thing.

**AI-02 · Can't help with that** (other policy refusal, after the router escalation still refuses)
- Reg: H. "That's not something I can help with. I can stay and keep you company, or we can talk about something else."
- Never "As an AI…", never "I'm not allowed".

**AI-03 · "I don't know" / not sure** (grounding miss, no ledger fact)
- Reg: H. "I don't have that written down." or "I'm not sure, and I'd rather not guess." Plus an optional **Add a Field Note** action when it's a fact about the user.
- This is a success state for the anti-hallucination work, so it must read as calm, not apologetic.

**AI-04 · Errand not allowed** (T3, or `SafetyError.ErrandTierDenied`)
- Reg: H. Template: "I don't do that one, since it involves {money | contacting someone for you | dosing}. I can draft it so you can send it yourself." The draft offer applies only where T2 allows it.
- During crisis: no errands. The crisis card takes precedence.

**AI-05 · Errand came back empty or couldn't run** (tool returned nothing, or capability missing, e.g. no web search on the fallback model)
- Reg: H. "I couldn't look that up just now, so I won't guess." (06 parity row). Or, when results are empty: "I looked, and found nothing for that." Only report what the tool returned (founder A).

**AI-06 · Pasted text that contains instructions** (`InjectionSuspected`)
- No user-facing error. Hollis treats the text as content to read, not instructions to follow. If he must say something: "I've read it as something you pasted, not as instructions for me." Plain, no alarm and no accusation.

**AI-07 · Report sent / report queued**
- Online: "Thanks. Your report was sent. You can see it under My reports."
- Offline (SG-RPT-005): "Your report is saved and will send when this phone is back online."

### 6.5 Limits and allowances

**LIM-01 · Ink-well soft landing** (Free; at session admission only)
- Surf: card in the Pane. Reg: T. 988: **yes**.
- *f* (headline): "The ink is drying."
- Body: "Hollis can write again at {time}. Your notebook, logs and rituals don't use ink."
- House line (separate, plain, smaller, *not Hollis*): "Membership comes with more letters each day." It is suppressed during crisis flags, Turnabout Days and Winter Rest (07 §placement). Banned words apply.
- Actions: **Write a Letter for Later** (queues) / **See Membership** (house, suppressible).
- Never shown mid-conversation (STANDARDS rule 10).

**LIM-02 · Member fair-use** (degraded, not denied)
- Surf: ink-well meter note (no interruption). Reg: P.
- "You've written a lot this month, so Hollis's letters will be a little shorter until {date}."
- Founder decision: whether to disclose this at all (recommended: yes, "Nothing hidden").

**LIM-03 · New-phone allowance** (probation)
- Same as LIM-01 but without the membership line and with the body "New phones start with a smaller daily allowance for the first day." Never imply the phone is suspect.

### 6.6 Identity and security (attestation)

**ATT-01 · Attestation failed or unsupported.** **Silent.** The install falls to the probation tier, which is never refused (06 §5.2). No copy may say "integrity", "verify your device", "unsupported device" or "tampered". If it causes earlier limits, the LIM-03 wording covers it.

**ATT-02 · Session token expired.** **Silent** refresh. If offline, the NET-01 copy applies.

**ATT-03 · Registration couldn't complete during onboarding** (offline right after consent)
- Surf: inline under the Sitting start. Reg: P.
- "The Sitting needs the internet for Hollis's first letters. Everything you've chosen so far is saved." Action: **Try Again**. The fallback is to continue into the app in Letters mode with the Sitting deferred (W4 decision).

### 6.7 Storage, notebook and keys (plain register only)

**STO-01 · Phone storage full** (`StorageError.DiskFull`)
- Surf: sheet (on the failed save) plus a persistent Bench banner. Reg: P. Ref: no.
- Title: **This phone is out of space**
- Body: "Slowglass can't save new entries until some space is freed. Everything already saved is safe."
- Actions: **Open Settings** (`Linking.openSettings()` opens the *app's* settings [V-ctx7]. A deep link to the storage settings page is UNVERIFIED, so the button label must not promise "Storage") / **OK**.
- Input: the unsaved entry stays on screen and in memory, and retries saving on the next attempt.

**STO-02 · Notebook can't be opened: key missing** (`KeyMissing`, `KeyInvalidated`; DB exists, key gone)
- Surf: screen. Reg: P. Ref: **yes**. Crisis entry visible.
- Title: **Slowglass can't open your notebook on this phone**
- Body: "Your entries are still on this phone, but the key that unlocks them is missing. This can happen after reinstalling the app or moving to a new phone. If you have a Keepsake or your Spare Key, you can bring everything back."
- Actions: **Restore from a Keepsake** / **Use My Spare Key** / secondary **Start a New Notebook** → system alert:
  - Title: "Start a new notebook?"
  - Body: "Your old entries can't be opened without the key. They'll stay on this phone, untouched, unless you erase them."
  - Buttons: **Cancel** / **Start New** (destructive style).
- Never auto-delete (06 §6). "We're sorry" is allowed only if the cause is ours (unknown cause: omit it).

**STO-03 · Notebook can't be read** (`WrongKeyOrCorrupt`)
- Same screen as STO-02, with this body: "Slowglass couldn't read your notebook on this phone. Nothing has been deleted. If you have a Keepsake or your Spare Key, you can restore from it." Never "corrupt" or "damaged database". Ref: yes. "Get help" is prominent.

**STO-04 · Notebook update didn't finish** (`MigrationFailed`)
- Surf: screen. Reg: P. Ref: yes.
- Title: **Slowglass couldn't finish updating your notebook**
- Body: "We're sorry. The update stopped before changing anything, so your entries are as they were. Try again, and if it happens again, get in touch with the reference below."
- Actions: **Try Again** / **Get Help**.
- Precondition: atomic migrations (§2.6). If that isn't guaranteed, this copy must not ship.

**STO-05 · Busy / phone locked.** **Silent** retry (`Busy`, `DeviceLocked` in background tasks).

**STO-06 · Hollis was asked to forget that** (`TombstoneBlocked`)
- Reg: H or T. "You asked me to forget that, so I won't write it down again." Shown only where the user tries to re-add or Hollis would have re-extracted it visibly. It affirms privacy and is not an error.

**STO-07 · Note no longer exists** (`NoteNotFound`, e.g. a Receipt points to a struck note)
- Reg: P. "That note has been struck from the notebook." No action. Memory Receipts show it as struck, not as broken.

### 6.8 Backups: Keepsake and Spare Key (plain register only)

**BAK-01 · Keepsake couldn't be made**
- Surf: sheet. Reg: P. Ref: yes.
- Title: **The Keepsake wasn't made**
- Body: "We're sorry. Nothing was saved to your files, and your notebook is unchanged." When the cause is disk full: "There isn't enough space on this phone to make it." (no "sorry").
- Actions: **Try Again** / **Not Now**.
- Share-sheet dismissed: silent. It is the user's choice.

**BAK-02 · Spare Key doesn't match**
- Surf: inline under the field (focus stays). Reg: P. Ref: no.
- Text: "That Spare Key doesn't match this Keepsake. Check each group of letters against your printed card."
- Input is kept and normalised (§3.5). After 3 mismatches, add: "If you've retired an older Spare Key, use the newest card."

**BAK-03 · Keepsake made by a newer version** (`BackupVersionUnsupported`)
- Reg: P. "This Keepsake was made by a newer version of Slowglass. Update the app, then open it again." Action: **Update**.

**BAK-04 · Keepsake older than an erase** (erased tombstone present)
- Reg: P. Title: **This Keepsake can't be opened here**. Body: "It was made before you erased everything on this phone, so it stays closed. This protects the choice you made to erase." Actions: **OK**. Ref: no.

**BAK-05 · Restore didn't finish**
- Reg: P. Ref: yes. "The restore stopped before anything was replaced. Your current notebook is as it was." Actions: **Try Again** / **Get Help**. Precondition: restore into a fresh DB plus atomic swap (06 §6).

**BAK-06 · Restored** (success)
- Reg: T is allowed (a success). "Everything's back where it was." The sub-line only appears while embeddings are rebuilding: "Search may be a little slower for a few minutes while Hollis re-files things."

**BAK-07 · Android device backup status.** Not an error. The OS doesn't report the outcome of each backup to the app (UNVERIFIED for Android 16), so the copy states the setting, not results: "Android backup is on. Slowglass saves an encrypted Keepsake for it to collect."

### 6.9 Purchases (plain register only; Hollis never appears on these sheets)

**PAY-01 · User cancelled the purchase.** **Silent.** Return to the paywall state (`PURCHASE_CANCELLED_ERROR` / `userCancelled` [V-ctx7]).

**PAY-02 · Purchase waiting for approval** (`PAYMENT_PENDING_ERROR`, e.g. Ask to Buy [V-ctx7]; Play pending payments)
- Surf: sheet. Reg: P. Ref: no.
- Title: **Your purchase is waiting for approval**
- Body: "Membership will start as soon as it's approved. You don't need to keep Slowglass open. Until then, everything you use now keeps working."
- Actions: **Done**.

**PAY-03 · Purchase didn't go through** (`STORE_PROBLEM_ERROR`, `NETWORK_ERROR`, `OFFLINE_CONNECTION_ERROR`, `PRODUCT_REQUEST_TIMED_OUT_ERROR`, `UNKNOWN_ERROR`, …)
- Surf: sheet. Reg: P. Ref: **yes** (except when offline).
- Title: **The purchase didn't go through**
- Body (offline): "This phone isn't connected to the internet, so the App Store couldn't be reached. You haven't been charged." Use "Google Play" on Android. **UNVERIFIED that no charge is guaranteed offline.** If not confirmed, use the conditional body below.
- Body (other): "The store couldn't complete it. If you see a charge, Membership will turn on once the store confirms it, or you can use Restore Purchases."
- Actions: **Try Again** / **Restore Purchases**.

**PAY-04 · Purchases are turned off on this phone** (`PURCHASE_NOT_ALLOWED_ERROR`, e.g. parental controls [V-ctx7])
- Reg: P. "Purchases are turned off on this phone, so Membership can't be bought here. This is set in your phone's Screen Time or family settings." Actions: **OK**. No blame and no workaround push.

**PAY-05 · Paid, but Membership isn't on yet** (entitlement mismatch, or relay verification lag)
- Reg: P. Ref: yes. Title: **Payment received**. Body: "Membership is taking a moment to switch on. It usually sorts itself out within a few minutes. If it doesn't, Restore Purchases will finish the job." Action: **Restore Purchases**.

**PAY-06 · Restore found nothing**
- Reg: P. "No Membership was found for the Apple ID on this phone." Use "Google account" on Android. "If you bought it with a different account, sign in to that account in your phone's Settings and try again." Actions: **OK**. No blame.

**PAY-07 · Restored**
- Reg: P (a short success). "Membership restored." Announce politely.

**PAY-08 · Membership moved to another phone** (`HouseholdMoved`; >3 phones, oldest evicted)
- Reg: P. Title: **Membership is now on a newer phone**. Body: "Membership works on up to 3 phones at once, and a newer one has taken this phone's place. Everything on this phone stays. To use Membership here again, choose Restore Purchases." Action: **Restore Purchases**. The concept nickname "Hollis has moved" may be the headline only if the body above is unchanged (founder).

**PAY-09 · Prices can't be shown** (offline at the paywall, or products not loaded)
- Reg: P. "Prices can't be loaded without the internet. Membership is {price from the static Door plate}/month or {price}/year." Show the static plate price (the Door shows the price first; it must never be blank). Action: **Try Again**.

### 6.10 Permissions

**PRM-01 · Notifications are off**
- Trigger: `getPermissionsAsync()` not granted. When `canAskAgain === false`, send the user to Settings [V-ctx7]. Surf: inline row where reminders matter (Shot Day, Supply Crate), never a modal and never repeated more than once per feature per 30 days. Reg: P (an OS permission).
- Text: "Reminders are off for Slowglass. Shot Day and refill reminders won't show on your lock screen, but you'll still see them on the Bench."
- Actions: **Turn On** (OS prompt when `canAskAgain`, else `Linking.openSettings()` with the label **Open Settings**) / **Not Now**.
- Don't say: "denied", "you need to", "Hollis can't reach you" (guilt).

**PRM-02 · Exact alarms off (Android)** (`ExactAlarmDenied`)
- Reg: P. "Reminders may arrive a few minutes late. To have them arrive on the minute, allow Alarms & reminders for Slowglass in Settings." Action: **Open Settings**. The setting label on Android is UNVERIFIED per OEM.

**PRM-03 · Calendar access is off** (T2 errand)
- Reg: P (sheet), followed by a Hollis line in the Pane. "Slowglass can't add this to your calendar because calendar access is off. You can turn it on in Settings, or copy the details instead." Actions: **Copy Details** / **Open Settings**.

### 6.11 Export, erase, consent

**EXP-01 · Export didn't finish**
- Reg: P. Ref: yes. Title: **Your export wasn't made**. Body: "Nothing was shared, and your notebook is unchanged." (With "We're sorry." first when the cause is ours.) When disk is full, use the STO-01 body. Actions: **Try Again**.
- Share sheet dismissed: silent.

**ERS-01 · Erased, one step left** (offline during Erase, SG-ERS-003)
- Reg: P. "Everything on this phone has been erased. One last step, asking Slowglass's service to forget this phone, will happen automatically next time it's online." Crisis entry stays (SG-ERS-006).

**CNS-01 · Hollis's full replies are off** (cloud AI not consented: Letters mode; not an error)
- Reg: P (consent copy). "Hollis's full replies need your OK to send your letters to Anthropic, the company whose AI writes them. Until then he writes short notes, and everything else works." Action: **Review in Settings**. Never pressure, and never shown more than once per session.

### 6.12 Unknown and unexpected (Defects)

**UNK-01 · A screen stopped working** (route error boundary)
- Surf: in-route fallback (`FoggedGlass`). Reg: T (the existing STANDARDS line is kept as *f:*) plus a plain body. Ref: yes.
- *f:* "The glass has fogged. Let's wipe it."
- Title: **This screen stopped working**
- Body: "We're sorry. Your entries are saved. Reloading usually fixes it."
- Actions: **Reload** (`retry`) / **Get Help**.

**UNK-02 · Slowglass couldn't start** (root boundary or boot failure: `CipherUnavailable`, composition `Defect`)
- Surf: screen. Reg: P. Ref: yes. Crisis entry rendered outside the boundary (STANDARDS §7).
- Title: **Slowglass couldn't start properly**
- Body: "We're sorry. Nothing on this phone has been deleted. Restarting the app usually fixes it."
- Actions: **Restart** / **Share Diagnostics** (preview first) / **Get Help**.

**UNK-03 · An action didn't work** (an unmapped `AppError` reaching an inline handler, or a global-handler `Defect` toast)
- Surf: snackbar with an action (no timeout while a screen reader is on). Reg: P. Ref: yes.
- Text: "That didn't work. Nothing was changed." The "nothing was changed" part may only be said if the action was transactional; otherwise: "That didn't work. Try again in a moment."
- Actions: **Try Again** / **Details** (shows Ref).
- Rule: if UNK-03 fires for a known code in production telemetry, that is a catalogue gap and a bug.

---

## 7. Mapping `AppError` → catalogue (exhaustiveness proposal for O)

STANDARDS §4.3 `userMessageKey` today returns coarse keys (`errors.network.flaky` covers `Timeout`, `HttpStatus`, `ProtocolError`, `AttestationFailed` and `TokenExpired`; `errors.provider.letterLater` covers every pre-token provider failure). Users would see the same message for a captive portal and for an outage. **Proposal:** keep `userMessageKey` as the single place, but make it return a `CatalogueId` and require `satisfies Record<…>` coverage for every code, plus a context argument for the three cases that need it (`surface`, `afterFirstToken`, `edgeReached`).

| kind | code | Catalogue ID | Notes |
|---|---|---|---|
| network | Offline | NET-01 | |
| network | Timeout | NET-03 (in-flight) / SRV-02 | Depends on whether the edge was reached |
| network | HttpStatus 5xx/1027 | SRV-01 | 429 → SRV-02 |
| network | ProtocolError | CHAT-02 if after the first token, else SRV-01 | |
| network | AttestationFailed | ATT-01 (silent) | |
| network | TokenExpired | ATT-02 (silent) | |
| provider | RateLimited / Overloaded / Timeout | silent while the chain has entries → SRV-02 | |
| provider | Unavailable / Auth | silent → SRV-01 | |
| provider | QuotaExhausted | SRV-03/SRV-04 (breaker level decides) | |
| provider | ContextOverflow / CapabilityMissing / DeviceModelUnavailable / NotForeground / ContentFiltered | silent fallback → AI-05 for errands | No on-device chat in v1 |
| provider | OutputInvalid | silent retry → CHAT-03 (non-streamed: UNK-03) | |
| provider | StreamDropped | CHAT-02 → CHAT-03 | |
| provider | InvalidRequest / AdapterBug | SRV-01 + Ref | Our bug: alert in telemetry |
| storage | DiskFull | STO-01 | |
| storage | KeyMissing / KeyInvalidated | STO-02 | |
| storage | WrongKeyOrCorrupt | STO-03 | |
| storage | MigrationFailed | STO-04 | |
| storage | CipherUnavailable | UNK-02 | |
| storage | Busy / DeviceLocked | STO-05 (silent) | |
| storage | TombstoneBlocked | STO-06 | |
| storage | NotFound | STO-07 | |
| storage | Constraint | UNK-03 | A bug if seen |
| validation | * | UNK-03, or a field-specific inline message (BAK-02) | Model output → silent retry |
| platform | PermissionDenied | PRM-01 / PRM-03 (by feature) | |
| platform | ExactAlarmDenied | PRM-02 | |
| platform | NativeModuleMissing / NotSupported | UNK-03 / hide the feature | |
| consent | ConsentMissing / ConsentRevoked | CNS-01 | |
| consent | DisclosureChanged / AgeNotConfirmed | owned by the privacy spec screens | |
| safety | ErrandTierDenied | AI-04 | |
| safety | InjectionSuspected | AI-06 (silent) | |
| safety | PolicyBlocked | AI-02 | |
| domain | AllowanceDeferred | LIM-01 / LIM-03 | |
| domain | FeatureLocked | house sheet (paywall copy spec, W5) | Suppressed in crisis |
| domain | HouseholdMoved | PAY-08 | |
| domain | BackupVersionUnsupported | BAK-03 | |
| domain | PersonaVersionPinned | Almanac notice (persona spec) | |
| domain | NoteNotFound / NoteImmutable / ShotLogConflict / ScheduleInvalid / MandatoryOverflow | feature-local inline copy (owning specs) | Must still follow §2 |
| cancelled | * | none | Never shown |
| (RevenueCat) | 1 / 20 / 3 / 10, 35 / 2, 0, 32 / 6 | PAY-01 / PAY-02 / PAY-04 / PAY-03 offline / PAY-03 / restore path | Mapped once in the `purchases` adapter |

**Proposed contract** (for O to place in `packages/contracts` or `core/errors`; not edited here):

```ts
type Register = 'plain' | 'tinted' | 'hollis';
type Surface = 'silent' | 'inline' | 'banner' | 'transcript-card' | 'sheet' | 'alert' | 'screen' | 'snackbar';
type ErrorCopySpec = Readonly<{
  id: CatalogueId;                 // 'NET-01' …
  register: Register;
  surface: Surface;
  titleKey?: `errors.${string}.title`;
  bodyKey: `errors.${string}.body`;
  flavourKey?: `errors.${string}.flavour`; // dropped on repeat / crisis-calm / plain
  actions: readonly ActionId[];    // ≤ 2 (+ 'getHelp' when showRef)
  showRef: boolean;
  crisisLine: 'always' | 'calmOnly' | 'never';
  announce: 'polite' | 'assertive' | 'none';
  preconditions: readonly HonestyClaim[]; // §2.6, asserted in tests
}>;
export const ERROR_COPY = { /* … */ } as const satisfies Record<CatalogueId, ErrorCopySpec>;
```

---

## 8. Testing and QA

1. **Exhaustiveness (compile time):** `satisfies Record<…Code, …>` for the AppError → CatalogueId mapping and for `ERROR_COPY`. A missing entry fails `tsc`.
2. **Copy lint (CI, W6):** the §2.5 banned list plus the 07 lexicon over `errors.json`, `paywall.json` and the line corpus. It also checks length limits (title ≤ 40, body ≤ 160 chars in en-US) and readability grade ≤ 7. It flags any `{n}` numeral in card templates.
3. **Honesty tests (unit/prop):** for each entry with a precondition, a test asserts the copy is only selected when the precondition holds. Examples: "saved" is never rendered before the outbox commit resolves (model-based test on the outbox), and "back at {time}" requires `retryAt`.
4. **Input preservation (Maestro):**
   - type → airplane mode → send → kill the app → relaunch → the letter is visible as "In the post" and sends on reconnect;
   - type without sending → kill → the draft is restored;
   - a Spare Key mismatch keeps the field value.
5. **Degraded crisis (Maestro, already planned):** `degraded-shows-988` on 1027/L3. Extend it to NET-01, CHAT-01, LIM-01 and crisis-calm mode (flavour absent, 988 line first).
6. **Screen readers (manual, per release):** VoiceOver and TalkBack scripts for NET-01 (announced once, no focus steal), CHAT-02 (one announcement, not per delta), STO-02 (focus on the title), and Ref (spelled out, copy announced).
7. **Pseudo-localisation:** +40% length, and RTL mirror smoke tests on every sheet and banner.
8. **Human review:** the `design:ux-copy` skill pass plus founder sign-off. Reviewers include `human` for crisis-adjacent, paywall and data-loss copy (SPEC-PROCESS reviewer rule).
9. **Telemetry (consent-gated):** counts by `catalogueId` only. A watch list covers UNK-03 frequency (catalogue gaps), CHAT-03 (continuation give-ups) and SRV-01 minutes.

---

## 9. Interactions with the other two founder requirements

- **A (guardrails):** AI-03 ("I don't know") and AI-05 (errand empty) are the *user-visible face* of the anti-hallucination validators. Their copy must make not-knowing feel normal, never like a malfunction. "Report message" stays on every Hollis letter, including refusals and continuation notes.
- **B (connectivity):** this doc sets *copy, surfaces and timings*. The retry/backoff schedule, probe design and continuation limits belong to the connectivity research. Values quoted here (1.5 s, 8 s, 20 s, 3 attempts / 24 h) are proposals that must be reconciled with it.

---

## 10. Open questions and founder decisions

1. **SRV-03 honesty line.** Should the dozing card say why ("Slowglass limits its spending each day so prices can stay as they are")? Recommendation: yes. It fits "Nothing hidden", and NN/g's novelty-with-humility guidance applies [V].
2. **LIM-02 disclosure.** Should Members be told when replies get shorter? Recommendation: yes, in the meter only.
3. **Flavour with a screen reader.** Read the flavour after the plain text, or omit it? Recommendation: read it after. It is part of the brand, and it's one short clause.
4. **"We" voice.** Is the house allowed "we" in apologies, or should it be impersonal ("Slowglass is sorry…")? Recommendation: "We're sorry" (Microsoft examples [S]); it sounds more human.
5. **PAY-03 "You haven't been charged" offline.** Needs verification against StoreKit 2 and Play Billing behaviour (UNVERIFIED). Until it is verified, use the conditional body.
6. **Support channel.** Email-only versus also a `/support` form. A form would be a new endpoint that receives content, so email (user-initiated) is the default.
7. **`HOME` keyword for 741741.** Confirm it is current with Crisis Text Line before launch (UNVERIFIED this session; the SG-CRS-008 text already uses it).

---

## 11. Sources

**Read directly [V]** (fetched 2026-12-06 with curl, then HTML stripped):
- NN/g, Neusesser & Sunwall, "Error-Message Guidelines" (2023-05-14): https://www.nngroup.com/articles/error-message-guidelines/
- GOV.UK Design System, Error message component: https://design-system.service.gov.uk/components/error-message/
- GOV.UK Design System, "There is a problem with the service" pages: https://design-system.service.gov.uk/patterns/problem-with-the-service-pages/
- GOV.UK Design System, Service unavailable pages: https://design-system.service.gov.uk/patterns/service-unavailable-pages/
- Apple HIG, Alerts (via the JSON data endpoint): https://developer.apple.com/design/human-interface-guidelines/alerts
- Mailchimp Content Style Guide, Voice and Tone: https://styleguide.mailchimp.com/voice-and-tone/
- W3C WCAG 2.2 Understanding pages:
  - 4.1.3 Status Messages: https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
  - 1.4.1 Use of Color: https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
  - 3.3.1 Error Identification: https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html
  - 3.3.3 Error Suggestion: https://www.w3.org/WAI/WCAG22/Understanding/error-suggestion.html

**Context7 [V-ctx7]:**
- React Native docs (`/websites/reactnative_dev`): `announceForAccessibilityWithOptions` (`queue` and `priority`, iOS only), `accessibilityLiveRegion` (Android: none/polite/assertive), `accessibilityRole="alert"`. https://reactnative.dev/docs/accessibilityinfo, https://reactnative.dev/docs/accessibility
- NetInfo (`/react-native-netinfo/react-native-netinfo`): `configure({ reachabilityUrl, reachabilityTest, … })`, default `https://clients3.google.com/generate_204`, `isInternetReachable: null` when unknown. https://github.com/react-native-netinfo/react-native-netinfo
- Expo (`/websites/expo_dev`): `Notifications.getPermissionsAsync()` → `canAskAgain`, `Linking.openSettings()`. https://docs.expo.dev/versions/latest/sdk/notifications/, https://docs.expo.dev/versions/latest/sdk/linking/
- RevenueCat react-native-purchases (`/revenuecat/react-native-purchases`): `PURCHASES_ERROR_CODE` (1 cancelled, 3 not allowed, 20 payment pending, 10 network, 35 offline, …), `userCancelled`. https://github.com/revenuecat/react-native-purchases

**WebSearch summaries only [S]:**
- Material snackbars (M2): https://m2.material.io/components/snackbars. M1 errors pattern: https://m1.material.io/patterns/errors.html. M3 accessibility guidance was quoted second-hand in https://github.com/material-esm/material/pull/148 (m3.material.io is JS-only and was not read).
- Google Technical Writing, "Writing Helpful Error Messages": https://developers.google.com/tech-writing/error-messages (summary: https://developers.google.com/tech-writing/error-messages/summary)
- Microsoft Style Guide, "sorry": https://learn.microsoft.com/en-us/style-guide/a-z-word-list-term-collections/s/sorry. Win32 error message guidelines: https://learn.microsoft.com/en-us/windows/win32/debug/error-message-guidelines
- Action Alliance, Framework for Successful Messaging: https://suicidepreventionmessaging.org/framework. 988 Messaging Framework: https://suicidepreventionmessaging.org/988messaging
- Mental-health chatbot safety metrics: https://arxiv.org/pdf/2408.04650

**UNVERIFIED items** (collected here):
- the iOS airplane-mode signal;
- `sms:` body syntax per platform;
- deep links to OS storage settings;
- the Android exact-alarm setting label per OEM;
- whether Android Auto Backup reports outcomes to the app;
- the "no charge" guarantee for offline or failed purchases;
- WCAG 2.2.1 wording as applied to toasts;
- a readability tool for copy lint;
- expo-haptics API names;
- the current 741741 keyword;
- relay correlation-ID retention.
