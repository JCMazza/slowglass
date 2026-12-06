## blender-npr
# Slowglass art pipeline research: Blender 5.x painterly rendering, MCP for Blender, and Blender-to-Rive export (as of 2026-12-06)

Nothing here uses Fable. The pipeline uses only Blender with the MCP for Blender tools, the Rive editor MCP, Skia, and optionally GIMP or Krita. WebSearch only; nothing was fetched. **[UNVERIFIED]** marks claims I could not confirm from a primary source.

---

## Recommended pipeline

1. **Build Hollis by hand in Blender with `execute_blender_code`.** Don't use image-to-3D for the hero model (reasons in §2.4). A Klassen-like character is a handful of simple forms: a domed shell made of 13 separate scute meshes, a head, a telescoping neck, 4 stumpy legs, separate eyelid shells, and eyeballs. A real tortoise carapace has 5 vertebral and 8 costal scutes, which is exactly your 13. Each scute can be its own object or material slot, so the colour masks come for free.
2. **Use AI generation only for concept art, style frames and a proportion reference.** That means `generate_image` (Nano Banana Pro), at most one or two `generate_3d` blockouts, and AI-generated paper and brush textures.
3. **Shade in EEVEE with a gouache node group** (§1). Use the Standard view transform, fixed lights, no outlines, and edge breakup in the compositor.
4. **Render rig parts as separate transparent PNGs, then WebP.** The shell becomes vector scute paths with bound colours plus a grayscale multiply texture (§3.2). Accessories are separate referenced assets.
5. **Put the paper grain, condensation, rain and time-of-day grade in Skia**, not baked into each asset. One shared grain layer looks consistent everywhere and doesn't stretch when Rive meshes deform. This is the main protection against an "AI slop" look.

---

## 1. Gouache from 3D in Blender 5.x

### Version note
- You have **5.2 LTS**. **Blender 5.3 came out on 2026-11-10** and adds **EEVEE Material Lighting nodes**, which give per-light control of shading: Light Accumulation, Light Info, Light Evaluation (diffuse/specular term, attenuation, direction), Shadow Raycast, Attribute in Light mode, and Vector Transform in Light space. They are aimed at toon and stylized shading. [release notes](https://developer.blender.org/docs/release_notes/5.3/eevee/), [press](https://www.blender.org/press/blender-5-3-release/), [CG Cookie](https://blog.cgcookie.com/posts/everything-new-in-blender-5-3/)
- **Recommendation:** install 5.3 alongside 5.2. The gouache reference file below is a 5.3 file. **[UNVERIFIED]** whether the MCP for Blender add-on is confirmed working on 5.3. One article claims it is: [dev.to](https://dev.to/indiebots/blender-ai-add-ons-that-work-in-blender-53-2026-279h).
- 5.1 added a **Raycast shader node** that works in Cycles and EEVEE (screen-space only in EEVEE) and is useful for NPR stylization. [5.1 rendering notes](https://developer.blender.org/docs/release_notes/5.1/rendering/)
- There is **no official "NPR engine" yet.** The multi-stage NPR compositing project is still a plan on [devtalk](https://devtalk.blender.org/t/npr-project-multi-stage-compositing/40758). There is an unofficial 5.1 NPR fork ([bb-yi/blender](https://github.com/bb-yi/blender/blob/npr-port-5.1/blender-5.1-npr-features-and-usage.md)), but I would avoid it for production.

### The best free reference: Blender 5.3 splash file
- The "OVERGROWN" production file is CC-BY, about 321–337 MB. It contains:
  - a **gouache shader node group** with "painterly normal faceting" (controls for strength, scale and rotation, plus scratches, sprinkles and blobs)
  - **Kuwahara filtering per render pass** in the compositor
  - a "Painterly Defocus" group that uses the new Camera Info node
  - brush-stroke shadow casters
  - colour management through the **Toney** node instead of AgX
- [Studio blog](https://studio.blender.org/blog/blender-5-3-splash-screen-study/), [BlenderNation](https://www.blendernation.com/2026/11/28/blender-5-3-splash-screen-study-explore-the-overgrown-production-file/)
- Pull the node groups out with File > Append. **[UNVERIFIED]** whether they open in 5.2; the Camera Info node may be 5.3-only.

### Gouache shader recipe (EEVEE)
1. **Light quantize.** Diffuse BSDF, then **Shader to RGB** (EEVEE only, documented in the 5.2 manual), then a ColorRamp with 2–3 bands. Use the Ease setting rather than Constant so the band edges are soft like gouache. [overview](https://blendedboris.com/our-blog/tpost/nonphotorealistic-rendering-styles-blender&gsessionid=wXjRIEn9nt3qBY1YM0x0Vejl3muYYU4apynJEEw8T0n7NnTiBoRJAg)
2. **Break up the band edges.** Add a noise or paper texture in screen space (Texture Coordinate > Window) to the light factor before the ramp. Screen space keeps the brush grain from swimming across the form. NPR Shader Kit's "painterly" mode does the same thing: posterize, then noise-broken band edges, then warm light and cool shadow. [Superhive docs](https://superhivemarket.com/products/npr-shader-kit--stylized-rendering/docs)
3. **Warm light, cool shadow.** Mix each part's base pigment toward a warm tint in light and a cool, slightly desaturated tint in shadow. Gouache shadows are a separate mixed colour, not a darkened version. Turn specular fully off.
4. **Pigment unevenness.** Add a low-frequency, low-amplitude noise to the albedo, plus a slightly darker "dry edge" from a Fresnel or Layer Weight factor pushed through a ramp. This works as a gouache-style edge accent without drawing outlines.
5. **Clean shadow shapes on the face.** Simplify the normals: Data Transfer of custom normals from a smoothed proxy sphere or ellipsoid to the head. Deadpan faces need one big, clean shadow shape. The splash file's normal-faceting group is the alternative.
6. **Colour management.** Use the **Standard** view transform, Look None, exposure 0, so the palette hex values come out exactly as specified. AgX and Filmic shift hues. (Standard Blender behaviour; the splash file uses Toney instead.)
7. **No outlines.** Skip Freestyle and inverted hull. Separate shapes by value and hue, as in your art direction.

### Edge breakup and paper (compositor)
- Use **Anisotropic Kuwahara** with a small size, per pass. Too large a kernel wipes out the texture. [splash study](https://studio.blender.org/blog/blender-5-3-splash-screen-study/), [Maxime Heckel on tuning](https://blog.maximeheckel.com/posts/on-crafting-painterly-shaders/)
- **Alpha edge breakup:** Displace node driven by a noise texture on the alpha, with a slight erode, to get a ragged dry-brush silhouette.
- **Shader-based Kuwahara** (SouthernShotty) gives painted-looking textures before lighting. [80.lv](https://80.lv/articles/tutorial-how-to-make-any-texture-look-painterly-in-blender)
- **Paper texture:** use it only for previews in Blender. In production, apply one paper and grain overlay in Skia over the whole screen, because baked grain stretches when Rive meshes deform.

### Free and paid add-ons
| Add-on | Price | Notes |
|---|---|---|
| Brushstroke Tools (Blender Studio) | Free | Geometry Nodes 3D brushstrokes; compatible with 5.2 LTS; heavy. Best for plants and environment, not rig parts. [extensions](https://extensions.blender.org/add-ons/brushstroke-tools/versions/), [CGChannel](https://www.cgchannel.com/2024/11/get-the-blender-studios-free-brushstroke-tools-for-blender/) |
| Painterly Brush Stroke Shading ("Brushed Shading") | ? | Rotates normals through a hand-painted stroke map. [BlenderArtists](https://blenderartists.org/t/add-on-painterly-brush-stroke-shading-for-stylized-npr-renders/1612169) |
| NPR Shader Kit | Paid | Painterly and watercolour node groups for Blender 4.2–5.2. [Superhive](https://superhivemarket.com/products/npr-shader-kit--stylized-rendering) |
| NPR Starter Kit | Paid | For 5.1+; AOV-based compositor linework. [Gumroad](https://pixelsandpolygons.gumroad.com/l/npr) |
| Deep Paint | Paid | Grease Pencil and texture-paint brushes (watercolour, pastel); EEVEE only; supports 5.0. [Gumroad](https://gakutada.gumroad.com/l/DeepPaint) |

### Grease Pencil v3
- Fills can be flat, gradient or texture.
- The Line Art modifier has a **"Fill Strokes"** option that generates filled regions instead of lines. **[UNVERIFIED]** exactly which version added it. [5.3 manual](https://docs.blender.org/manual/en/latest/grease_pencil/modifiers/generate/line_art.html), [GP materials](https://docs.blender.org/manual/en/latest/grease_pencil/materials/index.html)
- Main uses for you:
  - small hand-drawn details (wrinkles on the neck, the dry-brush cheek mark)
  - generating clean **vector scute outlines** for SVG export (§3.2)
- Line Art gets heavy in large scenes, so bake it.

### Keeping Hollis consistent across poses and expressions
- **One master `hollis.blend`** containing the meshes, a locked palette node group (one named RGB node per pigment), the materials and the rig. Link it into shot and pose files with Library Overrides, never copies.
- **Fixed lighting for the character.** Parent the key light to the camera (top-left, painted-plate convention) so the shadow shapes match on every render. Handle time-of-day in the environment plates and the Skia grade, not by relighting Hollis.
- **Few camera angles.** Klassen-style characters rarely turn, so commit to one canonical 3/4 view plus a profile. Use a long lens (85–135mm equivalent) or orthographic to keep the flat look. Skip full turnarounds; each extra angle is a complete second set of rig parts.
- **Expressions:**
  - eyelids are separate meshes driven by bones (lid height, lid tilt)
  - pupils are bones for gaze
  - the neck is a bone chain for extension and droop
  - mouth and cheek use shape keys
  - Blender's Pose Library stores only actions. To store shape keys there, drive them from a bone. [Blender Studio answer](https://studio.blender.org/training/stylized-character-workflow/5da05942e2e7bac4cc81bd5a/)
  - Pose Shape Keys add-on (Blender Studio) for corrective shapes. [link](https://studio.blender.org/tools/addons/pose_shape_keys)
- **Expressions belong in Rive at runtime.** In Blender you only render the extreme lid and pupil states as parts.

---

## 2. MCP for Blender ([mcp-for-blender.com](https://www.mcp-for-blender.com/docs/), [GitHub](https://github.com/ahujasid/mcp-for-blender))

### 2.1 What it is
- A free, MIT-licensed add-on and server, installed with `uvx mcp-for-blender@latest`.
- Tools: `execute_blender_code` (full bpy), `look`, `search_assets`/`import_asset` (Poly Haven, Sketchfab, Poly Pizza), `generate_3d`, `generate_image`, `generate_video`, `generate_gaussian_world` (World Labs).
- Check `get_addon_status` to see which providers are enabled. Entries marked "(Premium)" are covered by the Premium licence.

### 2.2 Providers
**`generate_3d`**
- Providers: Tripo, Hunyuan3D, Hyper3D Rodin, Meshy.
- `provider=auto` tries Premium first, then your own keys.
- `quality`: standard or high. High needs Premium and isn't available for Meshy, or for Tripo on your own key.
- Each run is about 1–3 minutes. After the 45 s maximum `wait_seconds` it returns a job handle you poll.
- Rodin on your own key accepts up to 5 view images of one object; Premium uses only the first image.
- [integrations](https://www.mcp-for-blender.com/docs/concepts/integrations-overview), [Meshy](https://www.mcp-for-blender.com/docs/integrations/meshy)

**`generate_image`**
- Uses Google **Nano Banana Pro** on Premium. On your own **fal.ai** key you can choose Nano Banana Pro or Nano Banana 2.
- `images` accepts up to 6 references, or `"camera"`. The camera option finishes the scene camera's shot into a realistic still with the same layout.

**`generate_video`**
- Own key: about $0.75–1.25 at 480p.
- Premium: 1, 2 or 3 high-quality generations at 480p, 768p or 1080p.
- [README](https://github.com/ahujasid/mcp-for-blender), [blockout-to-video](https://www.mcp-for-blender.com/docs/tools/blockout-to-video)

**Privacy:** images and layout renders are uploaded to fal.ai or to the Premium server.

### 2.3 Premium vs your own keys
| Plan | $/mo | Standard gens | High-quality gens |
|---|---|---|---|
| Hobby | 10 | 25 | 0 |
| Pro | 20 | 25 | 8 |
| Studio | 60 | 60 | 30 (3 concurrent) |
| Max | 100 | 100 | 50 (3 concurrent) |

- What counts as standard: Meshy 7.1, Hunyuan3D v3.1 Rapid, Tripo with standard textures (Pro and up), and one `generate_image`.
- What counts as high quality: Hunyuan3D v3.1 Pro, Tripo HD, **every Rodin generation**, and **every Tripo image-to-3D**.
- Allowances don't roll over. Failed generations aren't charged. Each licence key works on 3 machines.
- Sources: [docs/premium](https://www.mcp-for-blender.com/docs/premium); prices from [Voyager, 2026-11-19](https://voyager.so/blog/blender-mcp) and [AIGamer](https://www.aigamer.gg/guides/blender-ai-mcp-claude).
- **Conflicts:**
  - One source describes monthly *credits* (750/1,500/3,600/6,000) rather than generations ([premium page](https://www.mcp-for-blender.com/premium)), so the billing model may have changed. Check the page before buying.
  - [StraySpark](https://www.strayspark.studio/blog/official-blender-mcp-server-comparison-2026) gives different, probably outdated numbers.
  - The Tripo own-key situation conflicts between the README and the integrations page.
- **Own keys:** Tencent Cloud for Hunyuan, Hyper3D for Rodin, fal.ai for images and video, a paid Meshy plan for Meshy, World Labs for worlds. You pay each provider directly.
- **Suggestion:** one month of **Pro ($20)** covers about 25 concept images plus 8 high-quality image-to-3D attempts, which is enough for the exploration phase. After that, a fal.ai key on pay-per-use is enough for occasional images.
- Not the same product: "Blender MCP Pro" by abyo is unrelated.

### 2.4 Is image-to-3D from a concept painting a good base for a stylized tortoise?
Only as a **blockout or proportion reference**, not as the final asset. This is my reasoning from the sources, not a tested result.
- **What each provider is good at** (vendor and aggregator comparisons, no stylized benchmark exists; treat with caution):
  - Tripo: cleanest topology, quad option.
  - Rodin Gen-2.5: best detail and "painted look", but meshes of around 1M triangles.
  - Hunyuan 3.1: dense geometry, plainer textures.
  - [inker.si](https://inker.si/blog/best-ai-3d-model-generators-2026), [makerful](https://www.makerful.ai/articles/ai-3d-model-generators-compared), [blenderai.org](https://blenderai.org/compare/best-image-to-3d-ai)
- **Why it's a poor final asset for this project:**
  - The generated textures bake in lighting and detail that fight a flat gouache shader. You would throw them away anyway.
  - You need **13 clean, separable scute regions** and separate eyelid and neck parts. Generated meshes are a single fused, triangulated object ("one object, never parts", according to the server's own instructions).
  - Each new generation drifts in style, so you can't regenerate it consistently.
- **Better approach:**
  1. Generate 3–6 concept paintings with `generate_image` and pick one.
  2. Optionally run one Tripo or Rodin image-to-3D and use it as a semi-transparent reference.
  3. Model Hollis procedurally with `execute_blender_code`: an ellipsoid dome split into scutes, capsule legs, and a head and neck chain. Check each step with `look`.
  4. Sculpt small refinements.
- Klassen-style forms are simple, so a hand-built model will look *more* premium and stay controllable.

### 2.5 Other MCP tools
- **`generate_image(images=["camera", styleRef])`:** good for **style frames** and testing the look of the glasshouse. **Never use it for rig parts or production plates.** It isn't deterministic, changes details from run to run, and is the most likely source of slop.
- **`search_assets`:**
  - Poly Haven is CC0: HDRIs to light environment drafts, plus wood, terracotta and glass textures.
  - Sketchfab licences vary. Avoid NC, and keep CC-BY attributions.
  - Good for glasshouse ironwork, pots, benches and plants, which then go through the gouache shader.
- **`generate_gaussian_world`:** splats don't take a gouache shader well. At most use it as a layout reference for the 6 outside views.

---

## 3. Export from Blender to Rive (mobile)

### 3.1 Rig parts as layered images
- **What Rive supports:**
  - Mesh deformation of raster images with bones, max 4 influences per vertex.
  - PSD import that **keeps layer names, positions and order**.
  - A mesh can be copied onto another image.
  - [Rive blog](https://rive.app/blog/new-features-released-mesh-deformation-and-psd-support), [meshes](https://rive.app/docs/editor/manipulating-shapes/meshes), [bones](https://help.rive.app/editor/manipulating-shapes/bones)
- **Per-part render recipe** (a Python loop through `execute_blender_code`):
  1. Same camera, same light rig, Film > Transparent, PNG RGBA 16-bit (or EXR), Standard view transform.
  2. For each part collection (shell, head, neck_ext, legs FL/FR/BL/BR, tail, lid_upper ×N states, pupil, eye_white, mouth states), set every other part to not render (don't hold them out), so each PNG is **complete underneath any overlap**.
  3. **Overdraw:** model the neck longer than it ever appears, so it can slide out of the shell, and give legs extra overlap at the joints.
  4. **No cast shadows between parts.** A baked shell shadow on the neck goes wrong as soon as the neck moves. Make contact shadows separate soft vector shapes in Rive (using Rive's feather feature; **[UNVERIFIED]** that feather is available in your runtime version).
  5. **Edge bleed:** before export, dilate the colour into the transparent pixels (compositor Inpaint node, 4–8 px) while keeping the alpha unchanged. This prevents dark halos when Rive scales or deforms the image.
- **Resolution:** match the on-screen size at 3x. For example, if Hollis is about 280 pt wide, his parts are about 840 px. Rive warns that **image dimensions, not file size, drive memory**. Use WebP compression in Rive's Assets panel. [best practices](https://rive.app/docs/getting-started/best-practices), [optimizing](https://rive.app/blog/a-designer-s-guide-to-optimizing-files-and-workflows)
- **Getting parts into Rive:**
  - **Option A:** assemble a layered PSD (GIMP 3 or Krita, or a Python script) and import it. Positions survive the import.
  - **Option B:** the official **Rive editor MCP** (desktop only, `127.0.0.1:9791/mcp`) can create artboards, shapes, "asset-based elements" and **bones (create, bind, weight)**. **[UNVERIFIED]** whether it can import new PNGs or create meshes; the excerpt doesn't list meshes. Rive's built-in AI Agent does list bones *and meshes*. [Rive MCP](https://rive.app/docs/editor/ai/mcp), [AI Agent](https://rive.app/docs/editor/ai-agent/ai-agent)
  - The likely mix: PSD import by hand, then the MCP or Agent for bones, state machines and view models.
  - Third-party .riv-writing servers exist ([ODU33104/rive-mcp](https://github.com/ODU33104/rive-mcp), [Aristote-code/rive-mcp](https://github.com/Aristote-code/rive-mcp)). They are unvetted, so don't install them without review.
- **Accessories (~30):** render each one separately in its attachment pose, attach it to the relevant bone, and set it to the **Referenced** out-of-band export mode so the .riv stays small and accessories load on demand. A view-model **Image** property can swap the image per instance. [assets](https://rive.app/docs/editor/fundamentals/assets-overview), [property types](https://rive.app/docs/editor/data-binding/property-types)

### 3.2 Runtime tinting of the 13 scutes
- **Constraints, confirmed:**
  - Data binding gives you **Color properties for shape fills and strokes**. In RN they are set with `useRiveColor('Prop', instance)` or `riveRef.setColor(...)`; the hook signature differs between versions. [RN data binding](https://rive.app/docs/runtimes/react-native/data-binding)
  - I found **no bindable tint for image nodes**.
  - **Rive cannot clip to an image's alpha**, only to paths ("Clip to Images" is a feature request). [clipping](https://rive.app/docs/editor/manipulating-shapes/clipping), [forum](https://rive.app/community/forums/support/fsnLLkXUaA62/clipping-to-imported-image-png/ftjPEtSJSNky)
- **Workable approach:** the shell is rigid, so vectors and raster line up perfectly.
  1. In Blender, give each scute a flat emission ID colour and render a mask at the canonical angle. Convert it to clean vector paths, either via Grease Pencil Line Art fill and Blender's SVG export, or by tracing in GIMP or Inkscape. Import the SVG into Rive.
  2. Each scute path gets a fill **bound to `scute01…scute13` Color properties**.
  3. On top, render a **grayscale gouache "value and texture" pass** of the shell (shading, plus brush grain, plus a slightly darker band at the seams). Put it on the shell clipped to the shell path, with **Multiply** blend. Blend modes exist in Rive's paint API, including multiply. [BlendMode](https://rive.app/docs/scripting/api-reference/paint/blend-mode) **[UNVERIFIED]** whether the editor exposes per-image blend modes. If it doesn't, the fallback is per-scute grayscale images clipped by their own path.
  4. Default palette colours live in the view model. The user's choices are set from RN.
- **Fallback outside Rive:** draw the shell in Skia, tinting 13 mask images with a colour filter. You lose the shared rig transforms, so I'd keep this as plan B.

### 3.3 Sprite sequences
- Use them only for things that can't be rigged: plant growth stages, a page-turn flourish.
- Render "on twos" (12 fps) for a hand-made feel, and keep them short and small. Every frame is a separate image in memory.
- Condensation, rain on glass and light shafts work better as **Skia runtime shaders** layered over the plates.

### 3.4 Parallax environment plates (glasshouse)
- **Scene:** one `glasshouse.blend` with depth collections: `L0_outside_view` (×6 variants), `L1_back_glass_frame`, `L2_mid_plants_bench`, `L3_floor`, `L4_foreground_leaves_frame`.
- **View layer per depth:** exclude the other layers, and set the nearer ones to **Holdout** so occlusion is cut out cleanly. Use Film > Transparent and a File Output node per layer, or a Python loop that toggles `view_layer.use`. [view layers](https://artisticrender.com/how-view-layers-can-help-you-render-large-scenes-with-less-memory-in-blender/), [holdout](https://irendering.net/save-time-rendering-with-blenders-view-layers-settings/)
- **Time of day:**
  - Script 3–4 key lighting presets (dawn, noon, dusk, night lamp) as one data-block per preset: a sun rotation and colour plus a world colour. Loop over times × layers through `execute_blender_code`.
  - In the app, crossfade between neighbouring keys and grade the in-between states with a Skia colour matrix or LUT. That is much cheaper than many renders, and light can follow the weekly cycle smoothly.
- **The 6 outside views:** only `L0` changes, so render 6 × time-keys for L0 and keep the frame layers shared.
- **Memory:**
  - A full-bleed 1290×2796 RGBA plate is about 14 MB decoded.
  - Render far layers at 0.5x; they are soft anyway, and gouache hides it.
  - Crop each layer to its alpha bounding box plus an offset.
  - Add 10–15% overscan for parallax travel.
  - Ship as WebP.
  - As a rough rule for low-end Android, keep resident textures to about 1024–2048 px ([general guide](https://ilovesprites.com/blog/texture-atlas-mobile-godot-cocos-guide), not Rive-specific).
- **Paper grain** goes on top of everything as one Skia overlay. Condensation strength is a uniform driven by "rough day" state.

---

## Unverified or open items
1. Whether the Blender 5.3 splash gouache node groups open in 5.2.
2. Whether the Rive editor MCP can import PNGs and create meshes (bones are confirmed).
3. Whether the Rive editor offers multiply blend on images, and whether feather is in your runtime.
4. The MCP for Blender Premium billing model (generations vs credits) and the Tripo own-key status.
5. The Grease Pencil Line Art "Fill Strokes" option: which version added it.
6. The image-to-3D quality rankings come from vendor and aggregator sites; there is no stylized-character benchmark.
