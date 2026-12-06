# Slowglass art bible

Status: **proposed for gate G0** (style bible and palette). Owner: W1. Date: 2026-12-06.
Sources: `docs/research/02-concept-slowglass.md` (art direction), `05-asset-pipeline.md` (pipeline), `06-local-first-architecture.md` §9 (Skia rig replaces Rive), `07-gamification-keeping.md` (Keeping states).
Machine-readable halves: `design/palette.json` (every colour), `assets-src/icons/` (icon spec), `assets-src/blender/sg_gouache.py` (shader), `docs/design/SPEC-021-hollis-rig/` (rig).

This document says what Slowglass looks, moves and sounds like, and why. Where it gives a number, the number is the rule. Where it conflicts with the concept doc, the reason is stated in the same place.

---

## 1. The thesis in one paragraph

A natural-history plate that has been bound into a literary magazine and left on a potting bench in a Victorian glasshouse. Everything in the app is a made object: paper, glass, ink, brass, terracotta, painted gouache. Nothing glows, bounces or sparkles. Light behaves like light through old glass, and it changes with the real sun and the person's week. Hollis, a believable tortoise painted in flat gouache, is the one living thing in the frame. He moves mostly his eyelids.

**Signature element: Hunt's glass.** Victorian horticultural glass carried a faint green cast (the Palm House at Kew was glazed with green-tinted glass in the 1840s to stop plants scorching; historical detail to confirm before it appears in marketing copy). Our daylight ground is that colour: paper seen through glass, `#E8ECE2`, not the warm cream that most "premium" apps default to. The cards that sit on it (letters, Field Note labels, postcards) are true chalk paper, `#F6F2E7`. So every screen has two physical layers: the glass you look through and the paper lying on the bench behind it. That is the brand promise made visible ("nothing hidden"), and it is the thing people should remember.

**The one precious effect** is tortoiseshell amber (`#B8742A`). It appears only on rings, the Shot Day moment and the app icon. If amber appears anywhere else, it is a bug.

---

## 2. References, described in words

We do not ship or trace any of these. They set the bar and the vocabulary for review.

| Reference | What we take | What we leave |
|---|---|---|
| **The Palm House, Kew** (Burton and Turner, 1840s) | Curved iron ribs painted a soft verdigris; overlapping glass panes with green cast; condensation on the inside; long, raking light. The idea that a glasshouse is an instrument for keeping something alive. | Monumental scale. Our glasshouse is small enough for one person and one tortoise. |
| **Wardian cases** | A sealed glass world on a table; plants that look after themselves; the sense of something kept, not displayed. | Shop-window gloss. |
| **Thomas Bewick's wood engravings** (*A History of British Birds*) | The icon language: one even line, form made by engraved hatching, no fills. Small tailpiece vignettes as empty-state art. | Dense cross-hatching (too heavy at 24 px). |
| **19th-century natural-history plates** (Kew prints, Curtis's Botanical Magazine) | Flat, accurate colour; a specimen floating on paper with a hairline caption in italic; Latin-ish labelling as a typographic device (specimen labels for Field Notes). | Antique foxing and fake ageing. Our paper is clean. |
| **Gouache illustration in picture books, especially Jon Klassen's deadpan animals** | Flat, opaque colour fields with soft brushed edges; expression carried almost entirely by eyes and lids; comedy from stillness. | Copying any character, pose or shape. Hollis is a believable tortoise, not a picture-book character. |
| **Penguin Clothbound Classics** | Pattern from a single repeated natural motif (here, tortoiseshell mottling) used as a lining: paywall lining, share cards, icon background. Cloth-and-foil restraint. | Foil everywhere. Brass is rationed (§4.3). |
| **Aesop shops** | Calm, warm materials; generous negative space; copy that is literate and dry; no shouting. | Their palette. |
| **Tide tables and almanacs** | Every chart: hairline rules, small numerals, a table you read, not a graph you admire. The Week Dial is an instrument face, not a donut chart. | Data density for its own sake. |
| **Gilbert White, *The Natural History of Selborne*** | Hollis's voice and his notebook: observation, patience, dry wit. White kept a tortoise (Timothy) and wrote about it for decades; that is Hollis's lore anchor. | Period pastiche in the UI copy. |
| **Things 3** | Interaction polish: crisp hit states, quiet transitions, nothing in the way. | Its look. |

---

## 3. Hollis

**Species and anatomy.** A Mediterranean land tortoise in the spirit of a Hermann's or spur-thighed tortoise: high domed carapace, warm horn and umber colouring, scaly forelegs, blunt head. Anatomically honest:
- **13 customisable scutes:** 5 vertebral down the spine, 4 costal on each side. The marginal ring (rim) is one non-customisable part.
- No eyebrows, no lips, no teeth, no cheeks to blush. A tortoise's beak line is his mouth; it barely moves.
- Eyes are dark and round with a thin lighter ring; the upper lid is a heavy, slow shutter. Lower lid moves less.
- The neck has skin folds and is modelled about 30% longer than it ever appears, so it can slide out of the shell.

**Expression rules.**
1. Eyes lead. Every expression starts in the lids and the gaze; the neck follows; nothing else moves.
2. **Deadpan is the resting state,** not a mood he falls into. Comedy comes from timing and stillness.
3. Six moods only, all made from lids, gaze, neck and head tilt: `deadpan`, `unimpressed`, `sleepy`, `quietlyPleased`, `sideEye`, `withdrawn`. "Quietly pleased" is lids lowered a little and the neck extended a little. He never smiles.
4. No squash and stretch, no bounce, no anticipation-and-overshoot, no hearts or symbols above his head.
5. He is never hungry, fed, full, fat or thin. No weight on him is ever a story.
6. Withdrawn (head into shell) is for goodbyes and rest, never for a person's bad news. On a rough day he turns the lamp toward her (07 Turnabout), he does not hide.

**Model sheet (gate G1).** 3/4 view on `CAM_34`, profile on `CAM_profile`, and the six moods, all rendered with `SG_Gouache`. The sheet is the reference every later batch is compared against.

---

## 4. Colour

The palette lives in `design/palette.json`. Code reads semantic tokens only, never pigment names or hex. `node design/scripts/palette.mjs check` must pass after any change: it validates every reference and 29 contrast pairs per theme (58 in all) against WCAG 2.2 AA (4.5:1 text, 3:1 UI and focus), with crisis text held to 7:1 by choice. The review sheet is `design/palette-sheet.svg`.

### 4.1 Daylight theme

| Token | Pigment | Hex | Use |
|---|---|---|---|
| `surface.ground` | Hunt's glass | `#E8ECE2` | The screen behind everything |
| `surface.card` | chalk | `#F6F2E7` | Letters, Field Note labels, postcards, sheets |
| `surface.sunken` | vellum | `#DCE2D5` | Text fields, wells, the ink-well meter track |
| `text.primary` | ink | `#1F2A24` | Body text (iron-gall green-black, never pure black) |
| `text.secondary` / `tertiary` | inkSoft / inkFaint | `#45514A` / `#58625B` | Captions; timestamps and placeholders |
| `accent.primary`, `text.link`, `line.focus` | verdigrisDeep | `#365F53` | The one interactive colour |
| `accent.pigment` | verdigris | `#5E8C7F` | Ironwork and illustrated accents (not text) |
| `trust.brass` / `trust.text` | brass / brassDeep | `#B08D57` / `#6F5429` | Trust moments only (§4.3) |
| `precious.amber` / `precious.text` | amber / amberDeep | `#B8742A` / `#83501A` | Rings, Shot Day moment, icon |
| `ritual.shotDay` / `ritual.shotDayText` | terracotta / terracottaDeep | `#C46A4A` / `#94452B` | Shot Day only |
| `feedback.problem` | rust | `#8E3A24` | Things that need attention; never shaming |
| `line.hairline` / `line.control` | hairline / controlEdge | `#BEC6B7` / `#7A847C` | Decorative rules / edges of controls (3:1) |

### 4.2 Lamplight theme (dark mode)

Bottle-green glass at night with one oil lamp lit. Not black, not grey, not blue.

| Token | Hex | Note |
|---|---|---|
| `surface.ground` / `card` / `sunken` | `#14201B` / `#1C2B24` / `#0E1713` | Bottle glass; cards are a lighter pane, not a shadowed slab |
| `text.primary` / `secondary` / `tertiary` | `#D3CAB8` / `#B0A895` / `#968F7E` | Paper under lamplight; never pure white |
| `accent.primary`, `line.focus` | `#E0A458` | The lamp. Buttons are lamp-amber with bottle-green labels |
| `text.link` | `#86B5A7` | Verdigris as it reads by lamplight |
| `trust.*` | `#CDAA6E` | Brass catches lamplight |
| `feedback.problem` | `#E3907A` | |

Rules: lamplight follows the system setting by default and can be pinned on or off in Settings. Lamp pool and plates use the `lampNight` grade (§7). Amber in lamplight is the accent, so the precious amber on rings is distinguished by the ink-bleed treatment and the ring shape, not by hue alone.

### 4.3 Colour discipline

- **Brass is for trust only:** the price plate on the Door, the pledges, Memory Receipts, consent and forget seals. Never for a sale, a badge or a decoration.
- **Amber is precious only** (§1). **Terracotta is Shot Day only.** **Fig** is rare emphasis in illustration, never text in lamplight.
- **No gradients wider than one gouache band.** No purple anywhere. No colour is ever keyed to weight or dose.
- **Scute colours come from 24 curated swatches,** each with a derived warm light and cool, desaturated shadow (OKLab rule in `palette.json` → `art`). There is no free colour picker; any combination of the 24 should look painted.
- **Ring inks** are 8 deep, handsome colours chosen for how the week felt. None reads as failure. Quiet rings (laid by time, not yet inscribed) are a pale horn line; rest bands are a narrow dark amber.

### 4.4 Divergences from the concept doc (for G0)

| Concept doc | This bible | Why |
|---|---|---|
| Chalk paper `#F4EFE4` as the main surface | Hunt's glass `#E8ECE2` ground with chalk `#F6F2E7` cards | Warm cream is the default look of current AI-made "premium" apps. The glass cast gives Slowglass its own ground and makes the glass metaphor literal. Chalk survives as the paper. |
| Verdigris `#5E8C7F` as primary | Verdigris kept as the pigment; `#365F53` for interactive text and fills | `#5E8C7F` on `#F4EFE4` is 3.3:1, below AA for text. |
| Brass `#B08D57` for trust | Kept, plus `#6F5429` when brass carries text | Brass on `#F4EFE4` is 2.7:1. |
| Lamplight text `#CFC6B4` | `#D3CAB8`, plus soft and faint steps | A small lift for body text, and two defined lower steps so secondary and tertiary text stay above 4.5:1 on cards. |
| 05's 12 starting pigments (`#F1E8D6` paper etc.) | Superseded by the concept palette plus this table | One palette; 05 explicitly left it for G0. |

---

## 5. Typography

Three free families (OFL), subset to Latin, shipped as static instances.

| Role | Family | Where |
|---|---|---|
| **Display** | Instrument Serif (regular, italic) | Room names, the price on the Door, Ring Card and Chapter Card titles, the Sunday Letter's salutation. Used with restraint: at most one display line per screen. |
| **Hollis's prose** | Newsreader (text and display optical sizes; regular, italic, medium) | Everything Hollis writes: chat letters, Sunday Letters, Field Note bodies, postcards. Old-style figures in prose. Italic for specimen captions and his asides. |
| **Interface** | Instrument Sans (regular, medium, semibold) | Buttons, labels, settings, logs, numbers in tables. |

**Scale (points; line height in brackets).** Sizes scale with the OS text size; layouts must hold at 200%.

| Token | Family | Size | Notes |
|---|---|---|---|
| `type.display` | Instrument Serif | 40 (44) | One per screen |
| `type.title` | Instrument Serif | 28 (32) | Room titles |
| `type.letterHeading` | Newsreader display, medium | 21 (26) | Letter openings |
| `type.letter` | Newsreader text | 18 (28) | Hollis's prose; measure 30–36 em |
| `type.body` | Instrument Sans | 16 (24) | Interface text; the user's own messages |
| `type.caption` | Newsreader italic | 14 (20) | Specimen captions, "because…" lines |
| `type.label` | Instrument Sans medium, uppercase, +6% tracking | 12 (16) | Small-caps substitute for labels |
| `type.tabular` | Instrument Sans, tabular figures | 14 (20) | Logs and the Week Dial |

Rules:
- No Inter, no Söhne, no system UI font. This overrides 05 §3.12, which proposed Inter for small numerals.
- Hollis's words are always Newsreader; the person's words are always Instrument Sans. That pairing is how correspondence reads without speech bubbles.
- Never centre prose. Letters are set left-aligned with a book margin on an 8 pt grid.
- UNVERIFIED: tabular-figure support in Instrument Sans and old-style figures in Newsreader's static instances. If either is missing, `type.tabular` falls back to Newsreader lining tabular figures.

---

## 6. Painting: the gouache look

**No AI pixels ship** (05 §0). Every shipped pixel is a Blender render from a scripted `.blend`, a deterministic post-process, code, or a recording.

`SG_Gouache` (`assets-src/blender/sg_gouache.py`, tested on Blender 5.3):
1. Light the form normally, read its value (Diffuse → Shader to RGB).
2. Break up the band edges with screen-space noise, so terminators look brushed and do not swim on the surface.
3. Lay **three flat pigments** in two smoothstep bands: cool desaturated shadow, base, warm light. No continuous shading.
4. Add low-frequency pigment unevenness (object space), never fine grain.
5. Darken the silhouette slightly, the way gouache dries at an edge.
6. Emit the result: no specular, no reflections, no outlines, no rim light.

Locked look: Standard view transform, Look None, exposure 0; orthographic `CAM_34` and `CAM_profile`; one key light parented to the camera, top left. Time of day never relights Hollis; it lives in the plates and in the Skia grade.

**Paper grain lives in Skia,** as one full-screen overlay tile, so grain never stretches on deforming parts.

**Do:** flat colour fields; soft but definite band edges; one shadow shape per form; a contact shadow painted as a soft ellipse; generous empty paper around a specimen.
**Don't:** outlines; specular highlights; gradients wider than one band; ambient-occlusion grime; texture that swims; bloom; lens effects; depth of field; anything that reads as "3D toon". If the shader still reads as 3D toon after three iterations at G1a, switch to the ImageMagick paint-over finish (05 §4 kill criterion).

---

## 7. Light and time of day

Two clocks drive the glasshouse light. Both are computed on the device; no location leaves it.

1. **The sun (time key).** A pure solar calculation from the device clock and a coarse region (never GPS) gives solar altitude. It selects and crossfades between the four plate keys:

   | Key | Solar altitude | Grade (`palette.json` → `atmosphere.keys`) |
   |---|---|---|
   | `dawn` | −6° to +6°, rising | warm wash `#E7C7A6` at 12%, saturation 0.92 |
   | `day` | above +6° | no wash |
   | `dusk` | +6° to −6°, setting | amber wash `#C4844A` at 16%, saturation 0.90 |
   | `lampNight` | below −6° | bottle wash `#14201B` at 58%, saturation 0.70, plus the painted lamp pool |

   Inside a transition, the two neighbouring keys crossfade linearly in altitude. Only two keys are resident in memory at once. Without a region, the app uses the local clock with sunrise 07:00 and sunset 19:00.
2. **The week (cycle day).** Days since the last shot, 0–6, bias the day's light: bright, high morning glass on Shot Day; longer and warmer light late in the week (warmth bias up to +0.25 by day 6, shafts lower and longer). This tracks days since the shot, never a drug level, so there is no pharmacokinetic curve anywhere.

**What the light never does:** react to weight, doses missed, absence or app opens. Condensation appears only on days the person logged as rough and clears as she logs feeling better. Frost-flowers appear only during Winter Rest and must read as clearly different from condensation (gallery gate). The lamp pool is a colour grade, not a glow or bloom.

**Reduce Motion:** shafts and condensation hold still; key changes become a single 400 ms crossfade.

---

## 8. Icons: engraved line

Spec and generator: `assets-src/icons/` (51 icons in v1). Bewick's discipline at 24 px:
- 24-unit grid, one 1.25 stroke set on the root, round caps and joins, `currentColor`, no fills.
- Form is made by outline plus, where it helps, a few engraved hatch lines at the same weight (spacing ≥ 1.9 units). No tonal fills, no duotone.
- Objects are things from the glasshouse (bench, pane, cabinet, pot, lamp, crate, straw box), not generic metaphors, except where a generic glyph is clearer (close, back, add, search).
- In the app the hairline is held: `strokeWidth = 1.25 × 24 / size`.
- Never: sparkles, flames with glow, faces, hearts, scales, bodies, coins, gems, trophies.

---

## 9. Motion: slow is a feature

**Character of motion:** heavy, damped, unhurried; things settle rather than arrive. No overshoot anywhere.

| Token | Value | Use |
|---|---|---|
| `motion.press` | 120 ms, ease-out | Press feedback on controls |
| `motion.settle` | 320 ms, critically damped spring (damping ratio 1.0) | Sheets, cards, toggles |
| `motion.page` | 480 ms, paper slide (translate 24 pt + fade) | Room-to-room transitions |
| `motion.mood` | 300–600 ms eased crossfade | Hollis mood changes |
| `motion.ritual` | 900–1,400 ms | Ring ink-bleed, Strike pen line, plant stage crossfade (400 ms) |
| `motion.reduced` | 200 ms crossfade | Replaces every transform under Reduce Motion |

Hollis's tempo (normative in SPEC-021): blinks arrive as a Poisson process with a mean gap of about 4 s and a 15% chance of a double blink; breathing at about 0.2 Hz, amplitude set per mood; gaze follows a critically damped spring toward its target (touch point, idle glance, text caret).

Signature motions: rings **draw on with an ink bleed**; Strike **draws a fountain-pen line** across the note; a Field Note turns from pencil to ink with a short ink-wash; letters arrive by **paper slide**.

**Banned motion:** bounce, elastic, wobble, confetti, sparkles, particle bursts, pulsing glows, shaking for errors, counters ticking up, celebratory full-screen takeovers.

---

## 10. Sound and haptics (brief)

Sound is off in silent mode and opt-in. Real foley only (07 §4 has the full table): glass ping, terracotta pot on wood, page turn, fountain-pen scratch when a fact is noted, brass chain click for the lamp, straw rustle for Winter Rest. Clips under 1 s, loudness-normalised (taps peak −6 dBFS). Haptics are `expo-haptics` presets: soft tap when a note is written, firm "seal" for trust confirmations, a deep thunk for the Shot Day pot.

---

## 11. Ban list (checked at every gallery gate)

**Visual:** AI gradients, purple, glowing orbs, 3D blobs, sparkles, confetti, mascot bounce, gamified pop-ups, red badges and dots, emoji in the interface, stock photography, AI-generated imagery anywhere in the product or marketing.
**Diet culture:** scales, tape measures, before/after, plates with portions, bodies, numbers on share cards.
**Keeping (07 §9):** pinned or dead insects, skulls, wilted plants, broken objects, coins, chests, gems.

---

## 12. Review and provenance

- Every asset batch goes through a design-critique pass, then the founder's approval in the dev gallery (gates G0–G4, 05 §4). Approvals are tied to the asset's hash, so a re-render needs a new approval.
- Each review sheet shows the candidate beside the model sheet and the nearest approved frames, a greyscale "squint" version, and the palette and size checks.
- `palette_check` (planned): on the `sg_flat` AOV, fail if more than 3% of pixels sit further than ΔE2000 8 from a palette base, light or shadow.

## 13. Open items

- G0: the founder approves or amends the palette (§4.4 divergences), the type pairing and the Hunt's glass signature.
- UNVERIFIED: Instrument Sans tabular figures; Newsreader old-style figures in static instances; the Kew green-glass history (confirm before marketing use).
- The compositor finish from 05 §2.3 (Kuwahara and ragged alpha) is not built yet; see `assets-src/blender/README.md`.
