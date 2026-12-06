---
name: gouache-pipeline
description: The Slowglass art pipeline. It covers driving Blender through the Blender MCP to build and render gouache-style assets (Hollis the tortoise, props, plants, glasshouse plates), the shared SG_Gouache shader and palette, the human approval gate, and exporting the Skia cutout rig (`hollis.rig.json` plus atlas) for `packages/character`. Use it whenever you touch Blender, `mcp__blender__*` tools, `assets-src/`, `tools/rig-export/`, `apps/mobile/assets/`, the character rig, scute colours, renders, sprites, atlases or any shipped image, even for a "quick test render". Never use paid generators.
---

# Gouache pipeline

**Rule zero: no AI-generated pixels ship.** Every shipped pixel comes from (1) a Blender render of a `.blend` in git made by a script in git, (2) a deterministic ImageMagick or libvips post-process script, (3) code (SVG generators, Skia shaders), or (4) recordings or CC0 sound. That makes it repeatable, copyrightable and free of drift (`docs/research/05-asset-pipeline.md` §0).

**Rive is gone.** The character is a Blender-authored 2D cutout rig played by react-native-skia and Reanimated (PLAN A3, 06 §9, ADR-0012, SPEC-021). Wherever 05 or 07 says Rive, `.riv`, the Rive MCP or `useRiveColor`, read it as the Skia rig, `hollis.rig.json` and the SkSL scute shader.

## Blender MCP: tools allowed and banned

| Tool | Use |
|---|---|
| `get_addon_status`, `get_scene_info` | **Always first.** Read the Blender version, enabled libraries and generators, and the current scene. |
| `execute_blender_code` | All modelling, shading, rigging and rendering, as Python with `bpy`. |
| `look` | Check after every meaningful step. Use `max_size=768` or smaller to keep context cheap. |
| `search_assets` / `import_asset` | Reference or blockout only, and only CC0 sources (Poly Haven). Record the licence in the asset's commit. Nothing imported ships unless it is re-modelled and shaded with SG_Gouache. |
| `generate_image`, `generate_video`, `generate_3d`, `generate_gaussian_world` | **Banned.** They cost money or credits (zero-spend rule), break rule zero, drift in style, and `generate_3d` fuses parts into one mesh. Style-bible references need the founder's explicit go and are never shipped. |
| `record_trajectory_feedback`, `disable_telemetry` | Not needed for asset work. |

## Script rules (someone else's Blender, any locale)

1. **Look nodes up by type, never by name.** Names are localised. Example: `next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")`.
2. **Never hardcode enum identifiers.** Read them from RNA, for example `[i.identifier for i in bpy.types.RenderSettings.bl_rna.properties["file_format"].enum_items]`.
3. **Render engine:** read `scene.render.engine`, then assign inside `try/except TypeError`. The error message lists the valid engines (EEVEE's identifier differs between versions).
4. **Colours go on shader node inputs.** `material.diffuse_color` only affects the viewport.
5. **Every asset-producing action is saved as a script** and re-run headless before it counts: `blender -b <file>.blend -P <script>.py -- --out build/<batch>`. The MCP is for iteration, not for production output.
6. **Link, don't copy,** the shared node groups from the library `.blend`.

Snippets for each rule are in `references/blender-recipe.md`.

## Look and consistency

- **`SG_Gouache`** (one shared node group): Diffuse, then Shader to RGB, then a 2-3-band ColorRamp (Ease), screen-space noise on the band edges, a mix toward warm light and cool shadow tints, low-frequency albedo noise, a Layer Weight dry edge, specular off. Standard view transform, Look None, exposure 0. Compositor: a small Anisotropic Kuwahara, then alpha displace-and-erode.
- **Palette:** the palette JSON is the single source of truth (about 16 pigments, each with base, warm light and cool shadow). A generator emits the Blender `PAL_Slowglass` group, `palette.png`, the design-system colour tokens and the scute palette uniforms. Scutes use a curated swatch set of about 24 pigments, never a free RGB picker.
- **Locked cameras:** Hollis has `CAM_34` and `CAM_profile` only. The key light is parented to the camera, top-left. Time of day never relights Hollis; it lives in the plates and the Skia grade.
- **Grain lives in Skia,** not in assets.
- **Never draw:** pinned or dead insects, skulls, wilted plants, broken objects, scales or bodies, numerals on cards, coins, chests or gems, sparkles, glows or purple AI gradients.

## The Skia cutout rig export

The full recipe is in `references/rig-export.md`. In short:
1. Render the layered parts (head, upper and lower lids, pupils, neck segments, shell base, the shell **ID map**, legs, accessories) with SG_Gouache at `CAM_34`, Film Transparent, 16-bit PNG, other parts hidden (not held out).
2. In the same `.blend`, build the 2D cutout rig: a textured subdivided plane per deformable part (about 150 vertices in total), an armature with at most 20 bones, at most 2 influences per vertex, and key poses as Actions.
3. `tools/rig-export/export_rig.py` writes `hollis.rig.json` (bones in topological order with `parent < index`, parts, meshes, pose clips) and packs `hollis.atlas.webp` (at most 2048x2048).
4. zod validates the rig at build time. Budgets: rig.json at most 200 KB, atlas at most 3 MB on disk, all bundled assets at most 25 MB.
5. Scutes are recoloured by an SkSL shader that reads the ID map and `uniform half3 palette[13]`. Rings are a procedural Skia overlay. No potrace.

## Paths (canonical tree, 06 §11.1; W1 owns these)

`assets-src/` (Blender sources and art; `.blend` files in Git LFS) - `tools/rig-export/` (`export_rig.py`, atlas packer) - `apps/mobile/assets/{rig,images,sounds,fonts}/` (shipped outputs) - `packages/character/` (runtime) - `packages/design-system/` (tokens). The 05 doc's `art/`, `pipeline/blender/` and `app/assets/` paths predate the canonical tree. Use the canonical paths, and ask O if a path is missing.

## Approval gate (nothing ships unapproved)

For every batch, produce a review montage: the candidate next to the 3 nearest bible frames and the model sheet, a 50% greyscale "squint" version, and the palette and budget check results. The founder signs off per asset with `{id, sha256, approved_by, date, notes}`. CI blocks any shipped asset whose hash isn't approved, so a re-render invalidates the approval. **Never write an approval entry yourself.**

## Before you finish an art task

- [ ] Every output was regenerated by a committed script, headless.
- [ ] No banned MCP tool was called. No paid service was touched.
- [ ] Palette check: on the flat pass, no more than 3% of pixels at ΔE2000 > 8 from the palette tints. Budgets met.
- [ ] Rig changes: zod validation, pose snapshot tests and size budgets pass. Rig Lab screenshots are attached for the founder.
- [ ] Review montage is in the PR. Approval is requested, not assumed.
