# Blender MCP recipe (snippets)

All snippets run through `execute_blender_code`. Check with `look(max_size=768)` after each step. Once a step works, move it into a committed script and re-run it headless.

## 0. Session start

```python
# get_addon_status and get_scene_info first (MCP tools), then:
import bpy
print(bpy.app.version_string, bpy.context.scene.render.engine)
```

## 1. Nodes by type, never by name

```python
def node_of_type(tree, type_id):
    return next((n for n in tree.nodes if n.type == type_id), None)

mat = bpy.data.materials["M_Shell"]            # data-block names are ours, so they are safe
bsdf = node_of_type(mat.node_tree, "BSDF_PRINCIPLED")
group = next(n for n in mat.node_tree.nodes
             if n.type == "GROUP" and n.node_tree and n.node_tree.name == "SG_Gouache")
# Inputs: prefer identifiers over display names when both exist
base = next(s for s in group.inputs if s.identifier.startswith("Base") or s.name == "Base Color")
```

## 2. Enums: read, don't hardcode

```python
fmt_prop = bpy.types.ImageFormatSettings.bl_rna.properties["file_format"]
formats = [i.identifier for i in fmt_prop.enum_items]
bpy.context.scene.render.image_settings.file_format = "PNG" if "PNG" in formats else formats[0]
```

## 3. Render engine (the identifier varies by version)

```python
import re
scene = bpy.context.scene
current = scene.render.engine                   # may under-report; don't trust it for the list
try:
    scene.render.engine = "__probe__"           # deliberately invalid
except TypeError as e:
    valid = re.findall(r"'([A-Z0-9_]+)'", str(e))   # the message lists the valid engines
eevee = next(v for v in valid if "EEVEE" in v)
scene.render.engine = eevee
```

## 4. Colour on node inputs, not `diffuse_color`

```python
pal = bpy.data.node_groups["PAL_Slowglass"]   # generated from the palette JSON
moss = next(n for n in pal.nodes if n.type == "RGB" and n.label == "moss")
# Link moss.outputs[0] into the SG_Gouache base input; never set mat.diffuse_color for renders
```

## 5. Link the shared library (never copy)

```python
lib = "//../lib.blend"                         # relative to the current .blend
with bpy.data.libraries.load(bpy.path.abspath(lib), link=True) as (src, dst):
    dst.node_groups = [n for n in src.node_groups if n in ("SG_Gouache", "PAL_Slowglass")]
```

## 6. Part renders for the cutout rig

```python
scene.render.film_transparent = True
depths = [i.identifier for i in
          bpy.types.ImageFormatSettings.bl_rna.properties["color_depth"].enum_items]
scene.render.image_settings.color_depth = "16" if "16" in depths else depths[-1]
for coll in parts_collection.children:          # one collection per part
    for other in parts_collection.children:
        other.hide_render = other is not coll   # hidden, not held out
    scene.render.filepath = f"//build/parts/{coll.name}.png"
    bpy.ops.render.render(write_still=True)
```

Pivots: project each bone head with `bpy_extras.object_utils.world_to_camera_view(scene, cam, world_pos)` and convert to pixel coordinates for the exporter.

## 7. Headless re-run (what counts as production)

```
blender -b assets-src/hollis/hollis.blend -P tools/rig-export/render_parts.py -- --out build/hollis
blender -b assets-src/hollis/hollis.blend -P tools/rig-export/export_rig.py -- --out apps/mobile/assets/rig
```

Script names and `.blend` locations above are examples. Follow what W1's spec (SPEC-021) and the repo actually contain.

## 8. Post-process (deterministic)

- Inpaint bleed of 6 px with alpha untouched, ImageMagick `-trim`, WebP at quality 85 (plates q80).
- Plants: 360 px WebP of about 25 KB each. Icons: SVG under 2 KB each. SFX: WAV mono 16-bit 48 kHz, 80-300 ms, 40 KB or less.
- Review montage: ImageMagick `montage` of the candidate, the 3 nearest bible frames, the model sheet and the greyscale squint.

## Kill criterion

If SG_Gouache still reads as "3D toon" after 3 iterations at gate G1a, keep the Blender geometry and switch to an ImageMagick paint-over finish (`-kuwahara 3`, displace wobble, `-remap palette.png`). Ask the founder before switching.
