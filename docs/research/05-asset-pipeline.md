# Slowglass v1: asset pipeline (decided)

Nothing in this plan uses Fable. The art is made with Blender (through MCP for Blender), Rive (through the Rive editor MCP), React Native Skia, and command-line tools (ImageMagick, libvips, ffmpeg, Python). GIMP and Krita are only fallbacks. **[U]** marks claims I could not verify.

## 0. The one rule that keeps it from looking like AI slop

**No AI-generated pixels ship.** AI images (Nano Banana Pro, through `generate_image` or a fal.ai key) are used only for the **style bible and reference sheets**. Every shipped pixel must come from one of these:
1. a Blender render of a `.blend` file in git, made by a script in git;
2. a deterministic ImageMagick/libvips post-process script;
3. code (SVG generators, Skia shaders);
4. recordings or CC0 sound.

Why this rule:
- **Repeatability.** Any asset can be rebuilt exactly, and style drift can't creep in.
- **Copyright.** The US Copyright Office's Part 2 report says purely AI-generated images aren't copyrightable, while human-built models and arrangements can be ([copyright.gov](https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf)).
- **No SynthID-marked art** ends up in the product.

## 1. Tool per asset class

| Asset class | Authoring tool | Claude's role | Ship format | Runtime |
|---|---|---|---|---|
| Hollis body | Blender 5.2/5.3, built by hand through `execute_blender_code` with an EEVEE gouache shader | Builds the model, shader and part renders; `look` to check each step | WebP parts embedded in `hollis.riv` | Rive (`@rive-app/react-native`) |
| Expressions and animation | Rive: mesh and bones on the painted parts; view model and state machine | Rive MCP: bones, binding and weights, view model, state machine. Founder does the PSD import and mesh creation | `.riv` | Rive |
| 13 scutes | Blender ID-mask render → potrace → vector paths in Rive, bound to `scute01…13` Color properties, plus an alpha-shade overlay (§3.3) | The whole chain is scripted; Claude creates the paths through the MCP **[U: MCP can create arbitrary paths]** | in `.riv` | Rive data binding (`useRiveColor`) |
| ~30 accessories | Blender, modelled on Hollis's rig and rendered at the canonical camera | Batches of 15 | WebP embedded in the `.riv`, switched per slot with an Enum | Rive |
| Plants (8 species × 5 growth stages) | Blender Geometry Nodes with a `growth` 0–1 parameter, same gouache shader | Builds the generators and renders the stages | WebP, 40 images | Skia image crossfade plus a sway transform |
| Glasshouse plates | Blender `glasshouse.blend` with depth layers L0–L4; 4 time keys; 6 outside views | Builds the scene and the render loops | WebP layers | Skia parallax plus a colour-matrix grade |
| Condensation, rain, light shafts, paper grain | Skia runtime shaders (SkSL) and `Atlas` | Writes the shaders | code plus one 512 px grain tile | Skia |
| Icons (~40) | Python SVG generator: 24-unit grid, 1.25 stroke, scripted hatching | Writes the generator and a lint | SVG → react-native-svg | RN |
| App icon and splash | Blender render of Hollis's head, composited with ImageMagick | Script | 1024 PNGs | Expo config |
| Store screenshots | Real device captures framed by an HTML template rendered with Playwright | Script | PNG | — |
| Sounds | Founder records with a phone (preferred), ElevenLabs v3 SFX through the official MCP, Kenney/Freesound CC0; ffmpeg finishing | Prompts, processing, loudness checks | WAV under 1 s, AAC for loops | `expo-audio` or Rive audio events |
| Fonts | Newsreader (OFL, Production Type) plus Inter for tiny UI numerals | Subset with `pyftsubset` | TTF static instances | `expo-font` |

**Deliberately not used:**
- **`generate_3d`.** It produces one fused mesh with no separate scutes or lids, the baked lighting fights the shader, and each generation drifts in style.
- **`generate_gaussian_world`.** Splats don't take the gouache shader, and it needs Blender 5.3.
- **`generate_video`.**
- **Figma.** A View seat on Starter can't write to the canvas and gets only 20 read calls a month ([Figma rate limits](https://developers.figma.com/docs/figma-mcp-server/rate-limits-access/)).
- **Recraft.** Its outputs can't be used for training, and the strokes need rebuilding anyway.
- **Midjourney.** No API.
- **GIMP and Krita MCPs.** Community-built, and they can run arbitrary Python. Install them only for manual touch-ups.

## 2. Consistency controls

1. **`art/palette.json` is the single source of truth.** About 16 named pigments. Each has a `base`, a `light` tint (warm) and a `shadow` tint (cool, desaturated). One generator script, `tools/palette_sync.py`, emits:
   - the Blender node group `PAL_Slowglass`, with one named RGB node per pigment;
   - `palette.png` for ImageMagick `-remap`;
   - `theme/colors.ts`;
   - the Rive view-model defaults (pushed through the MCP).
   - Starting proposal, for approval at gate G0:

     | Pigment | Hex |
     |---|---|
     | paper | #F1E8D6 |
     | umber-ink | #3A3128 |
     | moss | #5E6B3C |
     | sage | #9AA27E |
     | terracotta | #B5643C |
     | ochre | #C99A3E |
     | glass-teal | #6F9A94 |
     | shadow-violet | #5B5368 |
     | bone | #E3D7BF |
     | rust | #8C4A2F |
     | slate | #55606A |
     | night-indigo | #2B3047 |
2. **Scute colours come from a curated swatch set of about 24 pigments, not a free RGB picker.** This keeps every combination looking like gouache. It's also a premium-feeling product decision.
3. **One shared shader node group, `SG_Gouache`, in `art/blender/lib.blend`.** Every other `.blend` links to it and never copies it. The recipe:
   - Diffuse → Shader to RGB → a 2–3-band ColorRamp set to Ease;
   - screen-space noise breaking up the band edges;
   - mix toward the warm light tint and the cool shadow tint;
   - low-frequency albedo noise;
   - a Layer Weight dry edge;
   - specular off.

   Use the Standard view transform, Look None, exposure 0. In the compositor, a small Anisotropic Kuwahara per pass, then an alpha displace-and-erode for a ragged edge. Append the node groups from the Blender 5.3 splash file (CC-BY) as a starting point ([Studio blog](https://studio.blender.org/blog/blender-5-3-splash-screen-study/)). Credit them on the credits screen.
4. **Locked cameras and light.**
   - Hollis gets two cameras only: `CAM_34` (3/4 view, about 105 mm or orthographic) and `CAM_profile`.
   - The key light is parented to the camera, top-left.
   - Time of day never relights Hollis; it lives in the plates and the Skia grade.
5. **Reference sheets in `art/bible/`.**
   - About 25 approved style frames.
   - A Hollis model sheet: a 3/4 view, a profile, and 6 expressions.
   - A pigment sheet.
   - A "do / don't" sheet: no outlines, no specular, no gradients wider than one band, no texture that swims.
6. **Grain lives in Skia, not in the assets.** One paper-grain overlay covers the whole screen, so baked grain never stretches on Rive meshes.
7. **Reproducible builds.**
   - The MCP is for interactive iteration. Every action that produces an asset is saved as `pipeline/blender/*.py` and rerun headless: `blender -b art/blender/hollis.blend -P pipeline/blender/render_parts.py -- --out build/hollis`.
   - Storage: `.blend`, `.psd` and `.riv` in Git LFS; outputs in `build/`; shipped assets copied into `app/assets/` by `make assets`.
8. **Automated checks** (`tools/qa/`):
   - `palette_check.py`: on the flat colour pass (an AOV before grain), fail if more than 3% of pixels have ΔE2000 > 8 from the palette's base, light and shadow tints.
   - `budget_check.py`: sizes and dimensions (§5).
   - `icon_lint.py`.
   - `approvals_check.py` (§4).

## 3. How Claude Code drives each class

### 3.1 Hollis model and part renders
1. Run `get_addon_status` and `get_scene_info`. Then `execute_blender_code` builds the model:
   - **Shell:** an ellipsoid dome split into **5 vertebral and 8 costal scutes**, each its own object. Add a marginal rim as a 14th, non-customisable object.
   - **Head and neck:** a head, plus a neck that is a bone chain and is modelled about 30% longer than it ever appears, so it can slide out of the shell.
   - **Eyes:** separate upper- and lower-lid shells, eye whites and pupils.
   - **Limbs:** 4 capsule legs with overlap at the joints, and a tail.
   - **Head shading:** custom normals transferred from a proxy ellipsoid, for one clean shadow shape.
   - Check after every step with `look(max_size=768)`.
2. Rig: bones for the neck chain, lid height and tilt, pupil X/Y, and the legs. The mouth and cheek use shape keys driven by bones.
3. `render_parts.py` renders each part collection on its own: Film Transparent, 16-bit PNG, the other parts hidden rather than held out.
   - Then: compositor inpaint bleed of 6 px with alpha untouched → ImageMagick trim → WebP at quality 85.
   - Pivots: `world_to_camera_view()` projects every bone head to pixel coordinates, which are written to `parts.json` along with each part's offsets.
4. `tools/build_psd.py` stacks the PNGs at those offsets into `hollis_parts.psd`, with layer names = part ids.
   - Plan A: ImageMagick `-page +x+y` with `-set label` **[U]**.
   - Fallback: GIMP 3 batch.

### 3.2 Rive rig and expressions
1. **Founder (about 1–2 hours, once):**
   - Open Rive, then start Claude Code. Register the MCP with `claude mcp add --transport http rive http://127.0.0.1:9791/mcp` ([Rive MCP](https://rive.app/docs/editor/ai/mcp)).
   - Import the PSD; layer positions survive the import.
   - Create meshes on the neck, lids and legs (no MCP mesh tool has been confirmed).
2. **Claude through the Rive MCP:**
   - Create bones at the exact `parts.json` pivots, then bind and weight them (at most 2 influences per vertex where possible).
   - Create the `Hollis` view model with these properties:
     - `lidTop` and `lidTilt`
     - `gazeX` and `gazeY`
     - `neckExtend`
     - `mood` (Enum: deadpan, unimpressed, sleepy, quietly-pleased, side-eye, withdrawn)
     - a nested `Shell` view model with `scute01…13` (Color)
     - accessory slot Enums: `slotHead`, `slotNeck`, `slotShellTop`, `slotShellSide`, `slotFeet`
     - `ambient` (Number)
   - Build the state machine: a blink layer on a randomised timer, a mood layer, and a slow idle "breath" on the neck at 0.2 Hz.
   - Feathered vector ellipses for contact shadows **[U: feather in your runtime version]**.
3. In RN: `useViewModelInstance` plus `useRiveColor('scute07', inst)`, with values set in `onInit` ([RN data binding](https://rive.app/docs/runtimes/react-native/data-binding)).

### 3.3 Scute customisation (decided)
1. In Blender, give each scute a flat emission ID colour and render the mask at 4x on `CAM_34`.
2. ImageMagick isolates each colour, then **potrace** turns it into a filled path. Filled outlines are exactly what a fill needs. Simplify and scale the paths to artboard units.
3. Claude creates 13 paths in Rive, with fills bound to `scute01…13`.
4. On top, render the shell's value pass as **two normal-blend images clipped to the shell path**. This doesn't depend on a multiply blend mode on images in Rive, which is unconfirmed: the [fill docs](https://rive.app/docs/editor/fundamentals/fill-and-stroke) show blend modes per fill and stroke, and [BlendMode](https://rive.app/docs/scripting/api-reference/paint/blend-mode) includes multiply.
   - **shade.webp:** black, with alpha = 1 − value. That gives shading and brush grain.
   - **light.webp:** warm white, with alpha = highlight.

   If a multiply on images turns out to work, collapse the two into one image; that's an optimisation only.
5. The shell is never meshed (it only translates and rotates), so the vectors and raster can't drift apart.
6. **Plan B:** draw the shell in Skia with 13 greyscale masks and a colour filter.

### 3.4 Accessories (~30)
- Model in `accessories.blend`, which links `hollis.blend`.
- Each accessory gets a Child Of constraint to its slot bone and is rendered on `CAM_34` with the shared shader. Output: WebP, about 40 KB each.
- Embed them in the `.riv` and switch with each slot's Enum (solo groups). **This is the default** because it avoids the open questions about referenced and out-of-band asset lifecycles: they resolve only once on v0.5, and there's an iOS remount crash ([issue #449](https://github.com/rive-app/rive-react-native/issues/449)).
- If `hollis.riv` grows past 4 MB, move the accessories to Referenced assets.
- Two batches of 15. Each gets a contact sheet against the Hollis model sheet.

### 3.5 Plants
- One Geometry Nodes generator per species. `growth` 0→1 drives stem length, leaf count and bloom.
- The leaves use the shared gouache shader. Brushstroke Tools is optional, for the hero plants only ([extensions](https://extensions.blender.org/add-ons/brushstroke-tools/versions/)).
- Render 5 stages × 8 species from one bench-level camera, in terracotta pots that all use the same pot asset.
- At runtime, Skia crossfades the stages over 400 ms. Sway is a rotation around a pivot at the pot rim, at 0.1–0.3 Hz. The terracotta sound plays on each stage-up.

### 3.6 Glasshouse plates
- **Scene:** build Victorian ribs, panes and benches procedurally. Textures come from Poly Haven (CC0) through `search_assets`. Sketchfab models must be CC0 or CC-BY only (never NC), and all go through `SG_Gouache`.
- **Layers:**
  - L0 is the outside view; there are 6 views, built as simple painted 2.5D scenes in the same shader.
  - L1 is the back glass and frame.
  - L2 is the mid bench (where plants go).
  - L3 is the floor.
  - L4 is the foreground leaves and frame.
- **Rendering:** a Python loop over view layers, with nearer layers set to Holdout.
- **Time keys:** 4 (dawn, day, dusk, lamp-night).
  - L0: 6 views × 4 keys = 24 renders, at 0.5x.
  - L1–L4: 4 keys each = 16 renders.
  - Crop every layer to its alpha bounding box and add 12% overscan for parallax.
- **Weekly shot cycle:** map days since the shot to a position between two keys. Crossfade the two neighbouring keys in Skia, then apply a `ColorMatrix` grade.

### 3.7 Runtime effects (Skia)
- **View stack:**
  1. Skia canvas: L0 → condensation shader → L1–L3 → plants
  2. `RiveView` (Hollis), transparent
  3. Skia overlay: L4, then a global time-of-day colour wash and the paper grain, both as **normal-alpha** layers with `pointerEvents="none"`
- Separate native views can't multiply-blend across each other, so the grain tile is dark specks plus light flecks with alpha.
- **Condensation:** an SkSL runtime effect. A fog mask (fbm) plus a Voronoi droplet field that refracts the L0 child shader, plus slow streak trails. Uniform `fog` is 0–1 and driven by the rough-day score.
- **Rain:** `Atlas` streak sprites.
- **Light shafts:** additive noise-gradient quads.
- **Battery and motion:** shaders run at 30 fps, pause when the app is in the background, and go static under Reduce Motion.

### 3.8 Icons
- `tools/icons/build.py` uses a small DSL (line, arc, ellipse, polyline, and `hatch(region, angle, spacing, jitter)` using shapely clipping).
  - Output: `viewBox 0 0 24 24`, `stroke-width 1.25`, round caps and joins, `stroke="currentColor"`, no fills.
- `icon_lint.py` rejects any other stroke width, any fill, or a missing viewBox.
- SVGO runs with `removeViewBox` off.
- In RN: `strokeWidth = 1.25*24/size`. Below 16 px, convert strokes to outlines ([svggenie](https://www.svggenie.com/blog/svg-stroke-width-scaling-fix)).
- For 3–4 complex objects (watering can, glasshouse), a Blender Line Art → SVG export can be the draft, then the path is rebuilt in the DSL.

### 3.9 App icon and splash
- **Icon:** render Hollis's head on `CAM_34` at 2048 px, then ImageMagick composites it on the paper colour → `icon.png`, 1024×1024, no alpha.
- **Android adaptive icon:** foreground (art inside the centre ~66%), a paper background, and a **monochrome** silhouette made by thresholding the alpha.
- **iOS:** skip Icon Composer `.icon`, which needs a Mac. Remove the template's default `ios.icon` so `icon.png` is used ([Expo](https://docs.expo.dev/develop/user-interface/splash-screen-and-app-icon/)).
- **Splash:** `splash-icon.png` (1024, transparent, Hollis's head), paper `backgroundColor`, `imageWidth` 200, plus a dark variant.

### 3.10 Store screenshots
- There's no Mac, so capture from a **physical iPhone** running a dev or EAS build. A 6.3" device's native 1206×2622 fits that slot directly.
- Play Store captures come from the Android emulator or a device.
- `tools/store/frame.ts`: an HTML template (paper background, Newsreader caption, one engraved icon) rendered by Playwright to:
  - **iOS 6.9": 1320×2868**
  - **iOS 6.3": 1206×2622** (upload both, since guides disagree on which is required: [Ecranify](https://ecranify.com/guides/app-store-screenshot-sizes), [Nuvex](https://nuvex.design/app-store-screenshot-sizes) **[U]**: check Apple's own page)
  - Android 1080×2400
  - the Play feature graphic, 1024×500
- Preview video: a screen recording, not `generate_video`.

### 3.11 Sounds
- **Plan A, best quality (about 30 minutes of founder time):** record in a quiet room with a phone, 5 takes each:
  - a wine glass tapped with a pen (glass ping)
  - a knuckle on a terracotta pot
  - an old book's page turn
  - a fountain pen scratch
  - rain on a window
- **Plan B:** ElevenLabs `eleven_text_to_sound_v3` through the official MCP. The **paid Starter plan is required for commercial use** ([API](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert)). Fill gaps from Kenney Interface Sounds (CC0) and CC0 Freesound page turns ([Kenney](https://kenney.nl/assets/interface-sounds), [Freesound #23190](https://freesound.org/people/Noizemaker/sounds/23190/)).
- `tools/audio/finish.sh` (ffmpeg):
  - trim leading silence, add a fade-out, mono, 48 kHz, 16-bit;
  - peak −6 dBFS for taps, about −20 LUFS short-term;
  - 3 variants per sound for round-robin, with ±3% pitch.
  - The rain loop is a 20 s seamless AAC, about −24 LUFS.
- No `.ogg` files.
- Playback: preloaded `expo-audio` players with `mixWithOthers`. Sounds tied to Hollis's animation use Rive audio events.

### 3.12 Fonts
- **Newsreader** for all serif text. It's OFL, from Production Type, with optical-size (6–72) and weight axes ([repo](https://github.com/productiontype/NewsReader), [specimen](https://www.csstypestudio.com/library/font/newsreader)). Ship the **static opsz instances** for text and display, because RN variable-axis support is unreliable. Italic is for plate captions.
- **Inter** (OFL) only for tabular numerals and labels at 11 pt or below.
- Subset to Latin with `pyftsubset` and load with `expo-font`.
- Fonts weren't in the earlier research, so this is my choice. Swap if the founder prefers another type.

## 4. Human approval gate
- **For every batch, Claude produces `build/review/<batch>.png`** with ImageMagick `montage`. It shows:
  - the candidate next to the 3 nearest bible frames and the model sheet;
  - a 50% greyscale "squint" version;
  - the palette_check and budget_check results.
- **The founder signs off in `art/approvals.yml`:** `{id, sha256, approved_by, date, notes}`. `approvals_check.py` in CI blocks any shipped asset whose hash isn't approved, so a re-render invalidates the approval.
- **Gates:**

  | Gate | Week | What is approved |
  |---|---|---|
  | G0 | 1 | Style bible and palette |
  | G1a | 2 | Shader on test props |
  | G1 | 4 | Hollis model sheet |
  | G2 | 5 | Rig on a real device: both platforms, 60 fps |
  | G3 | 6–8 | Each batch: plates, plants, accessories ×2, icons, sounds |
  | G4 | 11 | Icon, splash, store set |

- **Kill criterion at G1a:** if the shader still reads as "3D toon" after 3 iterations, switch to an ImageMagick paint-over finish (`-kuwahara 3`, displace wobble, remap) on all renders, and keep the Blender geometry.

## 5. Formats and budgets
| Item | Spec | Budget |
|---|---|---|
| `hollis.riv` | Parts at 3x display size (shell about 840 px wide), WebP in Rive, 30 accessories embedded | ≤ 3 MB; ≤ 150 mesh vertices; ≤ 20 bones; ≤ 2 influences per vertex |
| Plates | WebP q80; L0 at 0.5x; others cropped to alpha bounds | ≤ 14 MB on disk in total; ≤ 60 MB decoded image memory on the scene screen (only 2 time keys resident) |
| Plants | 360 px WebP | about 25 KB each, ≤ 1.2 MB in total |
| Grain | 512 px tile | < 150 KB |
| Icons | SVG | < 2 KB each |
| SFX | WAV, mono, 16-bit, 48 kHz, 80–300 ms | ≤ 40 KB each |
| Rain loop | AAC 96 kbps | ≈ 240 KB |
| Fonts | subset TTF | ≤ 400 KB in total |
| All bundled assets | — | ≤ 25 MB |
| Frame rate | iPhone 12 / Pixel 6a | 60 fps |
| Frame rate | low-end Android (A14 class) | ≥ 30 fps, with condensation reduced |

On Android, enable Rive's bitmap cache for the hero art, because meshed components can rasterise at 1x and look soft ([releases](https://github.com/rive-app/rive-android/releases)).

## 6. Licensing notes
- **Blender:** output is yours, and the add-on is MIT.
- **Splash node groups:** CC-BY. Attribute them in the credits.
- **Poly Haven:** CC0.
- **Sketchfab:** CC-BY models need credit; never use NC models.
- **Rive:** the runtime is MIT, but **Free-plan exports show a Rive splash screen**, so buy Cadet before shipping ([pricing](https://rive.app/pricing)).
- **AI images:** reference only, never shipped. The Nano Banana output terms are unverified, which doesn't matter if nothing ships.
- **Sounds:** ElevenLabs output is commercial only on a paid plan. Kenney and chosen Freesound files are CC0; check each file's licence. BBC SFX is non-commercial, so it's banned.
- **Fonts:** OFL, so bundling is fine. Keep the licence files in `app/assets/fonts/`.
- **Trademarks:** file "Slowglass" and "Hollis" as trademarks. The art's copyright rests on the human-built 3D model and its arrangement.

## 7. What the founder needs to install, buy or sign up for
| Item | Cost |
|---|---|
| Blender 5.3 installed alongside 5.2 (keep 5.2 if the MCP add-on breaks on 5.3 **[U]**) | Free |
| MCP for Blender: already installed; **skip Premium** | $0 |
| fal.ai API key, pay-as-you-go, for about 40 style frames with Nano Banana Pro (about $0.134 each) | about $10–20 once |
| Rive desktop app (Early Access build if MCP tools are missing) | Free to build |
| **Rive Cadet**, 1 seat, before shipping | **$108/yr** (or $17/mo) |
| ImageMagick 7 (`winget install ImageMagick.Q16-HDRI`), libvips, ffmpeg (winget), potrace, Python 3.12 with uv (shapely, numpy, Pillow, fonttools, colour-science), Node with svgo and Playwright | Free |
| ElevenLabs Starter, 1–2 months, only if Plan B audio is used | $6/mo |
| GIMP 3.2 (fallback for PSD assembly) | Free |
| Apple Developer Program | $99/yr |
| Google Play developer account | $25 once |
| Git LFS storage (check the GitHub quota **[U]**) | $0–5/mo |

**Total in cash: about $250–270 in year one**, including the store fees. No Figma upgrade, Recraft, Midjourney or Premium.

## 8. Risks and fallbacks
| Risk | Fallback |
|---|---|
| The Rive MCP can't import images or make meshes | The founder does the PSD import and meshes by hand (about 2 hours); Claude still does the bones, view model and state machine |
| The MCP can't create arbitrary bezier paths | The founder imports `scutes.svg` into Rive by hand, and Claude does the bindings |
| The shader looks 3D-toon | The G1a kill criterion triggers the ImageMagick paint-over; the 5.3 splash node groups are the stronger base |
| MCP for Blender is unstable on 5.3 | Stay on 5.2 and rebuild the shader without the Camera Info node |
| Raster parts look soft on Android | Bitmap cache, and 3x source parts |
| Memory or fps on low-end Android | L0 at 0.5x, only 2 time keys resident, condensation at 15 fps or static |
| The Nitro RN Rive API churns | Pin versions; a week-1 spike proves the colour binding and the transparent `RiveView` over Skia on both platforms |
| The ImageMagick layered-PSD write fails | GIMP 3 batch |
| No Mac for iOS screenshots or icon | Physical-device captures and a plain `icon.png` |
| Scute colour combinations look garish | The curated 24-pigment swatch set only |
| Accessories bloat the `.riv` | Move them to Referenced assets |

## 9. Order of work (12 weeks)
| Week | Work |
|---|---|
| 1 | Installs, repo skeleton, `palette.json` and sync, about 40 fal.ai style frames → **G0**. Tech spikes: RN Rive colour binding and a transparent `RiveView` over a Skia canvas on an iPhone and a Pixel; the alpha-shade scute test |
| 2 | `SG_Gouache` and compositor work on test props (pot, leaf, sphere); grain tile (founder phone scan of watercolour paper, or procedural) → **G1a** |
| 3–4 | Hollis model, scutes and rig; `render_parts.py`; `parts.json`; PSD; scute vectors → **G1**. Rive import, meshes, MCP bones, view model, state machine |
| 5 | Rig on device → **G2**. Glasshouse model, time keys, L1–L4 renders; Skia scene stack |
| 6 | 6 outside views; condensation, rain and shaft shaders; weekly-cycle grade → **G3 plates** |
| 7 | Plants (8 × 5) → G3. Accessories batch 1 → G3 |
| 8 | Accessories batch 2 → G3. Icon generator and lint → G3 |
| 9 | Sounds (record or generate, then finish) → G3. Fonts and type scale; Rive audio events |
| 10 | Performance and budget pass on low-end Android; tuning |
| 11 | App icon, splash and store screenshots → **G4**. Credits and licence screen |
| 12 | Buffer. Buy Rive Cadet, re-export without the splash, final `make assets`, release builds |

## 10. Still unverified
1. Whether the Rive editor MCP can import images, create meshes, and create arbitrary paths.
2. Whether Rive offers multiply blend on images; the plan avoids depending on it.
3. Whether vector feather is available in your runtime version.
4. Whether MCP for Blender works on Blender 5.3, and whether the splash node groups open in 5.2.
5. ImageMagick's layered-PSD syntax.
6. Which iPhone screenshot size Apple currently requires. Sources conflict ([Adalo](https://studio.adalo.com/blog/app-store-screenshot-sizes-2026), [Ecranify](https://ecranify.com/guides/app-store-screenshot-sizes)), so upload both 6.9" and 6.3".
7. Your Git LFS quota.
8. Whether ElevenLabs' MCP still caps clip length.

Font licence and axes are confirmed from these sources: [fontpair](https://fontpair.co/fonts/google/newsreader), [csstypestudio](https://www.csstypestudio.com/library/font/newsreader).
