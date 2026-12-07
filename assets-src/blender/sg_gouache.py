"""SG_Gouache: the shared Slowglass NPR material, plus the scene and render setup for layered part renders.

Blender 5.x (tested headless on 5.3.0). Runs three ways:

  * Blender MCP:   p = r"<repo>/assets-src/blender/sg_gouache.py"
                   exec(compile(open(p).read(), p, "exec"), {"__file__": p, "__name__": "__main__"})
                   -> builds library + scene (pass __file__ so design/palette.json is found)
  * Headless:      blender -b [file.blend] -P assets-src/blender/sg_gouache.py -- [flags]
  * Imported:      import sg_gouache; sg_gouache.main(["--library", "--scene"])

Flags (after `--`):
  --library              build/refresh node groups PAL_Slowglass and SG_Gouache, and one SG_<pigment> material per pigment
  --scene                render settings, CAM_34 / CAM_profile, camera-parented key light, AOVs, part collections
  --test-props           sphere, pot and leaf proxies for gate G1a
  --render-test PATH     render the active camera to PATH (PNG)
  --render-parts DIR     render every part collection alone to DIR/<part>.png and write DIR/parts.json
  --render-idmap DIR     render the 13-scute ID map to DIR/shell_idmap.png
  --palette PATH         palette.json (default: <repo>/design/palette.json)
  --save PATH            save the .blend afterwards
With no flags: --library --scene.

Rules this script keeps (MCP for Blender guidance + art bible §6):
  * Nodes are found by `type` / created by `bl_idname`; sockets by `identifier` with a type fallback. Never by name.
  * No enum identifier is assigned blind: `pick_enum` reads the RNA enum items (or probes with try/except TypeError
    for dynamic enums such as the render engine and view transform) and reports what it chose.
  * Colours are written to shader sockets, converted from sRGB hex to scene-linear.
  * No paper grain in the asset (grain lives in Skia), no specular, no outlines.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Vector

GROUP = "SG_Gouache"
PALETTE_GROUP = "PAL_Slowglass"
PARTS_ROOT = "SG_Parts"
RIG_NAME = "SG_Rig"
SCUTE_PROP = "sg_scute"  # custom property on each scute object: 1..13
ID_STEP = 16  # ID map: red = scute index * 16 / 255; 0 = not a scute (rim, seams)
SCUTE_COUNT = 13
# Object types that draw pixels. Lights and cameras stay on while a part renders alone.
GEOMETRY_TYPES = {"MESH", "CURVE", "CURVES", "SURFACE", "META", "FONT", "GPENCIL", "GREASEPENCIL", "POINTCLOUD", "VOLUME"}

# Part ids in back-to-front order. Must match docs/design/SPEC-021-hollis-rig/design.md §2. The shell is one part:
# its colour comes from the tone map + ID map at runtime (rim and seams are ID 0). Accessories render from their own
# collections (accessories.blend), not from this list.
PARTS = [
    "contact_shadow", "leg_back_far", "leg_front_far", "tail", "neck",
    "leg_back_near", "leg_front_near", "shell",
    "head", "jaw", "eye_white", "pupil", "lid_lower", "lid_upper",
]

LOG = []


def log(msg):
    LOG.append(msg)
    print(f"[sg_gouache] {msg}")


# ---------------------------------------------------------------- enum and socket helpers

def enum_ids(owner, prop):
    """Identifiers of an RNA enum property, or [] for dynamic enums that do not list items."""
    try:
        return [i.identifier for i in owner.bl_rna.properties[prop].enum_items]
    except (KeyError, AttributeError):
        return []


def pick_enum(owner, prop, wanted, contains=None):
    """Set owner.prop to the first of `wanted` that this Blender offers. Returns the value set, or None.

    Static enums are read from RNA. Dynamic enums are probed with assignment inside try/except TypeError,
    whose message lists the valid values; `contains` matches a substring against that list as a last resort.
    """
    ids = enum_ids(owner, prop)
    if ids and getattr(owner, prop) not in ids:
        ids = []  # dynamic enum: RNA lists a placeholder (e.g. ['NONE']), so probe instead
    if ids:
        for w in wanted:
            if w in ids:
                setattr(owner, prop, w)
                return w
        if contains:
            for i in ids:
                if contains.upper() in i.upper():
                    setattr(owner, prop, i)
                    return i
        log(f"enum {prop}: none of {wanted} in {ids}; left as {getattr(owner, prop)!r}")
        return None
    for w in wanted:
        try:
            setattr(owner, prop, w)
            return w
        except TypeError as err:
            if contains:
                import re
                for cand in re.findall(r"'([^']+)'", str(err)):
                    if contains.upper() in cand.upper():
                        setattr(owner, prop, cand)
                        return cand
    log(f"enum {prop}: could not set any of {wanted}; left as {getattr(owner, prop)!r}")
    return None


def _available(sock):
    return getattr(sock, "enabled", True) and not getattr(sock, "is_unavailable", False)


def sock(sockets, identifier, kind=None, nth=0):
    """Socket by stable identifier; else the nth available socket of RNA type `kind` (e.g. 'RGBA', 'VALUE')."""
    for s in sockets:
        if s.identifier == identifier and _available(s):
            return s
    if kind:
        hits = [s for s in sockets if s.type == kind and _available(s)]
        if len(hits) > nth:
            return hits[nth]
    raise LookupError(f"socket {identifier!r} ({kind}) not found among {[s.identifier for s in sockets]}")


def enable_nodes(idblock):
    """use_nodes is always on (and deprecated) from Blender 5.0; only older versions need it set."""
    if bpy.app.version < (5, 0, 0) and not idblock.use_nodes:
        idblock.use_nodes = True


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h, alpha=1.0):
    h = h.lstrip("#")
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (alpha,)


# ---------------------------------------------------------------- palette

def default_palette_path():
    here = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd()
    return os.path.normpath(os.path.join(here, "..", "..", "design", "palette.json"))


def load_palette(path=None):
    path = path or default_palette_path()
    with open(path, encoding="utf-8") as f:
        pal = json.load(f)
    log(f"palette {pal.get('version')} from {path}")
    return pal


def _oklab(hex_):
    r, g, b = (srgb_to_linear(int(hex_.lstrip("#")[i:i + 2], 16) / 255) for i in (0, 2, 4))
    l_ = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m_ = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s_ = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
            1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
            0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_)


def _oklab_to_linear(L, a, b):
    l_, m_, s_ = ((L + 0.3963377774 * a + 0.2158037573 * b) ** 3, (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
                  (L - 0.0894841775 * a - 1.291485548 * b) ** 3)
    return (4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
            -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
            -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_)


def _to_hex(rgb):
    def g(c):
        c = min(1.0, max(0.0, c))
        return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    return "#" + "".join(f"{round(g(c) * 255):02X}" for c in rgb)


def shift(hex_, rule):
    """Same OKLab rule as design/scripts/palette.mjs `shift` (constants come from palette.json art.*Shift)."""
    L, a, b = _oklab(hex_)
    C = math.hypot(a, b) * rule["chroma"]
    h = math.atan2(b, a)
    d = math.radians(rule["hueTarget"]) - h
    h += math.atan2(math.sin(d), math.cos(d)) * rule["huePull"]
    L2 = min(0.97, max(0.12, L + rule["dL"]))
    for _ in range(50):
        rgb = _oklab_to_linear(L2, C * math.cos(h), C * math.sin(h))
        if all(-1e-4 <= c <= 1 + 1e-4 for c in rgb):
            return _to_hex(rgb)
        C *= 0.95
    return _to_hex(_oklab_to_linear(L2, 0, 0))


def art_pigments(pal):
    """Pigments that may appear in rendered art: the 24 scute swatches plus art.artPigments, each with light/shadow."""
    art = pal["art"]
    out = {s["id"]: dict(s) for s in pal["scuteSwatches"]}
    for name in art["artPigments"]:
        base = pal["pigments"][name]["hex"]
        out.setdefault(name, {"id": name, "base": base})
    for p in out.values():
        p["light"] = shift(p["base"], art["lightShift"])
        p["shadow"] = shift(p["base"], art["shadowShift"])
        if p.get("id") in {s["id"] for s in pal["scuteSwatches"]}:
            src = next(s for s in pal["scuteSwatches"] if s["id"] == p["id"])
            if (src["light"], src["shadow"]) != (p["light"], p["shadow"]):
                log(f"warning: {p['id']} tints differ from palette.json (run palette.mjs derive --write)")
    return out


# ---------------------------------------------------------------- node building

class Builder:
    """Small helper: create nodes by bl_idname, place them on a grid, link by socket identifier."""

    def __init__(self, tree):
        self.tree = tree
        self.nodes = tree.nodes
        self.links = tree.links

    def add(self, idname, x, y, **props):
        n = self.nodes.new(idname)
        n.location = (x * 220, -y * 160)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def link(self, out_sock, in_sock):
        self.links.new(out_sock, in_sock)

    def mix(self, x, y, blend, a, b, fac):
        n = self.add("ShaderNodeMix", x, y)
        pick_enum(n, "data_type", ["RGBA"])
        pick_enum(n, "blend_type", [blend])
        n.clamp_result = True
        self._feed(sock(n.inputs, "Factor_Float", "VALUE"), fac)
        self._feed(sock(n.inputs, "A_Color", "RGBA", 0), a)
        self._feed(sock(n.inputs, "B_Color", "RGBA", 1), b)
        return sock(n.outputs, "Result_Color", "RGBA")

    def math(self, x, y, op, a, b=None, clamp=False):
        n = self.add("ShaderNodeMath", x, y)
        pick_enum(n, "operation", [op])
        n.use_clamp = clamp
        self._feed(n.inputs[0], a)
        if b is not None:
            self._feed(n.inputs[1], b)
        return n.outputs[0]

    def map_range(self, x, y, value, lo, hi, to_lo=0.0, to_hi=1.0, smooth=True):
        n = self.add("ShaderNodeMapRange", x, y)
        pick_enum(n, "data_type", ["FLOAT"])
        pick_enum(n, "interpolation_type", ["SMOOTHERSTEP", "SMOOTHSTEP", "LINEAR"] if smooth else ["LINEAR"])
        n.clamp = True
        for ident, v in (("Value", value), ("From Min", lo), ("From Max", hi), ("To Min", to_lo), ("To Max", to_hi)):
            self._feed(sock(n.inputs, ident), v)
        return sock(n.outputs, "Result", "VALUE")

    def _feed(self, socket, value):
        if hasattr(value, "is_output"):
            self.link(value, socket)
        else:
            socket.default_value = value


def new_group(name):
    ng = bpy.data.node_groups.get(name)
    if ng is None:
        ng = bpy.data.node_groups.new(name, "ShaderNodeTree")
    ng.nodes.clear()
    ng.interface.clear()
    return ng


def iface(ng, name, in_out, socket_type, default=None, lo=None, hi=None, desc=""):
    s = ng.interface.new_socket(name=name, in_out=in_out, socket_type=socket_type, description=desc)
    if default is not None and hasattr(s, "default_value"):
        s.default_value = default
    if lo is not None and hasattr(s, "min_value"):
        s.min_value, s.max_value = lo, hi
    return s


def build_gouache_group(pal):
    """SG_Gouache: lit value -> two smooth bands -> shadow / base / light pigments -> albedo noise -> dry edge -> emission.

    Emission output means the final colour is exactly what the bands say: no specular, no extra relighting.
    The shading value comes from Diffuse -> Shader to RGB, so the scene's key light still shapes the bands.
    """
    art = pal["art"]
    ng = new_group(GROUP)
    amber = pal["pigments"]["amber"]["hex"]
    iface(ng, "Base", "INPUT", "NodeSocketColor", hex_rgba(amber), desc="Pigment base colour")
    iface(ng, "Light", "INPUT", "NodeSocketColor", hex_rgba(shift(amber, art["lightShift"])), desc="Warm lit colour")
    iface(ng, "Shadow", "INPUT", "NodeSocketColor", hex_rgba(shift(amber, art["shadowShift"])), desc="Cool shadow colour")
    iface(ng, "Shadow Threshold", "INPUT", "NodeSocketFloat", 0.32, 0.0, 1.0)
    iface(ng, "Light Threshold", "INPUT", "NodeSocketFloat", 0.72, 0.0, 1.0)
    iface(ng, "Band Softness", "INPUT", "NodeSocketFloat", 0.05, 0.0, 0.3)
    iface(ng, "Edge Breakup", "INPUT", "NodeSocketFloat", 0.06, 0.0, 0.3, desc="Screen-space noise on band edges")
    iface(ng, "Breakup Scale", "INPUT", "NodeSocketFloat", 24.0, 1.0, 200.0)
    iface(ng, "Albedo Noise", "INPUT", "NodeSocketFloat", 0.06, 0.0, 0.3, desc="Low-frequency pigment unevenness")
    iface(ng, "Dry Edge", "INPUT", "NodeSocketFloat", 0.35, 0.0, 1.0, desc="Darker rim where gouache dries")
    iface(ng, "Shader", "OUTPUT", "NodeSocketShader")
    iface(ng, "Color", "OUTPUT", "NodeSocketColor")
    iface(ng, "Band", "OUTPUT", "NodeSocketFloat")

    b = Builder(ng)
    gi = b.add("NodeGroupInput", -6, 2)
    go = b.add("NodeGroupOutput", 9, 2)
    g = {s.identifier: s for s in gi.outputs if s.identifier}
    names = {item.name: item.identifier for item in ng.interface.items_tree if getattr(item, "item_type", "") == "SOCKET"}
    gin = lambda name: g[names[name]]  # noqa: E731  (interface names are ours, not localized UI names)

    # 1. Lit value.
    diffuse = b.add("ShaderNodeBsdfDiffuse", -5, 0)
    sock(diffuse.inputs, "Color", "RGBA").default_value = (1, 1, 1, 1)
    s2rgb = b.add("ShaderNodeShaderToRGB", -4, 0)
    b.link(sock(diffuse.outputs, "BSDF", "SHADER"), sock(s2rgb.inputs, "Shader", "SHADER"))
    bw = b.add("ShaderNodeRGBToBW", -3, 0)
    b.link(sock(s2rgb.outputs, "Color", "RGBA"), sock(bw.inputs, "Color", "RGBA"))
    lum = sock(bw.outputs, "Val", "VALUE")

    # 2. Screen-space breakup of the band edges (Window coordinates so it does not swim on the surface).
    tex = b.add("ShaderNodeTexCoord", -5, 3)
    noise = b.add("ShaderNodeTexNoise", -4, 3)
    pick_enum(noise, "noise_dimensions", ["3D"])
    b.link(sock(tex.outputs, "Window", "VECTOR"), sock(noise.inputs, "Vector", "VECTOR"))
    b.link(gin("Breakup Scale"), sock(noise.inputs, "Scale", "VALUE"))
    sock(noise.inputs, "Detail", "VALUE").default_value = 3.0
    centred = b.math(-3, 3, "SUBTRACT", sock(noise.outputs, "Fac", "VALUE"), 0.5)
    jitter = b.math(-2, 3, "MULTIPLY", centred, gin("Edge Breakup"))
    value = b.math(-2, 0, "ADD", lum, jitter)

    # 3. Two smooth bands (thresholds and softness are sockets, so each material can tune them).
    lo_a = b.math(-1, 1, "SUBTRACT", gin("Shadow Threshold"), gin("Band Softness"))
    lo_b = b.math(-1, 2, "ADD", gin("Shadow Threshold"), gin("Band Softness"))
    hi_a = b.math(-1, 4, "SUBTRACT", gin("Light Threshold"), gin("Band Softness"))
    hi_b = b.math(-1, 5, "ADD", gin("Light Threshold"), gin("Band Softness"))
    band_shadow = b.map_range(0, 1, value, lo_a, lo_b)
    band_light = b.map_range(0, 4, value, hi_a, hi_b)

    # 4. Colour: three flat pigments (shadow, base, light) laid in bands, never a gradient wider than one band.
    c1 = b.mix(2, 1, "MIX", gin("Shadow"), gin("Base"), band_shadow)
    c2 = b.mix(3, 2, "MIX", c1, gin("Light"), band_light)

    # 5. Low-frequency albedo noise in object space (pigment unevenness, not grain).
    tex_obj = b.add("ShaderNodeTexCoord", 1, 6)
    noise2 = b.add("ShaderNodeTexNoise", 2, 6)
    pick_enum(noise2, "noise_dimensions", ["3D"])
    b.link(sock(tex_obj.outputs, "Object", "VECTOR"), sock(noise2.inputs, "Vector", "VECTOR"))
    sock(noise2.inputs, "Scale", "VALUE").default_value = 2.5
    one_minus = b.math(2, 7, "SUBTRACT", 1.0, gin("Albedo Noise"))
    one_plus = b.math(2, 8, "ADD", 1.0, gin("Albedo Noise"))
    gain = b.map_range(3, 6, sock(noise2.outputs, "Fac", "VALUE"), 0.3, 0.7, one_minus, one_plus, smooth=False)
    c3 = b.mix(4, 3, "MULTIPLY", c2, gain, 1.0)

    # 6. Dry edge: gouache pools and dries darker at the silhouette.
    lw = b.add("ShaderNodeLayerWeight", 3, 9)
    sock(lw.inputs, "Blend", "VALUE").default_value = 0.35
    rim = b.map_range(4, 9, sock(lw.outputs, "Facing", "VALUE"), 0.55, 0.95, 0.0, 1.0)
    rim_amt = b.math(5, 9, "MULTIPLY", rim, gin("Dry Edge"))
    dry = b.mix(5, 5, "MULTIPLY", c3, hex_rgba(art["dryEdge"]), 0.6)
    c4 = b.mix(6, 3, "MIX", c3, dry, rim_amt)

    # 7. Emission out (exact colour, no specular).
    emit = b.add("ShaderNodeEmission", 7, 3)
    b.link(c4, sock(emit.inputs, "Color", "RGBA"))
    sock(emit.inputs, "Strength", "VALUE").default_value = 1.0
    b.link(sock(emit.outputs, "Emission", "SHADER"), sock(go.inputs, names["Shader"], "SHADER"))
    b.link(c4, sock(go.inputs, names["Color"], "RGBA"))
    b.link(band_shadow, sock(go.inputs, names["Band"], "VALUE"))
    log(f"built node group {GROUP} ({len(ng.nodes)} nodes)")
    return ng


def build_palette_group(pal):
    """PAL_Slowglass: one colour output per art pigment, so .blend files can link pigments instead of typing hex."""
    ng = new_group(PALETTE_GROUP)
    pigs = art_pigments(pal)
    b = Builder(ng)
    go = b.add("NodeGroupOutput", 3, 0)
    for i, (pid, p) in enumerate(pigs.items()):
        iface(ng, pid, "OUTPUT", "NodeSocketColor")
        rgb = b.add("ShaderNodeRGB", 0, i)
        rgb.outputs[0].default_value = hex_rgba(p["base"])
        b.link(rgb.outputs[0], go.inputs[i])
    log(f"built node group {PALETTE_GROUP} ({len(pigs)} pigments)")
    return ng


def group_socket(node, name, in_out):
    """Socket of a group node by the interface name we declared (our own name, not a localized UI label)."""
    item = next(i for i in node.node_tree.interface.items_tree
                if getattr(i, "item_type", "") == "SOCKET" and i.in_out == in_out and i.name == name)
    sockets = node.inputs if in_out == "INPUT" else node.outputs
    return next(s for s in sockets if s.identifier == item.identifier)


def gouache_material(name, base_hex, light_hex=None, shadow_hex=None):
    """A material that is just SG_Gouache -> Material Output, plus AOV outputs for the QA passes."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    enable_nodes(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    b = Builder(nt)
    grp = b.add("ShaderNodeGroup", 0, 0)
    grp.node_tree = bpy.data.node_groups[GROUP]
    group_socket(grp, "Base", "INPUT").default_value = hex_rgba(base_hex)
    if light_hex:
        group_socket(grp, "Light", "INPUT").default_value = hex_rgba(light_hex)
    if shadow_hex:
        group_socket(grp, "Shadow", "INPUT").default_value = hex_rgba(shadow_hex)
    out = b.add("ShaderNodeOutputMaterial", 2, 0)
    b.link(group_socket(grp, "Shader", "OUTPUT"), sock(out.inputs, "Surface", "SHADER"))
    for i, (aov, kind) in enumerate((("sg_flat", "RGBA"), ("sg_band", "VALUE"))):
        n = b.add("ShaderNodeOutputAOV", 2, 1 + i)
        n.aov_name = aov
        target = sock(n.inputs, "Color" if kind == "RGBA" else "Value", kind)
        if kind == "RGBA":
            target.default_value = hex_rgba(base_hex)  # flat pigment pass for palette_check
        else:
            b.link(group_socket(grp, "Band", "OUTPUT"), target)
    mat.diffuse_color = hex_rgba(base_hex)  # viewport only
    return mat


def build_library(pal):
    build_palette_group(pal)
    build_gouache_group(pal)
    pigs = art_pigments(pal)
    for pid, p in pigs.items():
        gouache_material(f"SG_{pid}", p["base"], p.get("light"), p.get("shadow"))
    log(f"built {len(pigs)} SG_<pigment> materials")


# ---------------------------------------------------------------- scene

def look_at(obj, target=(0, 0, 0)):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def ensure_camera(name, azimuth_deg, elevation_deg, distance, ortho_scale):
    cam = bpy.data.objects.get(name)
    if cam is None:
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        bpy.context.scene.collection.objects.link(cam)
    az, el = math.radians(azimuth_deg), math.radians(elevation_deg)
    cam.location = (distance * math.cos(el) * math.sin(az), -distance * math.cos(el) * math.cos(az), distance * math.sin(el))
    look_at(cam, (0, 0, 0.25))
    pick_enum(cam.data, "type", ["ORTHO"])
    cam.data.ortho_scale = ortho_scale
    return cam


def ensure_key_light(camera):
    light = bpy.data.objects.get("SG_KeyLight")
    if light is None:
        kinds = [i.identifier for i in bpy.types.BlendDataLights.bl_rna.functions["new"].parameters["type"].enum_items]
        data = bpy.data.lights.new("SG_KeyLight", "SUN" if "SUN" in kinds else kinds[0])
        light = bpy.data.objects.new("SG_KeyLight", data)
        bpy.context.scene.collection.objects.link(light)
    pick_enum(light.data, "type", ["SUN"])
    light.data.energy = 3.0
    if hasattr(light.data, "angle"):
        light.data.angle = math.radians(8)
    light.parent = camera
    # Camera-local: from the upper left of frame, slightly behind the camera plane.
    light.location = (-2.0, 2.0, 1.0)
    light.rotation_euler = (math.radians(-35), math.radians(-35), 0)
    return light


def setup_scene(scene=None):
    scene = scene or bpy.context.scene
    r = scene.render
    pick_enum(r, "engine", ["BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"], contains="EEVEE")
    r.film_transparent = True
    r.resolution_x = r.resolution_y = 2048
    r.resolution_percentage = 100
    pick_enum(r.image_settings, "file_format", ["PNG"])
    pick_enum(r.image_settings, "color_mode", ["RGBA"])
    pick_enum(r.image_settings, "color_depth", ["16"])
    vs = scene.view_settings
    pick_enum(vs, "view_transform", ["Standard"])
    pick_enum(vs, "look", ["None"])
    vs.exposure, vs.gamma = 0.0, 1.0

    world = scene.world or bpy.data.worlds.new("SG_World")
    scene.world = world
    enable_nodes(world)
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg is None:
        bg = world.node_tree.nodes.new("ShaderNodeBackground")
        out = next((n for n in world.node_tree.nodes if n.type == "OUTPUT_WORLD"), None) or world.node_tree.nodes.new("ShaderNodeOutputWorld")
        world.node_tree.links.new(bg.outputs[0], out.inputs[0])
    sock(bg.inputs, "Color", "RGBA").default_value = hex_rgba("#8E9690")
    sock(bg.inputs, "Strength", "VALUE").default_value = 0.25

    cam34 = ensure_camera("CAM_34", 35, 18, 12, 3.2)
    ensure_camera("CAM_profile", 90, 4, 12, 3.2)
    scene.camera = cam34
    ensure_key_light(cam34)

    vl = scene.view_layers[0]
    for name, kind in (("sg_flat", "COLOR"), ("sg_band", "VALUE")):
        aov = next((a for a in vl.aovs if a.name == name), None) or vl.aovs.add()
        aov.name = name
        pick_enum(aov, "type", [kind])
    ensure_part_collections(scene)
    log(f"scene ready: engine={r.engine} view={vs.view_transform} camera={scene.camera.name}")


def ensure_part_collections(scene):
    root = bpy.data.collections.get(PARTS_ROOT)
    if root is None:
        root = bpy.data.collections.new(PARTS_ROOT)
        scene.collection.children.link(root)
    for pid in PARTS:
        name = f"part.{pid}"
        col = bpy.data.collections.get(name) or bpy.data.collections.new(name)
        if col.name not in root.children:
            root.children.link(col)
    return root


# ---------------------------------------------------------------- test props (gate G1a)

def add_test_props():
    def put(obj, mat_name, loc):
        obj.location = loc
        obj.data.materials.clear()
        obj.data.materials.append(bpy.data.materials[mat_name])
        bpy.context.scene.collection.objects.link(obj)

    import bmesh

    def mesh_from(bm, name):
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        for poly in me.polygons:
            poly.use_smooth = True
        return bpy.data.objects.new(name, me)

    for name in ("SG_test_sphere", "SG_test_pot", "SG_test_leaf"):
        old = bpy.data.objects.get(name)
        if old:
            bpy.data.objects.remove(old, do_unlink=True)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=0.55)
    put(mesh_from(bm, "SG_test_sphere"), "SG_tortoiseshell", (-1.0, 0, 0.55))

    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=0.34, radius2=0.48, depth=0.8)
    put(mesh_from(bm, "SG_test_pot"), "SG_terracotta", (0.2, 0, 0.4))

    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=16, y_segments=6, size=0.5)
    for v in bm.verts:
        v.co.x *= 1.0
        v.co.y *= 0.35 * (1 - (v.co.x / 0.5) ** 2) ** 0.5 if abs(v.co.x) < 0.5 else 0.0
        v.co.z = 0.25 * (v.co.x + 0.5) ** 2 - 0.15 * abs(v.co.y)
    leaf = mesh_from(bm, "SG_test_leaf")
    put(leaf, "SG_moss", (1.25, 0, 0.5))
    leaf.rotation_euler = (math.radians(70), 0, math.radians(-30))
    log("added test props: sphere (tortoiseshell), pot (terracotta), leaf (moss)")


# ---------------------------------------------------------------- renders

def render_to(path):
    scene = bpy.context.scene
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    log(f"rendered {path}")


def project(scene, cam, co):
    from bpy_extras.object_utils import world_to_camera_view
    v = world_to_camera_view(scene, cam, co)
    r = scene.render
    w, h = r.resolution_x * r.resolution_percentage / 100, r.resolution_y * r.resolution_percentage / 100
    return [round(v.x * w, 2), round((1 - v.y) * h, 2)]


def render_parts(out_dir, camera_name="CAM_34"):
    """Render each part collection alone and write parts.json with bone pivots.

    Every other geometry object in the scene (other parts, props, anything outside SG_Parts) is hidden from render,
    not held out, so a part PNG holds only that part. Parts go in PARTS order, so `z` is the rig layer order.
    """
    scene = bpy.context.scene
    cam = bpy.data.objects[camera_name]
    scene.camera = cam
    os.makedirs(out_dir, exist_ok=True)
    geometry = [o for o in scene.objects if o.type in GEOMETRY_TYPES]
    saved = {o.name: o.hide_render for o in geometry}
    written = []
    try:
        for z, pid in enumerate(PARTS):
            col = bpy.data.collections.get(f"part.{pid}")
            if col is None or not col.all_objects:
                continue
            members = set(col.all_objects)
            for o in geometry:
                o.hide_render = saved[o.name] or o not in members
            render_to(os.path.join(out_dir, f"{pid}.png"))
            written.append({"id": pid, "file": f"{pid}.png", "z": z})
    finally:
        for o in geometry:
            o.hide_render = saved[o.name]
    pivots = {}
    rig = bpy.data.objects.get(RIG_NAME)
    if rig and rig.type == "ARMATURE":
        for bone in rig.data.bones:
            pivots[bone.name] = project(scene, cam, rig.matrix_world @ bone.head_local)
    meta = {
        "schema": "sg.parts/1", "camera": camera_name,
        "resolution": [scene.render.resolution_x, scene.render.resolution_y],
        "parts": written, "pivots": pivots,
    }
    with open(os.path.join(out_dir, "parts.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    log(f"parts.json: {len(written)} parts, {len(pivots)} pivots")


def render_idmap(out_dir):
    """Flat emission ID map of the 13 scutes, 8-bit PNG. Red = index * 16 / 255 exactly (Standard transform, no AA filter)."""
    scene = bpy.context.scene
    scutes = [o for o in scene.objects if SCUTE_PROP in o.keys()]
    if not scutes:
        log("render_idmap: no objects carry the sg_scute property; nothing rendered")
        return
    def index_of(o):
        v = o[SCUTE_PROP]
        ok = isinstance(v, (int, float)) and not isinstance(v, bool) and float(v).is_integer()
        return int(v) if ok and 1 <= int(v) <= SCUTE_COUNT else None

    bad = [o.name for o in scutes if index_of(o) is None]
    if bad:
        raise ValueError(f"render_idmap: {SCUTE_PROP} must be 1..{SCUTE_COUNT} on {bad}")
    os.makedirs(out_dir, exist_ok=True)
    saved_filter = scene.render.filter_size
    saved_dither = scene.render.dither_intensity
    saved_depth = scene.render.image_settings.color_depth
    saved_mats = {o.name: [s.material for s in o.material_slots] for o in scutes}
    hidden = [o for o in scene.objects if o.type in GEOMETRY_TYPES and o not in scutes and not o.hide_render]
    try:
        scene.render.filter_size = 0.0
        scene.render.dither_intensity = 0.0  # dither noise would break the exact ID values
        pick_enum(scene.render.image_settings, "color_depth", ["8"])  # SPEC-021 design §7: 8-bit ID map
        for o in hidden:
            o.hide_render = True
        for o in scutes:
            idx = int(o[SCUTE_PROP])
            mat = bpy.data.materials.get(f"SG_id_{idx:02d}") or bpy.data.materials.new(f"SG_id_{idx:02d}")
            enable_nodes(mat)
            nt = mat.node_tree
            nt.nodes.clear()
            em = nt.nodes.new("ShaderNodeEmission")
            red = srgb_to_linear(idx * ID_STEP / 255)
            sock(em.inputs, "Color", "RGBA").default_value = (red, 0.0, 0.0, 1.0)
            out = nt.nodes.new("ShaderNodeOutputMaterial")
            nt.links.new(sock(em.outputs, "Emission", "SHADER"), sock(out.inputs, "Surface", "SHADER"))
            o.data.materials.clear()
            o.data.materials.append(mat)
        render_to(os.path.join(out_dir, "shell_idmap.png"))
    finally:
        scene.render.filter_size = saved_filter
        scene.render.dither_intensity = saved_dither
        scene.render.image_settings.color_depth = saved_depth
        for o in hidden:
            o.hide_render = False
        for o in scutes:
            o.data.materials.clear()
            for m in saved_mats[o.name]:
                o.data.materials.append(m)


# ---------------------------------------------------------------- entry

def parse(argv):
    opts = {"palette": None}
    it = iter(argv)
    for a in it:
        if a in ("--library", "--scene", "--test-props"):
            opts[a[2:]] = True
        elif a in ("--render-test", "--render-parts", "--render-idmap", "--palette", "--save"):
            val = next(it, None)
            if val is None or val.startswith("--"):
                raise SystemExit(f"{a} needs a value")
            opts[a[2:]] = val
        else:
            raise SystemExit(f"unknown flag {a}")
    if not any(k in opts for k in ("library", "scene", "test-props", "render-test", "render-parts", "render-idmap")):
        opts["library"] = opts["scene"] = True
    return opts


def main(argv=None):
    if argv is None:
        argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opts = parse(argv)
    pal = load_palette(opts["palette"])
    if opts.get("library") or opts.get("test-props") or GROUP not in bpy.data.node_groups:
        build_library(pal)
    if opts.get("scene"):
        setup_scene()
    if opts.get("test-props"):
        add_test_props()
    if opts.get("render-test"):
        render_to(opts["render-test"])
    if opts.get("render-parts"):
        render_parts(opts["render-parts"])
    if opts.get("render-idmap"):
        render_idmap(opts["render-idmap"])
    if opts.get("save"):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opts["save"]))
        log(f"saved {opts['save']}")
    return LOG


if __name__ == "__main__":
    main()
