# Hollis rig v1: Blender to Skia export

Sources: `docs/research/06-raw-free-stack.md` §4.2 (design), `docs/engineering/ALGORITHMS.md` H20 (frame budget), 06 §9 and §11. The normative spec is SPEC-021 (Hollis rig runtime, W1). If SPEC-021 exists, it wins over this file.

## Authoring (in the `.blend`)

- **Parts:** head, upper and lower lids, pupils, neck segments, shell base, shell **ID map** (a flat emission colour per scute, 13 scutes: 5 vertebral and 8 costal, plus a non-customisable marginal rim), 4 legs, tail, accessories per slot.
- **Deformable parts** (neck, lids, cheeks): one subdivided textured plane each, about 150 vertices in total.
- **Armature:** at most 20 bones with automatic weights, then prune to **at most 2 influences per vertex**. ALGORITHMS H20 allows up to 48 bones; the authoring target stays at 20.
- **Key poses as Actions:** blink, gaze extremes, moods (deadpan, unimpressed, sleepy, quietly-pleased, side-eye, withdrawn), neck extension, plus Keeping states (warm-extended, tucked, lean, doze, straw-box sleep, waking).

## `hollis.rig.json` shape (validated by zod at build time)

```ts
{
  version: 1,
  bones: Array<{ name: string; parent: number /* -1 for root, else < own index */; rest: [tx, ty, rot, sx, sy] }>,
  parts: Array<{
    id: string; bone: number; z: number;
    atlas: { x: number; y: number; w: number; h: number };
    mesh?: { vertices: number[] /* rest xy */; uvs: number[]; indices: number[] /* Uint16 */;
             weights: number[] /* packed (boneIdx, weight) x 2 per vertex */ };
  }>,
  clips: Record<string, Array<{ bone: number; trs: [tx, ty, rot, sx, sy] }>>,  // per-bone deltas
}
```

Plus `hollis.atlas.webp` (at most 2048x2048).

**Invariants the exporter must guarantee (test them):**
- Bones are in topological order: `parent[i] < i` for every non-root bone. This lets forward kinematics run as one pass with no recursion.
- Each vertex has at most 2 influences, and its weights sum to 1 (within 1e-4).
- Indices fit in Uint16. Every UV lies within its part's atlas rect.
- Anything that needs non-uniform scale is a mesh (an RSXform atlas draw supports only rotation, uniform scale and translation).

## Budgets (CI)

| Item | Budget |
|---|---|
| `hollis.rig.json` | 200 KB or less |
| Atlas on disk | 3 MB or less |
| Mesh vertices | about 150 |
| Bones | 20 or fewer (authoring) |
| Per-frame cost | about 600 multiply-adds, under 0.5 ms (UNVERIFIED until profiled on RefDevice-A) |
| Draw calls | about 4-6 (back legs, shell, neck mesh, head atlas, lids mesh, accessories) |
| Frame rate | 60 fps on iPhone 12 / Pixel 6a; 30 fps or more on A14-class Android |

## Runtime contract (what `packages/character` expects)

- Everything is preallocated: `Float32Array local[B*5]`, `world[B*6]`, `skinned[V*2]`, and `Uint8Array parent[B]`. No allocation per frame, inside one `useFrameCallback` worklet.
- Per frame: pose blend O(B*K), forward kinematics O(B), linear-blend skinning O(V*2) written in place, then `modify()`. One atlas draw per z-band.
- Scutes: a `RuntimeEffect` SkSL shader samples the shell base and the ID map, then looks up `uniform half3 palette[13]`. A colour change only updates a uniform.
- Rings: a procedural overlay of Skia paths from the ring list (`kind`, `colourToken`), never baked into the atlas.
- State machine: a pure TS reducer over a discriminated union (`idle | listening | thinking | writing | away_on_errand | returning | resting`) with an extension slot for brumation.
- Reduce Motion: no idle saccades, breathing amplitude or flipbooks. Still poses with lid blinks only.
- Error boundary: if the rig fails to load, `react-error-boundary` falls back to a static PNG.

## Tests

- Deterministic pose snapshots in Vitest: (rig JSON + parameters + time) gives exact `world[]` arrays.
- Property tests: FK equals a naive recursive oracle; skinning with identity pose equals the rest vertices.
- Rig Lab (`apps/mobile/app/(dev)/`): sliders for every parameter, for founder approval at gate G2 on a real device on both platforms.
