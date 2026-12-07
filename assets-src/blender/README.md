# Blender sources

`sg_gouache.py` builds the shared Slowglass look and the render setup. Every `.blend` in this folder uses it; nothing
copies the node group by hand. Art direction: `docs/design/art-bible.md` §6. Rig contract: `docs/design/SPEC-021-hollis-rig/`.

## What it builds

| Item | What it is |
|---|---|
| `SG_Gouache` (node group) | Diffuse → Shader to RGB → value, plus screen-space noise on the band edges → two smoothstep bands → three flat pigments (shadow, base, light) → low-frequency albedo unevenness → darker dry edge at the silhouette → Emission. No specular, no outlines, no baked grain. Outputs `Shader`, `Color`, `Band`. |
| `PAL_Slowglass` (node group) | One colour output per art pigment (24 scute swatches + world pigments), read from `design/palette.json`. |
| `SG_<pigment>` materials | `SG_Gouache` with the pigment's base, light and shadow. Light and shadow come from the same OKLab rule as `design/scripts/palette.mjs` (constants in `palette.json` → `art`), so Blender and the app never disagree. Each material also writes AOVs `sg_flat` (flat pigment, for `palette_check`) and `sg_band`. |
| Scene | EEVEE, Standard view transform, Look None, exposure 0, transparent film, 2048² 16-bit RGBA PNG. Orthographic `CAM_34` (3/4, az 35°, el 18°) and `CAM_profile`. `SG_KeyLight` sun parented to `CAM_34`, top left; time of day never relights Hollis. Part collections `SG_Parts/part.<id>` in rig layer order. |
| Renders | `--render-parts DIR` renders each part collection alone (every other geometry object hidden, not held out; parts in rig layer order) and writes `parts.json` with bone pivots projected to pixels. `--render-idmap DIR` renders the 13-scute ID map as an 8-bit PNG (red = index × 16, flat emission, AA filter and dither off; `sg_scute` must be 1–13). |

## Run it

Headless (no Blender UI needed):

```sh
blender -b hollis.blend -P assets-src/blender/sg_gouache.py -- --library --scene
blender -b hollis.blend -P assets-src/blender/sg_gouache.py -- --render-parts build/hollis --render-idmap build/hollis
blender -b --factory-startup -P assets-src/blender/sg_gouache.py -- --test-props --scene --render-test build/g1a.png
```

Through the Blender MCP (`execute_blender_code` only; never `generate_image` or `generate_3d`):

```python
p = r"C:\Users\jchri\Documents\slowglass\assets-src\blender\sg_gouache.py"
exec(compile(open(p).read(), p, "exec"), {"__file__": p, "__name__": "__main__"})
```

Then use `look` to check. Re-running is safe: groups and materials are rebuilt in place, cameras and AOVs reused.

## Test status

- **Tested headless on Blender 5.3.0** (scoop `extras/blender`, Windows 11, 2026-12-06): library build, scene setup,
  test props render, part renders with `parts.json` pivots, ID map (exact values 16/32/48, no blended edge pixels,
  materials restored afterwards), MCP-style `exec`, and an idempotent second run.
- **Not tested through the Blender MCP**: the add-on was not running (`localhost:9876` refused) and is outdated
  (protocol 18 expected). Founder: `uvx mcp-for-blender install-addon`, re-enable the add-on, Start MCP Server.
- **Not built yet**: the compositor finish from 05 §2.3 (small Anisotropic Kuwahara, alpha displace-and-erode). The
  compositor API moved in 5.x (`scene.compositing_node_group`), so it gets its own tested step in W1-S1. The G1a kill
  criterion (ImageMagick paint-over) remains the fallback.

`review/g1a-test-props.webp` is the first shader render on test props, for gate G1a. It is a review image, not a
shipped asset.
