# SPEC-021 file format: `hollis.rig.json` (`sg.rig/1`)

Companion to [`spec.md`](./spec.md) and [`design.md`](./design.md). Written by `tools/rig-export/export_rig.py`; read once at mount by `packages/character`. The zod schema below is the source of truth for both the build-time check (Node) and the runtime parse.

## 1. Rules

- JSON, UTF-8, ≤ 200 KB (SG-RIG-004). Numbers in rig-space pixels unless stated.
- `schema` is `"sg.rig/<major>"`. The runtime accepts only its own major; new fields in a minor revision must be optional.
- Bones in topological order: `parent < index`, root first with `parent: -1` (SG-RIG-001).
- Limits: bones ≤ 20, parts ≤ 32, mesh vertices in total ≤ 150, influences per vertex ≤ 2 (weights sum to 1 ± 1e-4), clips ≤ 48, accessories ≤ 40, flipbooks ≤ 4 (SG-RIG-002).
- `rig.json` and the atlas ship as a pair named by content hash; neither is valid without the other.
- Typed arrays are stored as flat number arrays and converted once at load: vertices and UVs → `Float32Array`, indices → `Uint16Array` (or `number[]` if Skia needs it; spec.md §16), influences → `Uint8Array` + `Float32Array`.

## 2. Schema (zod 4 sketch)

```ts
const Vec2 = z.tuple([z.number(), z.number()]);
const Rect = z.object({ x: z.int().min(0), y: z.int().min(0), w: z.int().positive(), h: z.int().positive() }).strict();
const Trs = z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]);   // tx, ty, rot (rad), sx, sy

const Bone = z.object({ name: z.string().regex(/^[a-z][a-z0-9_]*$/), parent: z.int().min(-1), rest: Trs }).strict();

const Mesh = z.object({
  vertices: z.array(z.number()),            // rest positions, rig space, x,y pairs
  uvs: z.array(z.number()),                 // atlas pixels, x,y pairs, same length as vertices
  indices: z.array(z.int().min(0)),         // triangles, length % 3 === 0
  influences: z.array(z.number()),          // per vertex: bone0, weight0, bone1, weight1 (bone1 = bone0 and weight1 = 0 if single)
}).strict();

const Part = z.object({
  id: z.string(),
  z: z.int().min(0),
  band: z.enum(['A', 'B', 'C', 'D', 'E', 'F', 'G']),
  bone: z.int().min(0),
  kind: z.enum(['sprite', 'mesh']),
  sprite: Rect,                             // atlas rect (also the texture for a mesh)
  pivot: Vec2,                              // sprite pivot in sprite-local pixels
  mesh: Mesh.optional(),                    // required when kind = 'mesh'
}).strict();

const Scute = z.object({
  index: z.int().min(1).max(13),
  name: z.enum(['V1','V2','V3','V4','V5','C1L','C2L','C3L','C4L','C1R','C2R','C3R','C4R']),
  outline: z.array(z.number()).max(48),     // ≤ 24 points, shell-local pixels, clockwise
  areola: Vec2,
  defaultSwatch: z.string(),                // id from design/palette.json scuteSwatches
}).strict();

const Shell = z.object({
  tone: z.string(),                         // file name of shell_tone.webp
  idmap: z.string(),                        // file name of shell_idmap.png
  rect: Rect,                               // placement in shell-local pixels
  rimSwatch: z.string(),                    // pigment for index 0 (rim and seams)
  scutes: z.array(Scute).length(13),
}).strict();

const Slot = z.object({ slot: z.enum(['head', 'face', 'neck', 'shellTop', 'shellSide']), bone: z.int(), z: z.int(), band: z.enum(['E', 'G']) }).strict();
const Accessory = z.object({ id: z.string(), slot: Slot.shape.slot, sprite: Rect, pivot: Vec2 }).strict();

const Clip = z.object({
  name: z.string(),                         // e.g. 'pose.tucked', 'mood.sideEye', 'gaze.left'
  kind: z.enum(['pose', 'additive']),
  bones: z.array(z.int().min(0)),           // affected bones
  trs: z.array(z.number()),                 // bones.length × 5
}).strict();

const Flipbook = z.object({ name: z.string(), file: z.string(), frames: z.array(Rect).max(12), fps: z.number().max(12) }).strict();

export const HollisRigFile = z.object({
  schema: z.literal('sg.rig/1'),
  source: z.object({ blend: z.string(), blender: z.string(), exportedAt: z.iso.datetime(), paletteVersion: z.string() }).strict(),
  atlas: z.object({ file: z.string(), width: z.int().max(2048), height: z.int().max(2048) }).strict(),
  bones: z.array(Bone).min(1).max(20),
  parts: z.array(Part).max(32),
  shell: Shell,
  slots: z.array(Slot).length(5),
  accessories: z.array(Accessory).max(40),
  clips: z.array(Clip).max(48),
  flipbooks: z.array(Flipbook).max(4),
  config: z.object({                        // defaults for cfg.rig.* (remote config may override within ranges)
    gazeSettleMs: z.number().min(150).max(800),
    moodFadeMs: z.number().min(300).max(600),
    blinkMeanMs: z.number().min(2000).max(8000),
    ringsDrawn: z.int().min(13).max(104),
    ringTau: z.number().min(4).max(64),
  }).strict(),
}).strict()
  .superRefine(checkTopology)              // parent < index; bone refs in range
  .superRefine(checkLimits);               // vertex total, influences, weight sums, clip lengths, uv/vertex parity
```

## 3. Example (abridged)

```json
{
  "schema": "sg.rig/1",
  "source": { "blend": "assets-src/blender/hollis.blend", "blender": "5.3.0", "exportedAt": "2026-12-12T10:00:00Z", "paletteVersion": "0.1.0" },
  "atlas": { "file": "hollis.atlas.3f9a1c.webp", "width": 2048, "height": 2048 },
  "bones": [
    { "name": "root", "parent": -1, "rest": [0, 0, 0, 1, 1] },
    { "name": "body", "parent": 0, "rest": [0, 0, 0, 1, 1] },
    { "name": "neck_0", "parent": 1, "rest": [-290, -40, -0.35, 1, 1] }
  ],
  "parts": [
    { "id": "lid_upper", "z": 16, "band": "F", "bone": 8, "kind": "mesh", "sprite": { "x": 1210, "y": 40, "w": 120, "h": 64 }, "pivot": [60, 52],
      "mesh": { "vertices": [0, 0, 20, 0, 10, 12], "uvs": [1210, 40, 1230, 40, 1220, 52], "indices": [0, 1, 2],
                "influences": [8, 1, 8, 0, 8, 1, 8, 0, 8, 0.6, 5, 0.4] } }
  ],
  "shell": { "tone": "shell_tone.3f9a1c.webp", "idmap": "shell_idmap.3f9a1c.png", "rect": { "x": 0, "y": 0, "w": 840, "h": 560 }, "rimSwatch": "walnut",
    "scutes": [ { "index": 1, "name": "V1", "outline": [400, 60, 440, 60, 450, 110], "areola": [420, 90], "defaultSwatch": "tortoiseshell" } ] },
  "config": { "gazeSettleMs": 350, "moodFadeMs": 450, "blinkMeanMs": 4000, "ringsDrawn": 52, "ringTau": 16 }
}
```

## 4. What the runtime builds from it (once, at mount)

| Buffer | Type | Size |
|---|---|---|
| `parent` | `Int16Array` | B |
| `restLocal`, `local` | `Float32Array` | B × 5 |
| `localAff`, `world`, `invRest`, `skin` | `Float32Array` | B × 6 |
| `clips` | `Float32Array` | C × B × 5 (dense; unaffected bones hold identity deltas) |
| `restVerts`, `skinned` | `Float32Array` (shared value, updated with `modify`) | V × 2 |
| `uvs` | `Float32Array` | V × 2 |
| `boneIdx`, `weights` | `Uint8Array`, `Float32Array` | V × 2 |
| RSXform buffers | `useRSXformBuffer` per atlas band | S per band |
| scute colour uniforms | `number[]` × 3 | 14 × 3 each (index 0 = rim) |

Total CPU memory for B = 20, C = 48, V = 150: about 25 KB, dominated by the clip table.
