# 06 (raw) — Proactive features with no server-side user state

Workstream input for: Notes on the Doormat, the Sunday Letter, Shot Day reminders, Supply Crate alerts, and the home-screen widget, under the founder's local-first rules (no accounts, all user data on the device, a stateless relay for LLM calls only).

Date: 2026-12-06. Stack: Expo SDK 58 (docs show `expo-notifications ~58.1.11`, `expo-background-task ~58.0.14`, `expo-widgets ~58.0.31`, `expo-secure-store ~58.0.3`, `expo-sqlite ~58.0.18`).

Legend: **[V]** verified against a primary or official source during this research (URL given). **[V-3p]** checked only against third-party reports. **[UNVERIFIED]** inferred or not yet checked; test it on a device before relying on it.

---

## 0. Bottom line

1. **Proactive features need no push server and no server-side user state.** Every trigger in the concept (Shot Day, the evening before, supply runout, prior-authorization lapse, Visit Brief prep, open threads and follow-ups, patterns, the Sunday Letter) can be computed from the local ledger. OS-scheduled **local notifications** deliver them even when the app is not running or has been force-quit on iOS. **[V]** Apple: "If the delivery of the notification occurs when your app isn't running or in the background, the system interacts with the user for you." ([Apple: Scheduling a notification locally](https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app))
2. **Lock-screen text is content-free by default** (already a plan decision, from 03-review's privacy finding). So the notification never needs LLM text at the moment it fires. LLM prose lives *inside* the app (the postcard or letter) and can be generated before, or when, the user opens it. This removes the one real advantage a server had: writing fresh text at send time.
3. **Locally the design matches the server on quality, and beats it on freshness and privacy.** The server validated a draft at *send* time against data up to 24 h old. The device validates at *read* time against the freshest local state, and cancels stale notifications the moment local state changes (thread closed, shot logged, crisis flag). Remaining gaps (Android OEM task killers, a 12-week horizon if the app is never opened, no multi-device) are listed in §9 with mitigations.
4. **Core algorithm:** a pure, deterministic `planProactive(state, now, tz) → Plan` function in `packages/core`, plus an idempotent `reconcile(plan, scheduled)` diff in the notifications adapter. Both are covered by property tests (DST, time zones, quiet hours across midnight, budget). The plan stays at or under **56 pending notifications** (iOS keeps 64), allocated by priority.
5. **Background work is best-effort only.** `expo-background-task` (BGProcessingTask on iOS / WorkManager on Android) pre-drafts note text and the Sunday Letter when the OS allows it. The design never *depends* on it: every artifact has a foreground path (generate and stream on open) and an offline deterministic fallback.
6. **Widget:** `expo-widgets` (SDK 58, first-party, free) now covers **both iOS and Android** with one `createWidget` API. Data goes through the App Group via props, so the widget never opens the encrypted DB. Timelines are iOS-only, so Android widget content must be phrased with absolute dates ("Thursday"), not relative ones ("in 2 days").
7. **Android exact alarms:** request `SCHEDULE_EXACT_ALARM` (user-granted, special access), framed as an optional "on-time Shot Day reminders" setting. Do **not** declare `USE_EXACT_ALARM` (Play restricts it to alarm-clock, timer and calendar apps). Do **not** use `delivery: 'alarmClock'` by default, because it shows a persistent alarm icon, which is a privacy leak for a medication app.

---

## 1. Platform facts (verified)

### 1.1 iOS pending local-notification limit (64)
- **[V]** (legacy doc wording) Apple: the system keeps "the soonest-firing 64 notifications (with automatically rescheduled notifications counting as a single notification) and discards the rest" ([UILocalNotification](https://developer.apple.com/documentation/uikit/uilocalnotification)).
- **[V-3p]** Recent sources agree the cap still applies to `UNUserNotificationCenter`, and that overflow is **dropped silently with no error** ([dev.to medication reminders + 64 limit](https://dev.to/aryansbtloe/medication-reminders-that-actually-fire-local-notifications-the-64-notification-limit-and-supply-2m4h), [emrldlabs](https://emrldlabs.com/blog/local-notifications-unusernotificationcenter-no-push-server/)). They disagree on *which* 64 survive on iOS 10+: [flutter_local_notifications](https://pub.dev/packages/flutter_local_notifications) says the most recently scheduled. **UNVERIFIED which.** Design consequence: **never exceed the cap.** We self-limit to 56 and schedule only the soonest items, so the survival rule never matters.
- **[V]** A repeating trigger counts as one. Re-adding a request with the **same identifier replaces** the old one ([UNNotificationRequest.identifier](https://developer.apple.com/documentation/usernotifications/unnotificationrequest/identifier)). This makes the reconcile step idempotent.

### 1.2 Android limits
- **[V-3p]** AOSP `AlarmManagerService`: `DEFAULT_MAX_ALARMS_PER_UID = 500`; going over it throws `IllegalStateException` ([AOSP source](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android10-release/services/core/java/com/android/server/AlarmManagerService.java), [notifee issue](https://lightrun.com/answers/invertase-notifee-maximum-limit-of-concurrent-alarms-500-reached-for-uid)). Our shared budget of 56 stays far below it.
- **[V]** Android 13+ needs runtime `POST_NOTIFICATIONS`. The prompt "will not appear until at least one notification channel is created" ([Expo notifications](https://docs.expo.dev/versions/latest/sdk/notifications/)).

### 1.3 Exact alarms (Android 12/13/14+)
- **[V]** `SCHEDULE_EXACT_ALARM` "is no longer being pre-granted to most newly installed apps targeting Android 13 and higher", and is still denied after backup and restore ([Android 14 change](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms)).
- **[V]** `USE_EXACT_ALARM` is auto-granted, but "Google Play's exact alarm policy restricts USE_EXACT_ALARM to [alarm clock, timer, and calendar] app categories" ([Expo notifications](https://docs.expo.dev/versions/latest/sdk/notifications/); [Android alarms guide](https://developer.android.com/develop/background-work/services/alarms)). **Slowglass must not declare it.**
- **[V]** expo-notifications (SDK 58) has `getExactAlarmPermissionsAsync()` and `requestExactAlarmPermissionsAsync()`. The latter opens system settings and resolves on return. If the user *revokes* the permission, "Android restarts the app and the Promise never resolves", so check again on the next launch.
- **[V]** The trigger option `delivery: 'bestEffort' | 'alarmClock'` (on DATE, DAILY, WEEKLY, MONTHLY and YEARLY triggers):
  - `'bestEffort'` (default) uses `setExactAndAllowWhileIdle()`; "Some OEM Android builds defer these alarms by minutes". Without the exact permission, delivery is approximate.
  - `'alarmClock'` uses `setAlarmClock()`, which is never deferred. Expo's docs name "medication reminders" as a valid use, but "the status bar shows an alarm icon until the notification is delivered". It needs the exact permission and otherwise falls back to `bestEffort`.
- **[V]** Inexact alarms on Android 12+: "the system invokes the alarm within one hour of the supplied trigger time, unless any battery-saving restrictions are in effect such as battery saver or Doze" ([Android alarms guide](https://developer.android.com/develop/background-work/services/alarms)).
- **[V]** If the user revokes exact-alarm access, "your app stops, and all future exact alarms are canceled". When it is granted, the system broadcasts `ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED` (same source).

### 1.4 Reboot, force-stop and app updates
- **[V]** expo-notifications declares `RECEIVE_BOOT_COMPLETED` and receivers for `BOOT_COMPLETED`, `REBOOT`, `QUICKBOOT_POWERON` and `MY_PACKAGE_REPLACED`, and re-arms scheduled notifications on those events ([manifest on main](https://github.com/expo/expo/blob/main/packages/expo-notifications/android/src/main/AndroidManifest.xml)). It has **no `TIMEZONE_CHANGED`/`TIME_SET` receiver**.
- **[V-3p]** On Android 8–14, **Force stop deletes all of the app's AlarmManager alarms, and they do not come back when the app is relaunched.** expo-notifications keeps its own store, so `getAllScheduledNotificationsAsync()` can still list alarms the OS has already dropped ([SparkyFitness #3738](https://github.com/CodeWithCJ/SparkyFitness/issues/3738), [CommonsWare](https://commonsware.com/community/t/android-app-crash-behavior/346), [plus_plugins #421](https://github.com/fluttercommunity/plus_plugins/issues/421)). **UNVERIFIED against expo's current code. Treat it as true.**
- **[V]** Android 15 cancels all pending intents when an app enters the stopped state. "When the user's actions remove the app from the stopped state, the ACTION_BOOT_COMPLETED broadcast is delivered", so expo's boot receiver re-arms alarms. Also: "the system temporarily disables all the app's widgets" until the next launch ([Android 15 behavior changes](https://developer.android.com/about/versions/15/behavior-changes-all)).
- **[V]** iOS: a user force-quit stops **background tasks** ("You can't" resume in the background; Quinn, Apple DTS; [forum 119758](https://forums.developer.apple.com/thread/119758)). Already-scheduled **local notifications still fire**, because the system delivers them (see §0.1).

### 1.5 Background execution
- **[V]** `expo-background-task` uses **WorkManager** on Android and **BGTaskScheduler** on iOS, with **one worker** for all JS tasks. `minimumInterval` is in minutes (default 12 h, minimum 15 min, inexact). Tasks run only with enough battery and **a network connection**. "On iOS, short intervals are often ignored — the system typically runs background tasks during specific windows, such as overnight." It does not work on the iOS simulator. `triggerTaskWorkerForTestingAsync()` works in debug builds only ([Expo BackgroundTask](https://docs.expo.dev/versions/latest/sdk/background-task/)).
- **[V]** Source on main: the iOS side submits a `BGProcessingTaskRequest` with `requiresNetworkConnectivity = true` and `requiresExternalPower = false`; the Android side uses `NetworkType.CONNECTED` and periodic work with `CANCEL_AND_REENQUEUE` ([iOS scheduler](https://github.com/expo/expo/blob/main/packages/expo-background-task/ios/BackgroundTaskScheduler.swift), [Android scheduler](https://github.com/expo/expo/blob/main/packages/expo-background-task/android/src/main/java/expo/modules/backgroundtask/BackgroundTaskScheduler.kt)).
- **[V]** Apple: processing tasks "can take minutes to complete" ([BGProcessingTaskRequest](https://developer.apple.com/documentation/backgroundtasks/bgprocessingtaskrequest)). They run when "the user is not likely to be using the device", and can be killed for CPU use (an 80%-over-60-s limit was reported in [forum 690666](https://developer.apple.com/forums/thread/690666)). `addExpirationListener` (iOS) lets the task save state before it is stopped.
- **[V]** Android 16 changes JobScheduler/WorkManager **runtime quotas** based on the standby bucket and on whether the job started while the app was visible ([Android 16 changes](https://developer.android.com/about/versions/16/behavior-changes-all)). Keep background jobs short and resumable.
- **[V]** iOS 26 `BGContinuedProcessingTask` is only for work the user starts in the foreground, with a system Live Activity showing progress ([Apple](https://developer.apple.com/documentation/backgroundtasks/bgcontinuedprocessingtask)). Not useful for proactive drafting.

### 1.6 On-device models in the background (affects the model-agnostic port)
- **[V-3p]** Apple Foundation Models: `rateLimited` "will only happen if your app is running in the background and exceeds the system defined rate limit". In the background, prefer non-streaming `respond(to:)` ([Rudrank Riyam](https://x.com/rudrankriyam/status/1937784589835010371), [OS 27 primer](https://deployedwork.com/writing/apple-foundation-models-primer)). The OS 27 primer says foreground on-device requests have no quota.
- **[V]** ML Kit GenAI (Gemini Nano): calls from the background, including from a foreground service, "may be blocked by AICore", giving `BACKGROUND_USE_BLOCKED` ([ML Kit GenAI overview](https://developers.google.com/ml-kit/genai)).
- **Consequence:** background drafting must go to a **hosted** provider through the relay. On-device providers draft only while the app is in the foreground. The `ModelProvider` capability descriptor needs a `backgroundEligible: boolean` field (see §7).

### 1.7 Widgets
- **[V]** `expo-widgets` (SDK 58) builds "Android and iOS home screen widgets and iOS Live Activities using Expo UI components" (SwiftUI on iOS, Jetpack Compose on Android). It is not in Expo Go. Its config plugin sets up the **App Group** (`group.<bundleId>` by default). Widget code runs in an **isolated runtime**: no hooks, no async, no app state, and all data arrives through props (`updateSnapshot`, `updateTimeline`). Images go in the shared `widgetsDirectory`. Interactive buttons need iOS 17+ ([Expo Widgets](https://docs.expo.dev/versions/latest/sdk/widgets/)).
- **[V]** **Timelines (`updateTimeline`/`getTimeline`), configurable widgets and Live Activities are iOS-only. On Android, only `updateSnapshot`.** Android supports a subset of components (Box, Column, Row, Text, Image, Button, LinearProgressIndicator…). Android widgets are opt-in via `enableAndroid: true`.
- **[V]** WidgetKit refresh budget: "typically includes from 40 to 70 refreshes" a day for a frequently viewed widget. Reloads made while the app is in the foreground don't count ([Apple: Keeping a widget up to date](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date)).
- **[V]** `expo-sqlite` can put a DB in an App Group shared container (`Paths.appleSharedContainers`) ([Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/)). **We should not do this**: the widget should never see the encrypted health DB. Pass a minimal, non-sensitive snapshot instead.

### 1.8 Notification presentation and permissions
- **[V]** expo-notifications trigger types: `DATE`, `TIME_INTERVAL` (repeating needs ≥ 60 s on iOS), `DAILY`, `WEEKLY` (weekday 1 = Sunday), `MONTHLY`, `YEARLY`, and `CALENDAR` (iOS only, maps to `UNCalendarNotificationTrigger`, with an optional `timezone`). Also `getNextTriggerDateAsync`, `getAllScheduledNotificationsAsync`, `cancelScheduledNotificationAsync`, `getPresentedNotificationsAsync`, and `useLastNotificationResponse`/`getLastNotificationResponse` for cold-start deep links ([Expo notifications](https://docs.expo.dev/versions/latest/sdk/notifications/)).
- **[V]** iOS `interruptionLevel`: `passive | active | timeSensitive | critical`. Time Sensitive "can break through system controls such as Notification Summary and Focus. The user can turn off the ability" ([Apple](https://developer.apple.com/documentation/usernotifications/unnotificationinterruptionlevel/timesensitive)). It needs the `com.apple.developer.usernotifications.time-sensitive` entitlement. **[V-3p]** No Apple approval is needed; without the entitlement it falls back to active ([WWDC21 10091](https://developer.apple.com/videos/play/wwdc2021/10091/); community PRs).
- **[V]** Provisional authorization delivers quietly into Notification Center with Keep / Turn Off buttons. Apple recommends asking for permission *in context*, e.g. after the first reminder is set up ([Apple: Asking permission](https://developer.apple.com/documentation/usernotifications/asking-permission-to-use-notifications)).
- **[V]** Android channels have `lockscreenVisibility` (`AndroidNotificationVisibility`). iOS category options include `showTitle`/`showSubtitle` when previews are hidden ([Expo notifications](https://docs.expo.dev/versions/latest/sdk/notifications/)).
- **[V]** `Notifications.registerTaskAsync` (background JS on notification): "Only on Android, the task also runs in response to a notification action tap when the app is backgrounded or terminated", and when terminated, only *remote* headless notifications trigger it. So **on iOS, a non-foreground action button cannot run our JS reliably.** Consequence: every notification action opens the app (see §4.6).

### 1.9 Encrypted DB access from the background
- **[V]** SecureStore `AFTER_FIRST_UNLOCK[_THIS_DEVICE_ONLY]`: the item can't be read "after a restart until the device has been unlocked once", and is "useful if you need to access the item when the phone is locked". `WHEN_UNLOCKED*` items are readable only while the device is unlocked ([Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)). `ALWAYS*` is deprecated. (The doc's flattened layout makes it look as if `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` is deprecated; read in order, the note belongs to `ALWAYS`. **[UNVERIFIED]**, confirm in the typings.)
- **[V]** `expo-sqlite` supports `useSQLCipher: true` through its config plugin.
- **Consequence:** a background task usually runs while the phone is locked. If the SQLCipher key is stored `WHEN_UNLOCKED`, **every background task fails.** Store the DB key as `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. This is the same protection class iOS gives most app data by default (Complete Until First User Authentication; **[UNVERIFIED]** for expo-sqlite's file). A user-owned E2E backup handles device migration, so `THIS_DEVICE_ONLY` costs nothing. *Owner: the local-DB/privacy researcher; recorded here as a hard requirement from proactive.*

### 1.10 Anthropic Batch API (option the server design used)
- **[V-3p]** 50% discount, most batches finish within 1 h (24 h maximum), results kept **29 days**, and batches are **not ZDR-eligible** ([Claude batch processing docs](https://platform.claude.com/docs/en/build-with-claude/batch-processing), via search summaries).
- **Recommendation: don't batch user content in the local-first design.** It parks health-adjacent prose at the provider for 29 days and makes the relay track batch IDs. A real-time Sunday Letter call for each user each week is a tiny cost (≤ 2 attempts per week, see §5). Revisit only if spend data says otherwise.

---

## 2. Server design → local design: parity table

| Concern | Server design (PLAN / 03-review) | Local design | Parity |
|---|---|---|---|
| Trigger detection | pg_cron + SQL over server tables | `planProactive()` over local SQLite, run on every relevant write, on foreground, and in the background task | **Better**: reacts within ms of the state change |
| Send-time validation (stale drafts) | Check at send: no new messages since the draft, loop still open | (a) Stale notifications are **cancelled immediately** when local state changes (reconcile). (b) Postcard text is validated at **read time** against a `contextHash` | **Better**: validation happens later and with fresher data |
| Quiet hours, caps, backoff | Server SQL with `UNIQUE(user, local_date, slot)` | Same rules in a pure function; backoff is *projected* (assume every note is ignored) so the schedule is already correct if the app is never opened again | **Equal** |
| Time zones / DST | Tz-bucket cron | Device local time; iOS calendar triggers float with the device zone; Android fixed with a tz-change reconcile (§4.4) | **Equal** (Android: first fire after travel may be at the old local time unless reconciled) |
| LLM text for notes | Nightly batch draft + Haiku touch at send | Bundle-draft in foreground or background (one structured call for the next 36 h); else generate on open (stream); else template | **Equal quality, lower cost**: only notes that will actually show get drafted |
| Lock-screen text | Content-free by default; detailed opt-in | Same. Detailed text = template + because-line, upgraded to drafted text in place (same id replaces) | **Equal** |
| Sunday Letter | Nightly Batch API draft, push on Sunday | Background draft overnight Sat→Sun (BGProcessing windows fit overnight well), else streamed "handwriting" on open, else a deterministic skeleton; local weekly notification | **Equal** (latency is hidden by the handwriting animation) |
| Supply / PA alerts | Server cron | Pure date math + local notifications; zero network, zero LLM | **Equal** (works offline, so **better**) |
| Delivery reliability | APNs/FCM high-priority push | OS-scheduled local notifications; iOS fires even after force-quit; Android needs reconcile-on-start + exact-alarm opt-in | iOS **equal**; Android **slightly weaker** on aggressive OEMs (§9) |
| Crisis-window suppression | Server flag checked at send | Local flag → reconcile cancels all non-safety notes **immediately** | **Better** |
| Cost / infra | pgmq, pg_cron, scheduler fn, Expo push, receipts sweep, push_tokens table | None. No push tokens, no APNs/FCM credentials needed for v1 | **Better** (free-first) |

---

## 3. Architecture

```
packages/core/src/proactive/            (pure TS, no I/O; owned by W5, ports frozen by O)
  triggers/registry.ts   TriggerKind -> TriggerSpec {priority, channel, tier, quietHoursExempt, template, validate}
  plan.ts                planProactive(state, now, tz, settings) -> Plan
  budget.ts              selectWithinBudget(candidates, cap=56)
  backoff.ts             projectBackoff(candidates, ignoredCount)
  quiet.ts               quiet-hours windows (handles midnight wrap, rough-day shift)
  supply.ts              runout and PA math
  week.ts                WeekDigest builder for the Sunday Letter
  similarity.ts          MinHash anti-repetition
packages/core/src/ports/
  NotificationScheduler  { list(): ScheduledRef[]; schedule(req); cancel(id); cancelAll(); permissions() }
  BackgroundRunner       { register(intervalMin); onRun(handler) }
  WidgetSurface          { publish(snapshot: WidgetSnapshot) }
  Clock, TimeZoneSource  (injected; property tests use fakes)
apps/mobile/src/adapters/notifications/  expo-notifications adapter + reconcile()
apps/mobile/src/adapters/background/     expo-background-task adapter (one task: "slowglass.tick")
apps/mobile/src/adapters/widget/         expo-widgets adapter
apps/mobile/src/features/proactive/      Doormat UI, Sunday Letter UI, settings
```

Design patterns:
- **Strategy + Registry** for trigger kinds. The gamification spec can add kinds (e.g. a brumation wake-up) by registering a `TriggerSpec`, without touching the planner.
- **Pure core / imperative shell.** `planProactive` and `reconcile` are total functions returning `Result<Plan, ProactiveError>`. Adapters catch platform exceptions at the boundary and map them into a typed taxonomy: `PermissionDenied | ExactAlarmUnavailable | SchedulerQuotaExceeded | PlatformError | ModelUnavailable | OfflineError | BudgetExhausted`.
- **Single-flight + debounce** (500 ms) around reconcile, so concurrent writes can't interleave scheduling calls. Stable ids make it idempotent anyway on iOS (replace semantics).

### 3.1 Data model (local SQLite, SQLCipher; extensible)

```sql
-- what we planned and what we told the OS (source of truth for reconcile)
proactive_slot(
  id TEXT PRIMARY KEY,          -- stable: sha1(kind|entity_id|local_date|slot) -> base32, <= 64 chars
  kind TEXT NOT NULL,           -- 'shot_day'|'shot_eve'|'supply_runout'|'pa_lapse'|'visit_prep'|'thread_followup'|'pattern'|'sunday_letter'|... (registry-extensible)
  entity_id TEXT, fire_at_utc INTEGER NOT NULL, local_date TEXT NOT NULL, tz TEXT NOT NULL,
  priority INTEGER NOT NULL, channel TEXT NOT NULL,
  because_code TEXT NOT NULL,   -- deterministic, renders the "because..." line in-app
  context_hash TEXT NOT NULL,   -- hash of the inputs that justify this note
  status TEXT NOT NULL,         -- planned|scheduled|delivered|opened|dismissed|cancelled|expired
  draft_id TEXT REFERENCES proactive_draft(id)
);
CREATE INDEX proactive_slot_fire ON proactive_slot(status, fire_at_utc);

proactive_draft(
  id TEXT PRIMARY KEY, slot_id TEXT, model_ref TEXT,  -- provider:model:prompt_version (model-agnostic)
  context_hash TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER, validated_at INTEGER
);

proactive_feedback(kind TEXT, at INTEGER, action TEXT)  -- 'fewer'|'stop'|'opened'|'ignored'

sunday_letter(
  week_start_local TEXT PRIMARY KEY, digest_hash TEXT, state TEXT, -- pending|drafting|ready|read
  body TEXT, model_ref TEXT, approvals_json TEXT, partial_body TEXT, attempts INTEGER
);
```

"Notes on the Doormat" in-app = `proactive_slot` rows with status `delivered|opened` joined to drafts. Users can keep a postcard. Feedback rows drive backoff and "fewer like this".

---

## 4. The planner and reconcile (algorithms + complexity)

### 4.1 `planProactive(state, now, tz, settings)`
1. **Collect candidates** from each registered trigger over horizon H (default 14 days; 8 weeks for Shot Day): Shot Day/eve from the dose schedule; supply runout (§6); PA lapse; Visit Brief prep (T-5, T-4, T-3 before an appointment); open threads with `due_at`; asked-for follow-ups; patterns above threshold (e.g. "day 2 tomorrow" if nausea peaked on day 2 in ≥ 3 of the last 5 cycles); the Sunday Letter. Cost: O(T + S + A + P + W), where each term is a small count (open threads, supplies, appointments, pattern rows, weeks in horizon). In practice n ≤ ~200.
2. **Filter by eligibility** (O(1) each): opt-in, tier (free = Shot Day + supply/PA only), "stop these" kinds, crisis-suppression window (all non-safety kinds dropped), entity still open.
3. **Place in time** (O(1) each): the user's preferred slot times, pushed out of quiet hours. Quiet hours can wrap midnight. They shift +60 min on mornings after a logged rough day (product to confirm the number). Exempt kinds keep their time: Shot Day at the user-chosen time, and supply/PA, which are moved to the morning edge instead of firing inside quiet hours.
4. **Per-day caps** with `Map<localDate, count>`, O(1) per candidate: doormat kinds ≤ the user setting (0–2) per day. Shot Day, supply and the letter don't count toward the cap.
5. **Projected backoff** (O(n) over candidates sorted by time): *assume every future note is ignored.* After 2 ignored → halve (drop every other doormat candidate); after 4 → only Shot Day + safety kinds. "Ignored" here = the *projected* count plus the real count of `delivered` and not `opened` since the user last replied. This makes the schedule automatically correct if the user never comes back, and it naturally bounds the number of pending notes (usually ≤ 6 doormat notes are ever pending).
6. **Budget** (`selectWithinBudget`): sort by (priority, fire_at) and take until 56. O(n log n). Priorities: P0 safety (supply runout, PA lapse) > P1 Shot Day (day-of) > P1 Shot eve (next 2 weeks only) > P2 Sunday Letter, Visit prep > P3 doormat notes. Typical total: 8 Shot Day + 2 eve + ≤ 4 supply/PA + 1–2 letter + ≤ 3 visit + ≤ 6 doormat ≈ **≤ 25**, so the 56 cap is a safety net, not a constraint.
7. **Anti-repetition** for any pre-drafted body (§4.5).

Output: `Plan = { slots: ProactiveSlot[], horizonEnd }`, with stable ids.

### 4.2 `reconcile(plan, scheduled)`
- Build `Map<id, ScheduledRef>` from `getAllScheduledNotificationsAsync()` (m ≤ 56): O(m).
- For each planned slot: missing → schedule; present with a changed (fire_at, content, channel) → re-schedule with the same id (replace); present and equal → skip. For each scheduled id not in the plan → cancel. O(n + m) time, O(n + m) space.
- **Android cold start:** force-stop desync (§1.4) means `list()` can't be trusted on Android 8–14 after a force stop. On **every Android cold start**, do `cancelAll()` followed by a full schedule. That is ≤ 56 native calls, a few tens of ms **[UNVERIFIED timing]**. Warm foregrounds use the diff.
- Persist `proactive_slot.status = scheduled` only after the native call resolves. On failure, record a typed error and retry on the next tick. Notifications are never half-recorded.

### 4.3 When reconcile runs (event-driven, debounced)
App foreground (`AppState → active`); after any ledger write that affects triggers (shot log, supply edit, appointment, thread open/close, check-in that flips a pattern, settings change, crisis flag); a time-zone change detected on foreground (compare the stored tz with the current device tz); notification or exact-alarm permission changes; and inside the background task.

### 4.4 Time zones and DST
- Store `fire_at` as **local wall time + tz** in the plan. Compute the UTC instant at schedule time.
- iOS: use `CALENDAR` triggers built from date components with no fixed timezone, so they **float** with the device zone. (`UNCalendarNotificationTrigger` semantics **[V]**; floating behaviour when `timezone` is omitted is **[UNVERIFIED]**, so test it.)
- Android: `DATE` triggers are absolute instants, and expo has no tz-change receiver ([V], §1.4). Reconcile on foreground and in the background task when the tz changes. Residual gap: a traveller who never opens the app gets the first reminder at the old local time.
- **Property tests** (fast-check, injected `Clock`/`TimeZoneSource`): US DST 2027-03-14 and 2027-11-07 (America/New_York, America/Los_Angeles); Shot Day at 02:30 on the spring-forward day (nonexistent time → roll forward); 01:30 on fall-back (ambiguous → first occurrence); quiet hours 22:00–07:00 across midnight; tz hop LA→NYC mid-week; the plan never exceeds 56; plan(plan(state)) stays stable (idempotency); and no doormat note ever falls inside quiet hours or a crisis window.

### 4.5 Anti-repetition locally (parity with "blocking similarity check")
- Keep a local utterance ledger (last ~200 Hollis lines plus all postcards).
- **Default (offline, model-free):** character 3-gram shingles → MinHash signature with k = 64. Estimated Jaccard ≥ 0.6 → reject and regenerate (or fall back to another template variant). Signing is O(L) per text; comparison is O(k·N) = 64 × 200 = 12.8k integer ops; storage is 64 × 4 B × 200 ≈ 51 KB.
- **If an embedding provider is configured** (via the model-agnostic port, hosted through the relay or on-device): cosine ≥ 0.9 (same threshold as the concept). N = 200 vectors × d = 384–1024 means brute force is O(N·d) ≤ 205k FLOPs, which needs no index. Vectors live in the encrypted DB.

### 4.6 Notification UX details
- **Channels (Android)** / thread identifiers (iOS): `shot_day` (HIGH, lockscreen PRIVATE), `supply` (HIGH, PRIVATE), `doormat` (DEFAULT, PRIVATE), `letter` (DEFAULT, PRIVATE). Users can tune each channel in the OS.
- **Default text (content-free):** title "Slowglass", body "Hollis left a note on the doormat." / "It's a bench day." (Shot Day; copy is W4/W6's call, but it must not name a drug, dose or condition). **Detailed opt-in:** template + because-line, then upgraded to the drafted text when available (same id → replace).
- **Interruption levels (iOS):** Shot Day and supply/PA → `timeSensitive` (entitlement in app config; users can turn it off). Doormat → `active`. Letter → `passive` or `active` (user setting).
- **Actions:** all actions open the app (`opensAppToForeground: true`), because iOS can't reliably run our JS for background actions (§1.8). "Fewer like this" and "Stop these" live on the in-app postcard, as the concept already specifies. Android-only quick actions (e.g. "Snooze 1 h") are optional, via `registerTaskAsync`.
- **Detecting ignored vs opened:** an open = a notification response or opening the Doormat. Ignored = `delivered` and never opened by the next fire of the same kind. `getPresentedNotificationsAsync()` shows what is still sitting in the tray.
- **Permission timing:** ask in context, right after the user sets their Shot Day in the Sitting ("Want Hollis to remind you the evening before?"), as Apple recommends. Optionally start with **provisional** authorization so the first notes arrive quietly. Android: create channels first, then request. Exact alarm: a separate, later, optional settings toggle "On-time Shot Day reminders (Android)" that explains why.

---

## 5. Feature designs

### 5.1 Shot Day reminders (free; safety-adjacent)
- **Schedule:** explicit one-off occurrences for the **next 8 weeks** (8 slots) plus the evening-before for the next 2 weeks (2 slots), not a single repeating WEEKLY trigger. A one-off can be skipped or moved for one week when the user logs early, shifts their day, pauses, tapers, or says "I've stopped". The horizon is extended on every foreground and background tick. Daily-pill users get their chosen Week Ring close-day instead.
- **Why not repeating:** a repeating WEEKLY uses 1 slot, but it can't skip a single occurrence without the app running at the right moment. Correctness ("don't remind me, I already did it") matters more than saving 9 slots.
- **After 8 weeks with no app open:** reminders stop. That is respectful, and consistent with "no guilt". Product may choose a single repeating WEEKLY fallback anchor after the horizon instead; **decision for product** (it would fire even if the user stopped the medicine without telling us).
- **Android timing:** `delivery: 'bestEffort'`, which is exact if the user granted `SCHEDULE_EXACT_ALARM`, otherwise within about 1 h (outside Doze). Don't use `'alarmClock'` by default: its persistent alarm icon (and the system "next alarm" display) is a privacy leak. Offer it only behind an explicit "alarm-style reminder" toggle. **[UNVERIFIED]** whether Android also shows the next `setAlarmClock` time on the lock screen; test on a Pixel.
- **The ring and log** stay in-app (the 40-second Ring ritual). The notification only invites.

### 5.2 Supply Crate alerts (free; safety feature; zero LLM, zero network)
- **Running count**, maintained in O(1): `on_hand_doses` is decremented on each shot log and set on each refill or count edit. A nightly or tick repair recount (O(d) over doses since the last count) guards against drift.
- `runout_date = next_dose_date + (on_hand_doses − 1) × interval_days` (weekly injectables: 7; pills: 1; pens with multiple doses: doses = pens × doses_per_pen − used).
- Alerts: `runout − 7 d` (concept) at the user's morning slot; `pa_expiry − 14 d` (concept). **Proposal:** a single gentle follow-up at T-3 if not marked "handled", because it is a safety feature. Product to approve.
- Re-planned on every shot log or supply edit (same id → replace).
- In-app "draft a pharmacy/insurer call script" calls the model on demand (via the port), with an offline template fallback.

### 5.3 Notes on the Doormat (members; up to 0–2/day; opt-in)
- **Triggers** are exactly the concept's valid list. **No "just checking in" kind exists in the registry**, so the planner can't produce one (enforced by type, plus a unit test over the registry).
- **Text pipeline (three tiers, never blocking):**
  1. **Bundle pre-draft** (foreground on open, or background tick): one structured-output call drafts all doormat notes firing in the next 36 h. It is one request per bundle (shared cached prefix: persona + house rules), it returns `[{slot_id, body}]`, and each item's `context_hash` is stored.
  2. **Read-time validation:** when the postcard opens, recompute the slot's `context_hash` (thread still open, no newer user message on that thread, pattern still above threshold, not in a crisis window). On a match, show the draft. On a mismatch, either **drop the note silently** (trigger no longer valid) or **regenerate streamed** (trigger valid, context changed). Haiku-class TTFT is about 1 s, hidden by the postcard "arriving" animation.
  3. **Offline or model unavailable:** a deterministic template variant chosen by `because_code`, with MinHash-checked variety. A note never shows as empty.
- **Cost:** notes the user never opens are never generated (lazy tier). That is cheaper than the server's draft-everything nightly batch, even without the batch discount.

### 5.4 The Sunday Letter
- **Notification:** a local `CALENDAR`/`WEEKLY` trigger, Sunday at the user's chosen time (default 09:00, after quiet hours). It is content-free and **does not depend on the letter being ready.** **First letter:** a one-off `DATE` at install + 7 days, which ties into the day-7 paywall. *Product to confirm* whether the first letter is install-anchored or the first Sunday ≥ day 7.
- **WeekDigest** (pure, O(r) over the week's rows, r ≈ tens to hundreds): doses and sites, check-in aggregates, pattern cards above threshold, threads opened and closed, Field Notes changed this week (pencil candidates), episode summaries, plants and rituals. `digest_hash` covers only letter-relevant fields.
- **"What I noted this week"** (approve or reject memory changes) is built **deterministically from local Field Notes rows**. The model writes only the prose around it, so model failure never blocks memory approval.
- **Generation windows, in order:**
  1. **Background:** the tick after Saturday 18:00 local. BGProcessing tends to run overnight, which fits this. Hosted provider only (§1.6). The call is non-streaming, with a 25 s per-call timeout and `addExpirationListener` saving `partial_body`.
  2. **Foreground:** on the first open on or after Sunday, if `state != ready` or `digest_hash` changed in a letter-relevant way, stream it as **handwriting being inked**. The animation turns latency into the ritual.
  3. **Offline:** a deterministic skeleton (opening line, the week's facts in Hollis's template voice, the approvals list), marked "Hollis will finish this when you're back online". It is upgraded in place later.
- **Bounded cost:** ≤ 2 generation attempts per week (`attempts` column), then the template plus a "write it again" button. The relay should give "scheduled artifacts" (letter, bundle drafts) a **separate allowance from chat** in its per-install bucket, so a heavy chat week never blocks the letter. *Interface note for the rate-limit researcher.*

### 5.5 Home-screen widget (`expo-widgets`)
- **Snapshot props** (no health data by default; "Discreet" mode): Hollis pose id, ring count, glasshouse light phase, next-bench-day **weekday** (absolute, e.g. "Thu", never "Shot Day in 2 days"), and a doormat flag ("a note is waiting"). A "Detailed" opt-in adds "Shot Day" wording and the supply runout weekday. Images (pre-rendered Hollis poses, see 05-asset-pipeline) are written once into `widgetsDirectory`.
- **iOS:** `updateTimeline` with entries at each local midnight for 7 days, plus the Shot Day morning (pose change). That is about 8 entries a week, far under the 40–70/day budget.
- **Android:** `updateSnapshot` only (no timelines). Publish on every foreground, every reconcile, and every background tick. Absolute dates mean a stale snapshot is still *true*. On Android 15, a force-stop greys the widget until the next launch ([V]).
- Tap → deep link to the Bench (route allowlist, per 03-review).
- **Not** sharing the SQLite DB with the extension: it keeps the SQLCipher key out of the widget process and keeps health data off the home screen.
- Live Activity for Shot Day (v1.1 in the concept): `expo-widgets` can start one locally with no push ([V]). Defer, as planned.

---

## 6. Background task ("slowglass.tick")
- One registered task (expo runs all JS tasks through one worker anyway), `minimumInterval: 360` (6 h; treated by the OS as a hint).
- **Steps** (each idempotent, time-boxed, resumable; stop at the first expiration signal):
  1. Open the DB (key is AFTER_FIRST_UNLOCK; if the key is unavailable, i.e. before first unlock, exit `Success` with no work).
  2. `planProactive` → `reconcile` (extends horizons, fixes tz drift).
  3. Publish the widget snapshot.
  4. If online, the user is a member, a hosted provider is configured, and the relay allowance allows it: bundle-draft doormat notes for the next 36 h.
  5. If it is after Saturday 18:00 local and the letter is not ready: draft the Sunday Letter.
  6. Housekeeping: repair the supply recount; expire old slots.
- **Return `Failed` only on unexpected errors** (typed). Network or model errors are expected, so return `Success` and let the foreground path cover them.
- **Attestation caveat:** if the relay requires App Attest / Play Integrity assertions on each call, check whether those APIs work in a background task. **[UNVERIFIED]** If not, mint a short-lived (≤ 24 h) relay session token in the foreground and use it for background calls. *Hand-off to the rate-limit/abuse researcher.*

---

## 7. Model-agnostic hooks (for the ModelProvider port)
- Proactive drafting is a **use-case** (`DraftDoormatBundle`, `WriteSundayLetter`), not a provider call. It needs these capabilities: `structuredOutput` (bundle), `streaming` (letter in foreground), `contextTokens ≥ ~16k` (WeekDigest + persona), and the new **`backgroundEligible`**: hosted = true; Apple FM = rate-limited in the background; Gemini Nano = blocked in the background.
- The router picks the best provider whose capabilities satisfy the use-case in the current execution context (foreground or background). If none qualifies, it returns `Err(ModelUnavailable)` and the caller uses the template tier. **No proactive feature ever hard-fails on model choice.**
- `model_ref` (provider:model:prompt_version) is stored on every draft and letter, for "Why that?" receipts and eval-gated swaps.
- Evals: the existing `proactive.yaml` suite (≥ 85%: not creepy, cites a real trigger, short, respects bans) runs per provider. A provider swap is gated on it.

---

## 8. Testing
- **Unit / property (Vitest, packages/core):** planner invariants (§4.4), budget ≤ 56, backoff projection, the free-tier filter, crisis suppression, supply math (pens × doses, refills, early/late logs), MinHash thresholds, WeekDigest determinism (same rows → same hash).
- **Adapter (Jest + mocked expo-notifications):** reconcile diff (add/replace/cancel), Android cold-start rebuild path, typed error mapping, permission states (granted, denied, provisional, exact-alarm denied).
- **Device (manual + Maestro where possible):** a debug-only "Scheduled notifications" screen listing `getAllScheduledNotificationsAsync()` against the plan, which Maestro asserts on. Real fires on an Android emulator and a physical iPhone. Background task via `triggerTaskWorkerForTestingAsync()` (debug) and `adb shell cmd jobscheduler run -f` ([V]). A force-stop test on an Android 14 emulator (alarms gone → re-armed on relaunch by cold-start rebuild). A force-stop test on Android 15+ (BOOT_COMPLETED re-arm).
- **OEM check:** one Samsung and one Xiaomi/OnePlus device (or Firebase Test Lab free quota **[UNVERIFIED] free-tier limits**) for delivery latency with and without exact alarms ([dontkillmyapp.com](https://dontkillmyapp.com)).

---

## 9. Residual gaps vs a push server (honest list) and mitigations

| Gap | Severity | Mitigation |
|---|---|---|
| Android OEM battery killers (Xiaomi, Huawei, some Samsung) delay or drop alarms; FCM high-priority push is more robust there | Medium (Shot Day timing) | Exact-alarm opt-in; in-app "reminders not arriving?" help linking to the OEM battery settings (dontkillmyapp); cold-start rebuild. **Not** adding push (it would require storing device tokens and schedules server-side, which breaks local-first). |
| Android first reminder after a tz change fires at the old local time if the app isn't opened | Low | Reconcile on foreground and background tick; iOS floating calendar triggers |
| No new note text if the app hasn't run since the trigger appeared (e.g. a pattern appears only after a check-in, which is itself an app open, so this is mostly moot) | Low | Triggers come from user actions in the app, so the app is open when they appear; the background tick covers the rest |
| Schedule horizon (8 weeks Shot Day, 14 days others) ends if the app is never opened | Low (arguably correct) | Background tick extends it; optional repeating WEEKLY anchor (product decision) |
| Multi-device (iPad later) needs sync | Deferred | The user-owned E2E backup/sync design (other researcher) would carry `proactive_slot` state |
| iOS can't run JS for background notification actions | Low | All actions open the app; feedback lives on the postcard |

**Load balancing:** not applicable to proactive. There is no fan-out server; each device schedules its own notifications. The only network use is the relay calls for drafts, which are spread naturally by OS background windows and app opens (no 09:00 thundering herd, unlike a cron fan-out).

---

## 10. Recommendations (checklist)
1. Remove `scheduler` and the push pipeline (push_tokens, Expo push, receipts sweep) from v1. W5's "scheduler" becomes `packages/core/src/proactive` plus the mobile adapters. *(Orchestrator: ownership change in 03-plan.)*
2. Native deps to add before the dependency freeze: `expo-notifications`, `expo-background-task` (+ `expo-task-manager`), `expo-widgets` (+ `@expo/ui`), the time-sensitive entitlement, and the Android `SCHEDULE_EXACT_ALARM` permission (not `USE_EXACT_ALARM`). Set `expo-sqlite` `useSQLCipher: true` with the key in SecureStore `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`.
3. Cap pending notifications at 56, with a priority allocator. Use stable ids, diff reconcile, and a full rebuild on Android cold start.
4. Content-free lock-screen text by default. The LLM writes only in-app prose, with the three tiers (pre-draft → read-time validate / stream → template).
5. The Sunday Letter notification is independent of letter readiness. Memory approvals are deterministic. ≤ 2 generation attempts a week. No Batch API.
6. Widget via `expo-widgets` on both platforms, using absolute-date phrasing and Discreet mode by default; never share the DB with the extension.
7. Add `backgroundEligible` to the ModelProvider capability descriptor. Have the relay give scheduled artifacts their own allowance. Verify whether attestation works in the background.
8. Product decisions needed: first-letter anchor (install + 7 d vs Sunday); a Shot Day fallback anchor after 8 weeks; the supply T-3 follow-up; the rough-day quiet-hours shift (+60 min); the crisis suppression window length (proposal: 72 h).

## Sources
- Expo Notifications (SDK 58): https://docs.expo.dev/versions/latest/sdk/notifications/
- Expo BackgroundTask: https://docs.expo.dev/versions/latest/sdk/background-task/ ; source: https://github.com/expo/expo/blob/main/packages/expo-background-task/ios/BackgroundTaskScheduler.swift , https://github.com/expo/expo/blob/main/packages/expo-background-task/android/src/main/java/expo/modules/backgroundtask/BackgroundTaskScheduler.kt
- expo-notifications Android manifest: https://github.com/expo/expo/blob/main/packages/expo-notifications/android/src/main/AndroidManifest.xml
- Expo Widgets: https://docs.expo.dev/versions/latest/sdk/widgets/
- Expo SecureStore: https://docs.expo.dev/versions/latest/sdk/securestore/ ; Expo SQLite: https://docs.expo.dev/versions/latest/sdk/sqlite/
- Apple: https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app ; https://developer.apple.com/documentation/usernotifications/unnotificationrequest/identifier ; https://developer.apple.com/documentation/uikit/uilocalnotification ; https://developer.apple.com/documentation/usernotifications/unnotificationinterruptionlevel/timesensitive ; https://developer.apple.com/documentation/usernotifications/asking-permission-to-use-notifications ; https://developer.apple.com/documentation/backgroundtasks/bgprocessingtaskrequest ; https://developer.apple.com/documentation/backgroundtasks/bgcontinuedprocessingtask ; https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date ; https://developer.apple.com/videos/play/wwdc2021/10091/
- Apple forums: https://forums.developer.apple.com/thread/119758 ; https://developer.apple.com/forums/thread/690666
- Android: https://developer.android.com/about/versions/14/changes/schedule-exact-alarms ; https://developer.android.com/develop/background-work/services/alarms ; https://developer.android.com/about/versions/15/behavior-changes-all ; https://developer.android.com/about/versions/16/behavior-changes-all
- AOSP alarm cap: https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android10-release/services/core/java/com/android/server/AlarmManagerService.java
- Force-stop reports: https://github.com/CodeWithCJ/SparkyFitness/issues/3738 ; https://github.com/fluttercommunity/plus_plugins/issues/421 ; https://commonsware.com/community/t/android-app-crash-behavior/346 ; https://dontkillmyapp.com
- 64-limit community: https://dev.to/aryansbtloe/medication-reminders-that-actually-fire-local-notifications-the-64-notification-limit-and-supply-2m4h ; https://pub.dev/packages/flutter_local_notifications
- On-device models in background: https://developers.google.com/ml-kit/genai ; https://x.com/rudrankriyam/status/1937784589835010371 ; https://deployedwork.com/writing/apple-foundation-models-primer
- Anthropic batch: https://platform.claude.com/docs/en/build-with-claude/batch-processing
