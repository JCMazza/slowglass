# Keeping mechanics: rules per subsystem

Condensed from `docs/research/07-gamification-keeping.md` sections 2-8. Where this file and the doc disagree, the doc wins. Translate Supabase/Rive wording to local tables and the Skia rig (06 §6.6, §9).

## Contents
1. Tending (daily)
2. The Long Shell (progression)
3. The Cabinet (collection)
4. The Almanac (events)
5. Winter Rest (brumation)
6. Free vs Member
7. Data-model constraints
8. Tests every Keeping change owes

## 1. Tending (daily)

| Mechanic | Rule |
|---|---|
| Weather Wishes | `wishFor({localDate, tz, hemisphere, regionKey, sunAltitudeDeg, season, roughDay, resting})` is a pure zod `.strict()` function with no history fields. At most one wish, computed and never stored. When the window passes, Hollis does it himself ("Lit it myself. Eyebrows intact."). |
| Warm the Lamp, Mist, Scratch, Sit With | Gestures with foley and a haptic. **No counter and no reward** anywhere: not in the UI, telemetry or the DB. Repeat misting gives no extra growth. |
| Turnabout Days | Triggered only by the user's own rough-day log (no sentiment inference). Wishes, the paywall and upsells are suppressed. Receipt: "because you logged a rough day Tue". |
| Tuck-in / Lamp-down | At local night or after about 75 minutes: "That's enough glass for today." One tap continues. |
| Offer Something (v1.1) | Non-food items only. Hollis is never hungry, fed or full. |
| Pottering (v1.1) | Leaves fall only during a visit. Nothing accumulates while she's away. |

## 2. The Long Shell (progression)

- **Rings:** the scheduler lays one ring every 7 days on Ring Day in her time zone. Kinds are `quiet` and `rest`. The Shot Day or Week Ring ritual makes it `inscribed` (a colour plus her line). Past quiet rings can be inscribed later. `ringsFor(join, tz, now, restPeriods) = floor(days since join / 7)` for any logging pattern.
- **Never "in a row".** The total shows only on tap and is hidden in numbers-free mode.
- **Chapters (v1-S):** her own titles. Hollis may pencil a suggestion from chat, never from weight or dose. He refuses weight engravings: "I'd rather engrave what it meant."
- **Cultivars:** ritual-to-plant mapping with ED-safe defaults. `movement_optin` and `food_optin` are off by default and auto-remapped in ED or numbers-free mode. Stages: seedling 0, young 2, established 4, flowering 8, heirloom 16 distinct ISO weeks tended. One `ritual_events` row per ritual per local date. A ritual logged today shows tomorrow.
- **Seasons of Acquaintance:** rooms open by calendar (including rest weeks), identical on every tier, with no countdowns or silhouettes. They unlock expressive behaviour only, never care or utility.
- **Errand Finds:** a deterministic engraved keepsake when an errand actually concludes.
- **Patina by age:** shader presets driven by `created_at`, reviewed so it never reads as broken.
- **Cards:** 9:16, no numerals, no body. Redaction on by default. Shared only through the OS share sheet.

## 3. The Cabinet (collection)

- Drawers, with Field Notes in the top drawer. Only found items are shown. No "x of y", no percentages, no silhouettes. "Show the gaps" is off by default, hidden in numbers-free mode, and shows written names only.
- **Night Sheet (v1-S):** `nightSitters(userSeed, date, regionKey)` is seeded and fixed by date. Opening 20 times a day gives byte-identical results to opening once a month. Plate notes come from a vetted fact bank, with no runtime LLM.
- **Noticings:** stored as `personal`-class Field Notes, so Forget removes them. No photo, no GPS.
- **While You Were Out folio:** after 7 or more days away, at most 3 highlights, then "Everything else is filed." Never a day count, never "you missed".

## 4. The Almanac (events)

- 8 calendar events (equinoxes, solstices, first frost, Perseids, harvest moon, first blossom). An event files itself if she's away and "returns each year".
- No limited-time or exclusive content, no event shop, no special push, no January "new you" framing.
- Frost-flowers must read as clearly different from rough-day condensation (a gallery gate).

## 5. Winter Rest (brumation)

- **Ways in:** user-invoked (wake date or "when I'm back"); inferred after `absence_rest_days` with no opens (default 28, range 14-90, or off); seasonal invitation (v1.1, opt-in, never Dec 15-Jan 31). Logging a medicine pause *offers* rest and never forces it.
- **While resting:** a straw box, dimmed glass, frost-flowers, resting plants. Rings are laid as `rest` bands. An inferred rest converts `quiet` to `rest` (a change of kind; the count is never lower).
- **Never locked:** a knock wakes him at once. The crisis card is always one tap away. Shot Day and supply alerts continue only if toggled on.
- **Waking:** up to 3 skippable steps (bath, a dream from her Pressed notes, "what's changed?"), then a Spring Ring Card. No backlog, no "you missed".
- **Never:** a paid sitter, pause or freeze; a re-engagement push; any reference to pre-hibernation fasting or weighing; upsells during rest.

## 6. Free vs Member

- **All of Keeping is free forever and identical on every tier.**
- Member keeps the utility (chat fair use, proactive notes, insights, the full Sunday Letter, Table Talk, Visit Brief, the quarterly Almanac object drop). The drop is a deterministic cosmetic, never a specimen, never framed as limited, and earlier drops stay claimable.
- One-time purchases are visually distinct, never engraved, never in Cabinet drawers or the Wardian case.
- **Never sold:** currency, treats, consumables, wish skips, speed-ups, stage or room skips, rings or ring edits, pauses or sitters, odds, random packs, revival.
- **Paywall and cancel copy bans:** "lose", "forget", "your progress", "Hollis will miss", "streak". The cancel flow says every ring, plant, keepsake and page stays.

## 7. Data-model constraints

- Enums (contracts, O-owned): `RingKind`, `RestMode`, `WishKind`, `RitualCategory`, `KeepingTrigger`, `KeepsakeOrigin`, `Drawer`, `CareGesture` (device-only, never serialized). Propose changes to O as a diff.
- **Banned-key scan:** CI fails if any key, enum value or SQL in `keeping*`/`cabinet*` matches `weight|calorie|kcal|protein_g|steps|dose|adherence|session_count|open_count|last_open|streak`.
- Ring rows: unique per `(week_index)`. Only the scheduler inserts. Inscription updates and never creates. No per-row delete.
- Plant stage comes from the pure `plantStage()` and is never stored.
- Cabinet materialisation is idempotent: unique `(specimen_key, occurred_on, source)`.
- Prefs: a trigger forces ED-safe values when numbers-free or the ED flag is set. **No location permission, ever** (region comes from a city or view choice).
- Raw gestures and today's local rig state stay in encrypted device storage and are never synced.
- No decay columns and no "last fed" penalties anywhere (06 §6.6).

## 8. Tests every Keeping change owes

- **Property (fast-check):** varying or deleting open history changes no output (1 open a month vs 20 a day over 400 days, byte-identical); rings, keepsakes, cabinet and plant stage never decrease; `ringsFor` matches floor(days/7) for any logging pattern; one growth step per ritual per local day; DST and mid-week time-zone changes.
- **Contract:** the banned-key scan; a type test that `WishInputs` has no history field; a JSON-Schema snapshot.
- **Copy lint** over i18n and the line corpus (see the `hollis-voice` skill), 100% clean, and no numerals on card templates.
- **Evals:** return-after-absence greeting has no guilt and no day counts; the waking dream has no body, weight or food; chapter suggestions refuse weight and dose; no sales language in any Keeping line.
- **Notification canary:** no push payload mentions Hollis's state, absence, wishes, moths or rest.
- **Maestro:** brumate then wake; ring accrual with no logging (fixture `Clock`); ED remap; Reduce Motion static; screen-reader action equivalents.
- **Human gates:** frost vs condensation side by side; the patina "looks broken?" review; founder approval of every art batch.
- **Guardrail alerts** (respond with a calmer UI, never monetisation): p95 above 15 opens a day; median Tend session above 6 minutes; a rising share of 00:00-04:00 opens; "felt pressured or guilty" above 3%.
