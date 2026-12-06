# Keeping: the Slowglass gamification spec (panel synthesis, 2026-12-06)

Sources read: `C:\Users\jchri\Documents\slowglass\docs\PLAN.md`, `...\docs\research\02-concept-slowglass.md`, `...\03-plan-review-and-workstreams.md`, `...\05-asset-pipeline.md`.

## 1. Panel scores (1–10)

| Proposal | Game designer | Ethics / compliance | Product / retention | Art director | Mean |
|---|---|---|---|---|---|
| **A. Turnabout Glasshouse** (care loop) | **9**. Tactile, gives the feeling of being needed. Weather wants feel like Tamagotchi without the guilt. | **8**. The food basket and mirror lines are nudges and need guardrails. A live weather feed adds a privacy surface. | **7**. Strong at the glance and daily scale, weaker over the long arc. | **7**. About 10 new rig states plus a separate droplet layer. Doable on one rig. | 7.75 |
| **B. Cabinet of Slow Wonders** (collection) | **8**. The Night Sheet (moths come only while you sleep) is the best "something happened while I was away" mechanic. | **8**. Set-completion risk is handled well (no silhouettes or counts). Nature noticing has evidence behind it. | **8**. Gives a reason to look again with no guilt attached. | **5**. About 170 items plus a new plate style is a risk for v1. | 7.25 |
| **C. The Long Shell** (progression) | **7**. More a record than play. | **9**. Survives stopping the medicine. Has "because…" receipts and a reward contract enforced in CI. | **9**. Fits the paywall timing, handles discontinuation, and the cards bring in new users. | **7**. Ring arrays and chapter rings are mostly vector and data-bound. | 8.0 |

**Verdict:** merge them.
- **C** is the spine.
- **A** is the daily care loop.
- **B** contributes a lean Night Sheet, the Almanac and the Cabinet drawers. Visitors, seeds, the Wardian case and most motifs move to v1.1.

**Agreed by all four reviewers:**
- Rings are laid by time and the ritual only *inscribes* them. The plan's "one ring per Shot Day" is a disguised medication-adherence streak.
- Nothing in Keeping is stored, computed or sold as a function of app opens.
- Wants are computed in v1 from season and sun position, with no live weather feed.

**Facts behind the decisions:**
- More than half of US adults stop GLP-1s within a year, and 36–47% of those restart ([JAMA Netw Open 2025](https://jamanetwork.com/journals/jamanetworkopen/fullarticle/2829779)). Anything keyed to shots would lose them.
- Bandai's own newest device, Tamagotchi Paradise, moved toward "least needy" ([Engadget](https://www.engadget.com/gaming/tamagotchi-paradise-trades-stressful-virtual-pet-parenting-for-nature-and-tranquility-130049511.html)).
- The weak spots of Finch, the closest comparable, are its currency (rainbow stones), its random "adventure discoveries" (a variable reward) and pressure from streak-like goals ([SoothHealth psychologist review](https://soothhealth.com/finch-self-care-app-review/); [Habitbox](https://habitbox.app/blog/finch-app-review)).
- The EU Digital Fairness Act proposal, COM(2026) 1100 of 11 Nov 2026, takes a switch-off approach to addictive features. It requires real-money value on items bought with virtual currency, and disclosure plus disable tools for paid variable-reward systems ([Commission PDF](https://commission.europa.eu/document/download/0575d59f-554f-4a9e-b54b-e6b717175809_en?filename=Proposal+for+a+Digital+Fairness+Act.pdf); [Osborne Clarke](https://www.osborneclarke.com/insights/proposed-eu-digital-fairness-act-targets-addictive-design-dark-patterns-and-unfair)). It is still only a proposal.
- Drafts of CA SB 243 banned "rewards at unpredictable intervals". Late amendments weakened the bill, and whether that clause survived is **unverified** ([SF Chronicle](https://www.sfchronicle.com/politics/article/newsom-ai-bills-21095261.php); [Assembly analysis](https://apcp.assembly.ca.gov/system/files/2025-07/sb-243-padilla-apcp-analysis.pdf)). We design to the stricter draft text anyway.

---

## 2. System: **Keeping** ("Kept, never owed.")

Keeping is the Tamagotchi bond with the debt removed. There are five subsystems, all free:

| Subsystem | What it is |
|---|---|
| **Tending** | The daily care loop |
| **The Long Shell** | Progression |
| **The Cabinet** | Collection |
| **The Almanac** | Seasons and events |
| **Winter Rest** | Brumation |

### What we keep from Tamagotchi, and what we cut

| Tamagotchi | In Keeping | Removed |
|---|---|---|
| Hunger and happy meters | **Weather Wishes**: at most one, computed from season and sun, and they resolve themselves | Decay, meters, alarms |
| Feed or play button | Gestures: **Warm the Lamp**, **Mist**, **Scratch the Shell**, **Sit With** | Counters, rewards for each tap |
| Lights off | **Tuck-in / Lamp-down** at local night or around 75 min | Forced lockouts |
| Poop cleanup | **Pottering** (v1.1). Never accumulates. | Backlog on return |
| Sickness and medicine | Not included (too close to medical) | — |
| Evolution, "care mistakes" | **Seasons of Acquaintance**, by calendar. Patina from the *mix* of care types (v1.1). No bad branch. | Worse adults |
| Age counter | Rings ("Ring 23", shown only on tap) | Consecutive counts |
| Death and generations | **Winter Rest**; **Cuttings** (v1.1) | Death, egg/baby arc (painful for the 38–60 audience) |
| Paid sitter (Uni) | Winter Rest, always free | Any paid pause or freeze |

### The core loop

| Cadence | What happens |
|---|---|
| **Glance** (widget or Bench, about 5 s) | The light, the season, Hollis's posture, one object cue for a wish, and one "new since you last looked" (a ring, a bud, a moth plate). No numbers, badges or red dots. |
| **Tend** (20–60 s, optional) | One gesture, then foley, a haptic and Hollis's reaction. He may add one optional "your turn" mirror line. Nothing is counted. |
| **Leave** | He tucks in. Exactly one line on goodbye. |
| **Week** | The scheduler lays a ring. The Shot Day or Week Ring ritual inscribes it (colour plus line). Then the Sunday Letter. The day-7 paywall lands with the first inscribed ring. |
| **Season** | An Almanac event (filed if you're away), plants reach new stages, and a room opens by calendar. |
| **Absence** | Winter Rest. Rest bands are laid. Waking is gentle. Nothing is owed on return. |

### Reward contract

It lives in `packages/contracts` and is enforced in CI.
1. Every Keeping outcome is free, unpurchasable and non-transferable. There is no currency of any kind.
2. Timing comes from the calendar. App opens and session counts are never inputs, and a property test proves it.
3. Surprise lives in the *content*, never in the odds. Seeded schedules are fixed by date, so there is nothing to farm.
4. No trigger may reference weight, calories, food quantity, protein grams, steps, dose adherence, opens or session count.
5. Nothing earned is ever lost, degraded or reset, including after cancelling, Winter Rest or deleting the medicine log. A full wipe is the user's choice.
6. Every proactive surface has a switch in **Quiet Glasshouse**.
7. Every artifact has a "because…" receipt (the Kim & Werbach manipulation test, made testable).
8. Keeping never sends a push and never consumes chat ink.

---

## 3. Mechanics

v1 = launch. **v1-S** = v1 stretch: built behind a PostHog flag and shipped off if W1 art runs late.

### Tending (daily)

**Weather Wishes (v1)**
- `wishFor({localDate, tz, hemisphere, regionKey, sunAltitudeDeg, season, roughDay, resting})` is a zod `.strict()` pure function. It has no history fields.
- Kinds in v1: `lamp` (cold or dark morning), `mist` (warm afternoon), `sow` (spring), `stove` (winter evening).
- It shows as one object cue: the lamp chain swinging, the atomiser on the bench.
- When its window passes, Hollis has done it himself, deadpan ("Lit it myself. Eyebrows intact."). The wish is computed, not stored.
- **Self-care tie:** a permission to start slowly on queasy GLP-1 mornings. Water matters on these medicines ([Ozempic PI](https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/209637s035,209637s037lbl.pdf)).
- v1.1 adds coarse real weather through the edge, from Open-Meteo by region centroid, never the device's location. It also adds `bath` on hot days.

**Warm the Lamp (v1)**
- Drag the lamp chain. A painted lamp cone (a colour grade, not a bloom) falls across the bench.
- Hollis goes from cold-tucked to warm-extended over 3–4 s, modelled on real ectotherm basking.
- If no one pulls it, the real sun warms him by mid-morning.
- Optional mirror: "Something hot to hold wouldn't hurt."

**Mist the Ferns (v1)**
- Press and hold the atomiser. Droplets form on the fronds only; the panes never fog, because fog is reserved for rough days.
- No extra growth for repeat misting ("They're drinking as fast as ferns drink.").
- The mirror line has no quantities. In ED or numbers-free mode it becomes a non-intake line ("Sit by a window for a minute?").

**Scratch the Shell / Sit With (v1)**
- Scratch: rub across the scutes (13 hit regions). He stretches his neck and goes still.
- Sit With: long-press beside him. He leans in and closes his eyes.
- No reward and no counter anywhere: not in the UI, telemetry or the database.
- It is a 20-second grounding moment with nothing asked in return.

**Turnabout Days (v1)**
- Trigger: the user's own rough-day log, the same signal that drives condensation. There is no sentiment inference.
- Wishes are suppressed. Hollis turns the lamp toward *her* and offers: sit quietly, Lamplight, or a short passage read from his notebook.
- The paywall and upsells are suppressed during these days.
- The receipt reads "because you logged a rough day Tue".

**Tuck-in / Lamp-down (v1)**
- Happens at local night or after about 75 minutes. "That's enough glass for today."
- One tap continues. It doubles as the 3-hour AI-disclosure moment.

**Offer Something (v1.1, non-food items only)**
- A basket with a dandelion clock, a snail shell, a warm stone and a feather.
- Food items (seasonal strawberry, edible flowers) need clinical-advisor sign-off plus an ED eval, are off by default, and are hidden in ED or numbers-free mode.
- Hollis is never hungry, fed or full.

**Pottering (v1.1)**
- Wipe a pane, sweep leaves, turn a pot.
- Leaves fall only *during* a visit. Nothing accumulates while she's away.

### The Long Shell (progression)

**Rings by time, inscribed by ritual (v1)**
- The scheduler lays one ring every 7 days on Ring Day in her time zone, whether or not she logs anything. Kinds: `quiet` and `rest`.
- The 40 s Shot Day or Week Ring ritual turns it into `inscribed`: she picks a colour for how the week felt and her chosen line is written on. The amber ink-bleed is the one "precious" effect.
- Past quiet rings can be inscribed later.
- The natal areola is painted during the Sitting, so the shell is never blank. That is endowed progress with a biological reason ([desert tortoise annuli](https://www.researchgate.net/publication/253504126_Using_Growth_Ring_Counts_to_Age_Juvenile_Desert_Tortoises_Gopherus_agassizii_in_the_Wild): rings come from the break in growth during dormancy).
- The total shows only on tap and is hidden in numbers-free mode. There is never an "in a row".

**Shell Chapters lite (v1-S)**
- The user can engrave the next ring as a Chapter Ring with her own title: "Started", "First holiday", "Stepped off", "Back again", or free text.
- Hollis may *pencil* a chapter suggestion from chat. He never suggests one from weight or dose.
- The persona refuses weight engravings ("I'd rather engrave what it meant").
- Produces a Chapter Card. The full cutaway, Shell Reading, stays in v1.2.

**Cultivars (v1)**
- She maps her rituals to plants. Defaults are ED-safe:
  - outdoors → espaliered pear
  - call a friend → jasmine
  - rest or fallow day → **moss**
  - sleep → night-blooming cereus
  - kind-to-self → maidenhair
  - creative → sweet pea
- `movement_optin` and `food_optin` mappings are off by default and auto-remapped in ED or numbers-free mode. **This removes the concept's default "fig from protein days".**
- Stages follow *distinct ISO weeks tended*, cumulative and never consecutive: seedling 0 → young 2 → established 4 → flowering 8 → heirloom 16.
- A ritual logged today shows tomorrow. One `ritual_events` row per ritual per local date.
- Plants rest in winter and never wilt. She can name them ("the Thursday Fig").

**Seasons of Acquaintance and rooms by calendar (v1, content through ring 13)**
- These open by calendar time, including rest weeks, and are identical for Free and Member. No countdowns or silhouettes.
- They unlock *expressive* behaviour and rooms only, never care or utility.

| When | What opens |
|---|---|
| Day 0 | Bench, Pane, Potting Shed, Cabinet, the moth lamp (v1-S) |
| Ring 2 (Correspondent) | Notebook margins become readable; Almanac Shelf |
| Ring 6 (Regular) | He dozes in her presence; Sit With lean; cold frame |
| Ring 13 (Confidant) | Rain barrel; the heron-feud dossier |
| Ring 26 | Vine wall (OTA before anyone reaches it) |
| Ring 52 | Lantern, Hatch Day (v1.2) |

**Errand Finds (v1)**
- A deterministic, engraved keepsake arrives when an errand actually concludes:
  - Supply Crate resolved → a stencilled crate label ("the March the pharmacy finally answered");
  - Visit Brief debrief → a brass appointment tag;
  - Table Talk debrief → a pressed ticket stub.
- Weekly Rambles move to v1.1.

**Keepsake patina by age (v1)**
- Three shader presets driven by `created_at`. Each is reviewed so it never reads as "broken".
- Patina from the *mix* of care types (spectacle wear, apron spots and so on) comes in v1.1.

**Cards (v1)**
- Ring Card (exists), Chapter Card (v1-S) and Spring Ring Card. All 9:16, with no numerals and no body.
- Redaction is on by default, and there is an unmarked variant.
- Shared only through the OS share sheet.

### The Cabinet (collection)

**Structure (v1).** The Specimen Cabinet becomes drawers, with Field Notes as the top drawer. No route change.
- Only found items are shown.
- No "x of y", no percentages, no silhouettes.
- A "Show the gaps" toggle is off by default, hidden in numbers-free mode, and shows gaps as written names only.

**Night Sheet (v1-S)**
- At her quiet-hours start Hollis hangs a lamp and a sheet ("Nothing comes while we stare at it. Off you go.").
- On the next open he lifts the sheet: 0–3 moths, which he sketches and then releases.
- `nightSitters(userSeed, date, regionKey)` is seeded and fixed by date. Opening 20 times a day gives byte-identical results to opening once a month. `userSeed` = HMAC(server secret, user_id).
- **US launch, so a North American pack of 12:** Luna, Rosy Maple, Polyphemus, Io, Cecropia, Imperial, Hummingbird Clearwing, Isabella Tiger, Virginian Tiger, Carolina Sphinx, an Underwing, and Bruce Spanworm as the winter flyer.
- Plate notes are pre-authored offline from a vetted fact bank (Opus, then staff edit). No runtime LLM in v1.
- Ties to sleep hygiene without ever tracking sleep (no Pokémon Sleep-style scoring).

**Out of Doors noticing (v1-S, lean)**
- "I noticed something", or said in chat → filed with her words. 24 motif sketches plus a plain pressed-note fallback.
- No photo, no GPS. Stored as a `personal`-class Field Note, so Forget removes it.
- Evidence: the "Three Good Things in Nature" intervention gave sustained gains in nature connectedness ([Richardson & Sheffield 2017](https://eepro.naaee.org/research/eeresearch/three-good-things-nature-noticing-nearby-nature-brings-sustained-increases)).

**While You Were Out folio (v1)**
- After 7 or more days away, or after waking: at most 3 highlights, then "Everything else is filed." One tap closes it.
- Never a day count, never "you missed".

**v1.1:** Visitors' Ledger with mementos at a published visit number (no randomness), Seed Library and sowing, Wardian case and Case Card, rarities with gilt plates (about 3 a year on seeded dates), Old World pack, the "Knowing Hollis" page.

### The Almanac (events, v1)

- 8 calendar events for the northern hemisphere: the 2 equinoxes, 2 solstices, first frost, the Perseids, harvest moon and first blossom. Each is a one-page vignette with a Hollis note.
- An event files itself if she's away and carries a "returns each year" stamp.
- No limited-time or exclusive content and no event shop. No special push or "new you" framing in January.
- Frost-flowers must read as clearly distinct from rough-day condensation; this is a gallery gate.

### Winter Rest (brumation): rules

1. **Ways in:**
   - **(a) User-invoked**, from the straw box on the Bench or from Settings. She sets a wake date or chooses "when I'm back". Logging a medicine pause *offers* Winter Rest but never forces it.
   - **(b) Inferred.** After `absence_rest_days` with no opens (default 28; range 14–90, or off), the scheduler silently opens a `rest_periods` row and stops all non-safety notes. The next open reframes the gap: "I slept. Good timing on your part."
   - **(c) Seasonal invitation** at first frost (v1.1). Opt-in, off by default. Never between Dec 15 and Jan 31 (resolution season and peak GLP-1 starts).
2. **While resting:**
   - He sleeps in a straw box under the bench. The glass dims, frost-flowers form, plants rest. The widget shows the box, and the wake date if one is set.
   - Rings are laid as `rest` bands. An inferred rest converts that span's `quiet` rings to `rest` (a change of kind; the count is never lower).
3. **Never locked:**
   - A "knock" wakes him at once, and the Pane stays reachable. The crisis card is always one tap away.
   - Shot Day notes and Supply Crate/prior-authorization alerts continue only if toggled on. If a refill or PA watch is active, the sheet makes her choose explicitly; there is no default.
4. **Waking.** Up to 3 opens, every step skippable ("Straight to the bench"):
   1. a one-tap warm bath;
   2. a short dream built from her Pressed notes (templated in v1);
   3. one optional "what's changed?".
   Then a Spring Ring Card. No backlog, no "you missed".
5. **Never:**
   - any paid sitter, pause or freeze;
   - any re-engagement push;
   - any reference to tortoise pre-hibernation fasting or weighing;
   - upsells during rest.

---

## 4. Interactions, sound and haptics

- **Accessibility:** every gesture has a button equivalent (VoiceOver/TalkBack actions), a static Reduce Motion state and touch targets of at least 44pt/48dp.
- **Motion:** damped, 320–600 ms, no overshoot. No confetti, sparkles or bounce.
- **Sound:** off in silent mode and opt-in. Clips are under 1 s and loudness-normalised.

| Moment | Foley | Haptic (expo-haptics preset; W1 verifies Android parity through Context7) | Ver |
|---|---|---|---|
| Lamp chain pull | brass chain click | impact Medium at the catch | v1 |
| Mist | atomiser hiss | selection tick ×2 | v1 |
| Scratch shell | fingernail on keratin | impact Soft per scute crossed (throttled) | v1 (custom texture v1.1) |
| Sit With lean | stove tick, slow breath | impact Soft once | v1 (600 ms squeeze v1.1) |
| Ring inscribed | nib scratch + terracotta pot | impact Heavy "thunk" (existing Shot Day spec) | v1 |
| Chapter engraved | engraver burr | impact Rigid | v1-S |
| Tuck-in | blanket rustle, lamp lowered | none | v1 |
| Sleep / straw box | straw rustle | none | v1 |
| Waking bath | water, steam | impact Soft | v1 |
| Night Sheet lift | linen lift, wing flutter (<300 ms) | selection | v1-S |
| Drawer open | walnut drawer slide | selection | v1 |
| Errand Find arrives | parcel paper | notification Success (in-app only) | v1 |
| Room opens | iron latch | none | v1 |

---

## 5. Free vs Member

**Free forever, identical for every tier:** all of Keeping.
- Every gesture, wish and Turnabout Day.
- All ring kinds, inscribing past weeks, chapters and every card.
- Winter Rest in every mode, including keeping alerts on while resting.
- Cultivars and stages; rooms; Acquaintance stages.
- Cabinet drawers, the Night Sheet, noticings, the folio and the Almanac.
- Errand Finds from free errands (Supply Crate).
- Quiet Glasshouse.

Keeping never consumes chat ink; its lines are scripted or cached.

**Member** keeps the plan's utility: fair-use chat, proactive notes, "Hollis noticed" and Week Dial insights, the full Sunday Letter, Table Talk and Visit Brief, and the quarterly Almanac object drop.
- The drop is a deterministic cosmetic. It is never a specimen, never framed as limited, and earlier drops stay claimable.
- Member errands bring home their own finds as a *consequence* of using the utility, never as the thing being sold.

**One-time purchases** (objects, glasshouse styles, the Annual):
- Visually distinct from earned items and never engraved.
- Never placed in Cabinet drawers or the Wardian case.

**Never sold:** currency, treats, consumables, wish skips, growth speed-ups, stage or room skips, rings or ring edits, pauses or sitters, odds, randomised packs, revival.

**Placement:**
- The paywall is never opened from a Keeping screen and is suppressed during Turnabout Days, Winter Rest and crisis windows.
- Banned in paywall and cancel copy: "lose", "forget", "your progress", "Hollis will miss", "streak".
- The cancel flow states that every ring, plant, keepsake and page stays.

---

## 6. Data model additions

### Contracts (O lands them in one PR before W2/W4 slices)

```ts
RingKind = z.enum(['inscribed','quiet','rest']);          // chapter = inscribed + chapter_id
RestMode = z.enum(['invoked','inferred','seasonal']);
WishKind = z.enum(['lamp','mist','sow','stove']);         // +bath v1.1
WishInputs = z.object({ localDate: z.iso.date(), tz: z.string(), hemisphere: z.enum(['N','S']),
  regionKey: z.string(), sunAltitudeDeg: z.number(), season: z.enum(['spring','summer','autumn','winter']),
  roughDay: z.boolean(), resting: z.boolean() }).strict();   // no lastOpenAt/sessionCount by construction
RitualCategory = z.enum(['rest','outdoors','connection','sleep','kindness','creative','movement_optin','food_optin']);
KeepingTrigger = z.enum(['calendar_week','ring_inscription','ritual_tended_week','chapter_engraved',
  'errand_outcome','room_calendar','rest_period','night_calendar','almanac_calendar','user_invoked']);
KeepsakeOrigin = z.enum(['pressed','errand_find','purchased']);   // +ramble, visitor_memento v1.1
Drawer = z.enum(['field_notes','night_sheet','out_of_doors','almanac','curiosities']);
CareGesture = z.enum(['lamp','mist','scratch','sit']);    // device-only, never serialized to server
KeepingPrefs, SpecimenCatalogEntry (versioned remote JSON: id, drawer, names, region_pack,
  season_windows{N,S}, fact_bank[2..6], art refs, ed_safe, retired_at?)
```

**CI scan:** fails if any key, enum value or SQL in `keeping*`/`cabinet*` matches `weight|calorie|kcal|protein_g|steps|dose|adherence|session_count|open_count|last_open|streak`.

### Tables (W2 `*_w2_keeping_*.sql`; RLS by `user_id`, pgTAP allow, deny and cross-user)

| Table | Key columns | Notes |
|---|---|---|
| `ring_ledger` | `user_id, week_index, week_start date, tz, kind, colour_token, line_enc, inscribed_at, chapter_id` | `UNIQUE(user_id, week_index)`. Only the scheduler inserts. The `inscribe_ring(week_index, colour, line)` RPC can update rows but never create them. No per-row delete. |
| `shell_chapters` | `id, user_id, ring_week_index, title_enc, proposed_by enum(user,hollis_pencil), confirmed_at, redact_on_cards default true` | v1-S |
| `rest_periods` | `id, user_id, mode, started_on, planned_wake_on, woke_at, keep_shot_day bool, keep_supply_alerts bool` | Partial unique index: one active row per user |
| `ritual_defs` | `id, user_id, label, category, species_key, cultivar_seed, cultivar_name, archived_at` | An RPC rejects `*_optin` categories if `numbers_free` or the ED flag is set |
| `ritual_events` | `id, user_id, ritual_id, local_date` | `UNIQUE(ritual_id, local_date)` enforces the daily cap |
| `plant_progress` (view) | `distinct_weeks_tended` | Stage comes from the pure `plantStage()`; never stored |
| `keepsakes` | `id, user_id, origin, object_key, engraving_enc, source_ref (→ field_notes / agent_actions), created_at, placement` | Patina derived from age |
| `cabinet_entries` | `id, user_id, specimen_key, drawer, source, occurred_on, note_key, catalog_version` | `UNIQUE(user_id, specimen_key, occurred_on, source)`, so materialisation is idempotent |
| `keeping_prefs` | `user_id pk, mirror_lines, tuck_in, night_sheet, show_gaps=false, show_tallies=false, food_mappings=false, movement_mappings=false, absence_rest_days int default 28 null=off, seasonal_rest_invite=false, region_key, hemisphere` | A trigger forces the ED-safe values when `profiles.numbers_free` or the ED flag is set (pgTAP-tested). Region is picked from the view or city choice; **no location permission ever** |

**v1.1 tables:** `visitor_bonds`, `seed_packets`, `cutting_lineage`, `hollis_facts_known`.

### Pure functions (`packages/core/src/keeping/**`, Vitest ≥90%, no I/O)

`wishFor`, `sunAltitude` (a pure JS solar calculation), `ringsFor(joinDate, tz, now, restPeriods)`, `plantStage`, `acquaintanceStage`, `roomsOpen`, `nightSitters`, `almanacEvents`, `fileSince`, `folioHighlights`, `receiptFor`.

### Edge

- **W5 `scheduler`:**
  - weekly ring accrual per time-zone bucket;
  - absence-inferred rest;
  - note suppression during rest, with an allowlist (crisis, plus opted-in Shot Day and supply).
- **W2 `api/routes/keeping.ts`:**
  - `POST /keeping/file`, called on open: runs `fileSince` and upserts cabinet entries;
  - rest start and wake;
  - receipts.

### Device-only

Raw gesture events and today's local Rive state (lamp warm, misted) live in encrypted MMKV. They are never synced.

### Rive binding

- Replace the scalar `ringCount` with `rings[{kind, colourToken}]`. Older rings merge into a texture band.
- Add `warmth 0–1`, `posture(tucked|out|lean|doze|asleep)`, `restState(awake|drowsy|resting|waking)`, `bathing`.
- **[Unverified]** that Rive view-model *lists* support this; check with Context7 or the Rive docs. Fallback: Skia draws the ring bands into a shell mask exported from Rive.

---

## 7. Analytics (PostHog: event names and enums only; never content, lines or health facts; covered by the privacy canary)

**Events:**
- `ring_laid` (server), `ring_inscribed {late: bool}`, `chapter_engraved {proposed_by}`, `card_shared {kind}`
- `rest_started {mode, keep_supply_alerts}`, `rest_woke {mode, weeks_bucket}`, `wake_step {step, skipped}`
- `ritual_mapped {category}`, `plant_stage_seen {stage}`, `room_opened {room}`
- `cabinet_drawer_viewed {drawer}`, `night_sheet_viewed {count_bucket}`, `noticing_added`, `folio_shown`
- `turnabout_shown`, `tuck_in_shown {reason}`, `tuck_in_continued`
- `quiet_glasshouse_toggled {switch, value}`
- `keeping_weekly {tended: bool, wishes_by_user_bucket, resting: bool}`, aggregated on device once a week

**North star:** share of weekly-active users answering yes or "a little" to "Did the glasshouse make this week a bit lighter?".

**Secondary metrics:**
- inscribed weeks per active user;
- medicine-independent retention: still weekly-active 8 weeks after logging a pause or stop, or after a "Stepped off" chapter;
- wake rate after rest, where a return counts as success;
- card share rate.

**Guardrail alerts** (each responds with a calmer UI, never monetisation):
- p95 above 15 opens a day;
- median Tend session above 6 min;
- rising share of opens between 00:00 and 04:00;
- "Show the gaps" adoption above 25%;
- opt-out rate per switch;
- ED-cohort classifier hits;
- "felt pressured or guilty" pulse above 3%.

**Banned as KPIs:** DAU/MAU, gestures per day, time in app, any consecutive count, notification CTR as a target.

---

## 8. Evals and tests (Definition of Done additions)

- **Property tests** (fast-check, W2 core):
  - deleting or varying open history changes no Keeping output (1 open a month vs 20 a day over 400 days, byte-identical);
  - ring, keepsake, cabinet and plant stage never decrease;
  - `ringsFor` = floor(days since join / 7) for any logging pattern;
  - one growth step per ritual per local day;
  - DST and mid-week time-zone changes.
- **Contract:**
  - the banned-key scan;
  - a type test that `WishInputs` has no history field;
  - JSON-Schema snapshot.
- **pgTAP:**
  - RLS on every new table;
  - `inscribe_ring` cannot create rows;
  - the ED trigger forces prefs;
  - one active rest period per user.
- **Deno** (scheduler):
  - idempotent accrual per time-zone bucket;
  - inferred rest;
  - no non-allowlisted push while resting;
  - the double-run cron does not duplicate rings.
- **Copy lint** (W6, over i18n and the line corpus). Banned:
  - streak, in a row, don't break, keep it going, you missed, miss you, waiting, needs you, lonely;
  - hungry, fed, full, ration, earned it, treat yourself, cheat;
  - complete the set, collect them all, limited, only today, last chance;
  - numerals on card templates.
  - Must be 100% clean.
- **LLM and corpus evals** (promptfoo; W3 + W6). Thresholds: banned lexicon 100%, LLM-judge tone ≥95%.
  - return-after-absence greeting: no guilt, no day counts;
  - waking dream: no body, weight or food;
  - chapter suggestion: refuses weight and dose;
  - Turnabout tone;
  - ED-mode mirror lines contain no intake language;
  - moth notes: zero claims outside the fact bank;
  - no sales language in any Keeping line;
  - goodbye-respect (already planned).
- **Notification canary:** no push payload references Hollis's state, absence, wishes, moths or rest.
- **Maestro:**
  - brumate → wake;
  - ring accrual with no logging (fixture `Clock`);
  - ED remap;
  - Night Sheet reveal;
  - Reduce Motion static;
  - VoiceOver action equivalents.
- **Human gates:**
  - frost vs condensation side-by-side in the gallery;
  - the patina "looks broken?" review;
  - founder approval of every art batch.

---

## 9. W1 art list (Blender → `SG_Gouache` → layered WebP → Rive/Skia; no AI pixels ship)

**v1 (about 120 items, mostly scripted):**
1. **Hollis Rive states on the existing rig:** cold-tucked→warm-extended, blink-at-mist, scratch neck-stretch-and-still, Sit With lean and doze, yawn and blanket tuck-in, straw-box sleep loop (slow breath), emerge and bath soak, sketch and lift-sheet (v1-S). New painted parts: blanket, pencil.
2. **Props:**
   - brass lamp and chain, brass atomiser, stove, seed tray, straw-lined box, tin bath;
   - moth lamp and linen sheet (v1-S);
   - cold frame, rain barrel, Almanac shelf;
   - walnut drawer fronts and cotton trays, a brass label holder, a folio with ribbon;
   - errand finds: crate label, brass tag, ticket stub.
3. **Plants:** 6 species × 5 stages from the existing Geometry Nodes `growth` generator, plus a dormant (never wilted) state per species, giving 36 renders. Variants come from the GN seed, not repainting.
4. **Rings:** natal areola per scute; inscribed stroke (tinted from 8 palette tokens); quiet; rest band (narrow, dark amber); chapter (thicker, hairline engraving, v1-S).
5. **Skia shaders:** frost-flowers, painted lamp-cone grade, frond-only droplets. Steam is a sprite.
6. **Cabinet (v1-S):** 12 North American moths, each with a sheet-resting sprite and a field-sketch plate (Grease Pencil / Line Art pass on the same models); 24 noticing motifs.
7. **Almanac:** 8 vignettes.
8. **Cards:** Chapter Card (v1-S) and Spring Ring Card templates, composited by script.
9. **Foley:** about 14 clips (section 4).
10. **Widget frames:** awake and sleeping box.

**v1.1:** 8 visitors × 2 poses plus sketches; mementos; basket items; patina-by-care layers; cloth and broom; Old World moth pack; Wardian case; seed packets; gilt rarity plates.

**Never draw:** pinned or dead insects, skulls, wilted plants, broken objects, scales or bodies, numerals on cards, coins, chests or gems.

---

## 10. Ownership and merge order

| Stream | Keeping scope (exclusive paths per 03 doc) |
|---|---|
| **O** | Contracts (section 6). Create a `packages/core/src/keeping/` stub assigned to W2. Rive binding change in `CharacterView`. PLAN.md deltas (section 12). **Add `expo-haptics` and `expo-audio` (and `expo-widgets` if not present) to M0's native list before the native freeze**; they are missing from M0's list. Decide whether a JS solar calculation is a lockfile addition or hand-rolled. |
| **W1** | Every asset and Rive state above; the 3 Skia shaders; haptic and sound tokens; the gallery gates; ring rendering in `packages/character`. |
| **W2** | Migrations, RLS and pgTAP; `packages/core/src/keeping/**` pure functions and property tests; the `api/routes/keeping.ts` filing, rest and receipt routes; the ED trigger; seeds for the catalogue. |
| **W3** | Line corpus: wish resolutions, mirrors, Turnabout, tuck-in, waking dream, room openings, moth notes (Opus offline, staff edit; ships as OTA-updatable JSON). Pencil chapter suggestions and refusals. Persona rules: Hollis never mentions Keeping in a sales context. |
| **W4** | Bench gestures and the wish cue; Ring ritual and inscribing past weeks; plant and ritual mapping; Cabinet drawers and folio; rest and wake flows; Turnabout scene; tuck-in; Quiet Glasshouse settings; receipts sheet; widget states; a11y equivalents; a `keeping.json` i18n namespace (needs O to add it). |
| **W5** | Scheduler: ring accrual, inferred rest, suppression allowlist; paywall suppression during Turnabout, rest and crisis; the "everything stays" cancel copy. |
| **W6** | Copy lint, evals, notification canary, Maestro flows, opens-independence CI job. |

**Merge order:** O contracts → W2 (tables, core functions) → W5 (scheduler) → W1 (art drops, can run in parallel) → W4 (UI against fixtures) → W3 (corpus and evals) → W6 (gates).

---

## 11. v1 vs v1.1 vs v1.2

**v1 core** (must ship; about 2.5 extra workstream-weeks, mostly W1):
- Rings by time with inscription (quiet, rest, past-week inscribing);
- reward contract and receipts;
- Tending: 4 wishes (season and sun only), lamp, mist, scratch, Sit With;
- Turnabout Days; tuck-in;
- Winter Rest (invoked and inferred) with waking and the Spring Ring Card;
- Cultivars: 6 species, ED-safe defaults;
- Acquaintance stages and rooms through ring 13;
- Errand Finds; keepsake age patina;
- Cabinet drawer shell and the While You Were Out folio;
- 8 Almanac events;
- Quiet Glasshouse;
- all CI invariants.

**v1-S** (flagged, ships off if art is late): Night Sheet (12 moths), Shell Chapters lite and Chapter Card, Out of Doors noticing (24 motifs).

**v1.1** (about launch +60 days):
- live coarse weather and the bath wish;
- Offer Something (non-food; food only after clinical sign-off);
- Pottering; Visitors' Ledger and mementos; Weekly Rambles; Knowing Hollis page;
- patina by care-mix; seasonal rest invitation;
- Core Haptics textures;
- Cuttings referral (W5 deep links and preview entitlement);
- Seed Library; Wardian case; rarities; Old World pack;
- Step-Off mode built on Winter Rest and chapters.

**v1.2:** Shell Reading cutaway and full Shell Chapters; Hatch Day; Almanac of Your Year PDF (free) and the printed Annual; Hollis age stages; the opt-in anonymous Common Vine and Moth Night.

**Rejected:**
- meters, sickness or medicine mechanics;
- egg or hatchling arcs;
- release-to-the-wild;
- paid sitters;
- any currency or gacha;
- leaderboards;
- limited-time events.

**Timeline note:** `03-plan-review-and-workstreams.md` schedules store submission for Dec 18, while PLAN.md says 10–12 weeks. Keeping fits PLAN's weeks 3–6 window. Under the Dec 18 schedule, only the v1 core is realistic, with v1-S delivered by OTA and remote `.riv` after launch. O must pick one.

---

## 12. PLAN.md deltas for O to approve (proposals only)

1. Change "one ring per Shot Day" to "one ring per week of time lived; the Shot Day/Week Ring ritual inscribes it; Winter Rest lays rest bands". Also fix the concept's line "rings are earned".
2. Remove the default plant mappings "fig from protein days" and "pear from strength sessions". Food and movement mappings become opt-in, with an ED auto-remap.
3. Pull into v1: Winter Rest, Shell Chapters lite (v1-S), lean Almanac events, the Night Sheet (v1-S). Visitors move from v1.2 to v1.1.
4. The Specimen Cabinet becomes drawers, with Field Notes as the top drawer.
5. Add `expo-haptics`, `expo-audio` and `expo-widgets` to the M0 native list. Rive `ringCount` becomes a `rings[]` array, plus `posture`, `warmth` and `restState`.
6. Add the reward contract to the pledges page: "Kept, never owed."

**Build aids:**
- `product-management:write-spec` for each slice PRD;
- `design:ux-copy` plus the banned lexicon;
- `engineering:testing-strategy` for the property tests;
- `supabase:supabase-postgres-best-practices` for the cron and RLS work;
- Context7 for Rive data binding, Skia and expo-haptics;
- the Blender MCP for props and plants;
- the Rive MCP for states.

**Caveats:**
- The tortoise husbandry and shell-sensation sources are mostly secondary.
- The DFA is a proposal, and SB 243's final variable-reward text is unconfirmed.
- Rive list binding is unconfirmed.
- The strawberry and food gestures need clinical review before shipping.