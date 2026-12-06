## rive-figma
# Slowglass research: Rive, Figma MCP and line-icon generation (as of 2026-12-06)

All findings come from WebSearch result summaries. WebFetch failed (model error), so I could not open primary pages to check the exact wording. Items marked **[UNVERIFIED]** come only from third-party sites or have conflicting sources.

---

## 1. Rive

### 1a. Pricing and exports (late 2026)
- **The Free plan can export `.riv` files for a commercial app, but every Free export plays a Rive splash screen.** Any paid plan (Cadet or higher) removes it. Rive's own pricing page says Rive is "free to build with" and that free exports play a splash screen. Rive's blog says runtimes are free, with no runtime fee, and exports keep working forever. Runtimes are MIT licensed. Sources: [rive.app/pricing](https://rive.app/pricing), [Rive docs: pricing](https://rive.app/docs/account-admin/pricing), [Rive blog: $9/mo plan](https://rive.app/blog/rive-s-new-9-mo-plan)
- **Plan table** (from Rive's docs, via search snippet):

| Plan | Price | Key items |
|---|---|---|
| Free | $0 | Exports with splash screen; 3 collaborative files; State Machines, Data Binding and Scripting; 50 CLI publishes/pushes per month |
| **Cadet** | **$108/seat/yr (~$9/mo), or $17 billed monthly; max 3 seats** | **Exports without splash screen**; unlimited files; 500 CLI publishes/pushes per month |
| Voyager | $384/seat/yr (~$32/mo), or $49 billed monthly; max 25 seats | Libraries, collaboration, CDN hosting |
| Enterprise | ~$120/seat/mo **[UNVERIFIED]** | Extended support |

- History: in Oct 2025 Rive made exports paid-only and introduced Cadet. Free exports later came back with the splash screen. Pages saying "Free can't export" (Softwr, vijaytalksai) are out of date. [exodeui commercial-use explainer](https://www.exodeui.com/questions/is-rive-free-for-commercial-use/)
- Free plan limits per third-party sites: 10 MB per imported asset, 1 project, no batch export. **[UNVERIFIED]** [exodeui pricing](https://www.exodeui.com/alternatives/rive/pricing/)
- **Recommendation:** build and prototype on Free. Before shipping, buy **one Cadet seat ($108/yr)**. A premium app cannot show a Rive splash screen.

### 1b. Rive Editor MCP
- **Endpoint:** `http://127.0.0.1:9791/mcp`. It runs inside the desktop editor on **Windows and macOS** and only exists while the app is open. Start Claude Code after Rive. Setup: `claude mcp add --transport http rive http://127.0.0.1:9791/mcp`. [Rive docs: MCP](https://rive.app/docs/editor/ai/mcp)
- It started as Mac-only Early Access ([X, 2025](https://x.com/rive_app/status/1925573205215035398)). A June 2026 update added Claude Code, Codex and Cursor support plus scripting and GPU Canvas ([X, 2026](https://x.com/rive_app/status/2065197395496022108)). Access was pulled for a while; a [GitHub issue](https://github.com/rive-app/rive-runtime/issues/87) comment on 2026-06-12 says Early Access re-enabled it. Older mirrors still say the Early Access build is required. The current docs only say the desktop app must be open. If tools are missing, install the Early Access build from [rive.app/downloads](https://rive.app/downloads).
- **Capabilities** (official list; Rive says it will grow):
  - Artboards: add, rename, resize, arrange
  - Scene hierarchy: query, select, set properties, reparent, delete
  - Building: shapes, paths, layouts, component instances, component lists, asset-based elements
  - **Bones:** root bones and chains (by length and angle, or by head and tail points), plus **binding and weighting**
  - Linear animations, state machines, states, transitions, conditions, keyframes, interpolation
  - **View models:** create view models, properties, instances, bindings
  - Luau scripts and WGSL shaders
- A [dyad GitHub issue](https://github.com/dyad-sh/dyad/issues/4885) reports about 40 tools, streamable HTTP (protocol 2025-11-25), and a header requirement of `Accept: application/json, text/event-stream`.
- **Not confirmed:** a dedicated tool to import a raster PNG/WebP or to auto-generate a mesh. "Asset-based elements" may cover image placement. **[UNVERIFIED]** You may need to import images into the editor by hand, then let MCP do the bones, binding, view models and state machine.
- I found no source saying MCP needs a paid plan. Rive's built-in AI Agent uses Rive credits; an external MCP agent uses your own Claude subscription. **[UNVERIFIED for plan gating]** [rivemasterclass](https://www.rivemasterclass.com/updates/rive-mcp-connect-to-ai-tools)

### 1c. Data binding for Hollis (scutes, accessories, light)
- **Colour properties:** the Color type is RGBA. On React Native (`@rive-app/react-native`, built with Nitro, repo [rive-nitro-react-native](https://github.com/rive-app/rive-nitro-react-native)):
  ```ts
  const { instance } = useViewModelInstance(riveFile, { async: true }); // async from 0.4.18
  const { setValue } = useRiveColor('scute07', instance);
  setValue(new RiveColor(r, g, b, 255));
  <RiveView file={riveFile} dataBind={instance} />
  ```
  Use `onInit` to set values before the first frame. State-machine inputs and text runs are deprecated in favour of data binding. Sources: [RN data binding](https://rive.app/docs/runtimes/react-native/data-binding), [migration guide](https://rive.app/docs/runtimes/react-native/migration-guide)
  - **Thirteen scutes means 13 Color properties on a `Shell` view model,** nested inside a `Hollis` view model.
  - **Caveat:** a Color property tints a *vector fill*. With raster gouache scutes you cannot recolour the bitmap directly. Options:
    - **(a)** Paint each scute as a greyscale raster and lay a bound vector fill over it with a multiply or colour blend mode.
    - **(b)** Make the scutes vector, add a texture overlay image, and use vector feathering for soft edges.
    - Confirm blend-mode support on the Rive Renderer before committing. **[UNVERIFIED]**
- **About 30 accessories:** use **Artboard properties** or a **component instance Source bound to data**, so accessories swap at runtime. Rive's docs name "character creator… clothing, and accessories" as the use case. Use an **Enum** property for a simple slot. **Lists** suit variable stacks. The RN roadmap lists image, artboard and list binding as complete. Sources: [Android data binding](https://rive.app/docs/runtimes/android/data-binding), [property types](https://rive.app/docs/editor/data-binding/property-types), [Lists](https://rive.app/docs/editor/data-binding/lists), [blog: lists, images, artboards](https://rive.app/blog/data-binding-supercharged-lists-images-and-artboards)
- **Image properties** swap an image per instance. For global swaps, use asset loading instead.
- **Out-of-band images** on RN: `useRiveFile(require('x.riv'), { referencedAssets: { 'name-123': { source: require('./a.webp') } } })`.
  - On v0.5, these resolve only once. CDN assets are not auto-fetched. Set `type` on each asset. SVG cannot be a referenced asset.
  - Known iOS Simulator crash on remount in the legacy package. [RN loading assets](https://rive.app/docs/runtimes/react-native/loading-assets), [issue #449](https://github.com/rive-app/rive-react-native/issues/449)
- **Meshes and bones on raster:**
  - Add a mesh to an image, bind its vertices to bones, with 1 to 4 influences per vertex.
  - A mesh keeps working when the image is swapped, so one rig can carry several painted expression variants.
  - [Rive Bones](https://rive.app/docs/editor/manipulating-shapes/bones), [Meshes](https://rive.app/community/doc/meshes/docdJwZKih2V)
  - **This fits the gouache approach:** separate painted layers (shell, head, neck, eyelids, legs), each meshed and boned. Deadpan expressions come from eyelid and gaze bones, not frame swaps.

### 1d. Performance and file size
- Official guidance: images are the main source of file bloat. Export at display size, compress in the editor, prefer **WebP**, and use out-of-band assets to share images between files and choose per device. Unused assets are not exported. Test file size before you animate, and test on real mobile hardware. [Rive best practices](https://rive.app/docs/getting-started/best-practices), [designer's optimisation guide](https://rive.app/blog/a-designer-s-guide-to-optimizing-files-and-workflows)
- **Mesh vertices cost CPU every frame.** Keep meshes sparse and use transform-based motion where possible. This comes from community articles; there are no official vertex limits. **[UNVERIFIED numbers]** [DEV article](https://dev.to/uianimation/rive-character-animation-for-mobile-apps-a-production-ready-design-and-state-machine-breakdown-5e3m)
- Rive Renderer uses Metal on iOS and OpenGL/Vulkan on Android. Vector feathering needs it (iOS 6.6+, Android 10.0+). On recent Android, meshed components rasterize at 1x when Bitmap Cache is off, so they can look soft; enable the cache for hero art. [Choosing a renderer](https://rive.app/docs/runtimes/choose-a-renderer/overview), [rive-android releases](https://github.com/rive-app/rive-android/releases)
- The Nitro rewrite reports "up to 94x faster multi-view loads". [Margelo](https://margelo.com/blog/rewriting-rive-react-native-with-nitro-modules)
- Callstack benchmark: Rive about 60 fps vs Lottie 17 fps. Rive used more graphics memory (184 MB vs 123 MB). [Callstack](https://www.callstack.com/blog/lottie-vs-rive-optimizing-mobile-app-animation)
- **Suggested budget for Hollis (my estimate, not sourced):**
  - Painted layers at 2x display size in WebP, about 1–2 MB total, out-of-band.
  - Under ~150 mesh vertices total, and ≤2 influences where possible.
  - One `RiveView` for the glasshouse scene rather than many views.

### 1e. Alternatives if you avoid paying for Rive
- **dotLottie + slots:** `@lottiefiles/dotlottie-react-native` supports `setColorSlot(id, [r,g,b])` (0–1), `setImageSlot`, scalar and text slots, and themes inside the `.lottie` file. That covers the 13 scute colours. The weaknesses:
  - Authoring needs After Effects or an editor; there is no MCP.
  - Bone and mesh deformation of rasters is poor.
  - Interactivity is limited.
  - Sources: [npm](https://www.npmjs.com/package/@lottiefiles/dotlottie-react-native), [theming spec](https://docs.lottiefiles.com/en/format/dotlottie/interactivity/theming/specification)
- **React Native Skia + Reanimated sprite rig:**
  - Build a cut-out rig in code: painted layers as `Image`s with transforms driven by worklets, `Atlas` for particles (condensation drops, rain), and runtime shaders for the glass and light.
  - Colour each scute with a `ColorMatrix` or blend shader over greyscale scutes. This gives full control over raster tinting, which is easier than in Rive.
  - Atlas draws hundreds of sprites in one draw call at 60 fps. [Skia Atlas write-up](https://grzegorzotto.dev/blog/skia-atlas-2000-sprites-react-native)
  - Cost: no visual editor and no mesh deformation without custom vertices (`Vertices` API). Every animation is code.
  - **A workable hybrid:** Rive for Hollis (Cadet $108/yr) and Skia for the glasshouse environment (light, condensation, rain shaders).

---

## 2. Figma MCP: View seat on a Starter team

| Tool | Requirement | Cost | Works on your View seat + Starter? |
|---|---|---|---|
| `use_figma` (write to canvas) | Remote server; **Professional, Education, Organization or Enterprise plan**; edit access; **Full seat** outside drafts (Dev seat: drafts only) | Free during beta; "will eventually be usage-based paid" | **No.** Starter is not on the eligible-plan list |
| `generate_figma_design` | Writes to canvas, so presumably the same as above **[UNVERIFIED]** | Exempt from rate limits | **No** (inferred) |
| `generate_image` | Uses **Figma AI credits** per image; cost depends on the model | Credits | Credits exist on Starter (150/day, up to 500/month), but you cannot write the result into a file **[UNVERIFIED]** |
| `generate_vector_illustration` | Uses AI credits "from the destination file's plan" | Credits | Same as `generate_image`: effectively blocked **[UNVERIFIED]** |
| Read tools (`get_design_context`, `get_screenshot`, ...) | Any seat | **20 calls/month** on Starter or View/Collab (raised from 6 in Sept 2026) | Yes, but only 20 per month |

- Sources: [Figma Help: Guide to the MCP server](https://help.figma.com/hc/en-us/articles/32132100833559-Guide-to-the-Figma-MCP-server), [Figma dev docs: rate limits & access](https://developers.figma.com/docs/figma-mcp-server/rate-limits-access/), [MCP FAQ](https://help.figma.com/hc/en-us/articles/39252411778583-Figma-MCP-server-FAQs), [Figma generate-design skill](https://github.com/figma/mcp-server-guide/blob/main/skills/figma-generate-design/SKILL.md), [modeinspect](https://modeinspect.com/blog/figma-mcp)
- **Cheapest way to unlock writing:**
  - A Professional **Full seat at $16/mo annual ($20 monthly)** includes 3,000 AI credits per month.
  - A **Dev seat at $12/mo annual ($15 monthly)** can write in drafts only and includes 500 credits.
  - Prices come from third-party summaries of figma.com/pricing checked in late Nov and Dec 2026. **[UNVERIFIED against Figma's page]** [uichemy](https://uichemy.com/blog/figma-pricing/), [kite.new](https://kite.new/compare/figma-pricing)
- **Verdict:** Figma adds little to an asset pipeline at this seat level. Do not rely on it for generating art.

---

## 3. AI or code-generated SVG for the engraved 1.25px line-icon set

**Recommended: code-generated SVG as the source of truth, with AI only for drafts.**

1. **Recraft V4 / V4.1 vector (API)**
   - Gives real SVG output.
   - Upload 1–10 reference icons to create a `style_id` ($0.005 once). Then use `recraftv4_styles_vector` at **$0.05 per SVG**, or $0.12 for the Pro version. Plain V4 vector is $0.08 and Pro vector $0.30. A style only works with the model it was created for.
   - Sources: [Recraft V4 Styles API](https://www.recraft.ai/docs/api-reference/models/recraft-v4-styles), [V4.1](https://www.recraft.ai/docs/api-reference/models/recraft-v4-1)
   - **Risk:** output is often *filled outlines* or mixed stroke widths, not true 1.25px strokes. Treat it as a draft for silhouettes, then rebuild the strokes.
2. **Figma `generate_vector_illustration`:** blocked by the seat (section 2).
3. **Code-generated SVG (Claude writes the paths): best for stroke consistency.**
   - Use a 24×24 grid and `stroke-width="1.25"`.
   - Use one set of `stroke-linecap` and `stroke-linejoin` values across the whole set, with no fills.
   - Produce "engraving" hatching programmatically from parallel line sets clipped to each shape. Python options:
     - [`hatched` (vpype plugin)](https://github.com/mariana-s-fernandes/hatched)
     - [vpype](https://github.com/abey79/vpype), using `linemerge reorder` to clean up
     - PlotHatcher for shape hatch fills
   - Add a small jitter to angle and spacing so the lines feel hand-engraved. [penplotterkit](https://penplotterkit.com/blog/how-to-make-hatching-fills/)
4. **Blender route (fits "make it with MCP like Blender")**
   - Model or kitbash simple objects (pot, glass pane, pen, watering can) via `execute_blender_code`.
   - Add the Grease Pencil **Line Art modifier** with a fixed thickness.
   - Export with **File > Export > Grease Pencil as SVG** (built into Blender 5.x).
   - Every icon gets identical line weight and perspective from one camera rig. [Blender Artists thread](https://blenderartists.org/t/exporting-to-svg-in-blender-5-1/1637131)
   - Line Art export quality ("sort of works") needs cleanup in vpype or SVGO. **[UNVERIFIED quality]**
5. **Stroke consistency in React Native**
   - Scale the stroke as `strokeWidth = 1.25 * 24 / size`. This works in react-native-svg, unlike `vector-effect`, whose support there is unconfirmed ([issue #885](https://github.com/react-native-svg/react-native-svg/issues/885)). Alternatively, use Lucide's `nonScalingStroke` approach.
   - Below about 16px, convert strokes to outlines.
   - Keep `viewBox` in place; SVGO strips it by default. Run a CI lint that rejects any path whose stroke-width is not 1.25 and any fills.
   - Source: [svggenie](https://www.svggenie.com/blog/svg-stroke-width-scaling-fix)

---

## Not researched or unverified
- **GIMP MCP:** not searched. Its existence and quality are unknown.
- **Rive MCP:** whether it can import raster images and auto-generate meshes, and whether it is gated by plan.
- **Rive blend modes over raster** for scute tinting.
- **Figma pricing and credit numbers:** taken from third-party summaries of Figma's pricing page.
- **`generate_figma_design` seat rules:** inferred from the write-to-canvas rules.
