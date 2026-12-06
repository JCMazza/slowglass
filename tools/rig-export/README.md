# tools/rig-export

Build-time tools that turn `assets-src/blender/hollis.blend` into the runtime rig: `hollis.rig.json` plus its atlas.
Not built yet (W1-S2). The contract they must meet is `docs/design/SPEC-021-hollis-rig/` (file format, limits,
requirements SG-RIG-001 to SG-RIG-004).

Planned contents:
- `export_rig.py`: runs in Blender headless after `sg_gouache.py --render-parts`; writes bones in topological order,
  parts, meshes with weights pruned to 2 influences, scute outlines from the ID map, and clips from Actions.
- `pack_atlas.py`: MaxRects packing of trimmed parts with a 6 px bleed, ≤ 2048 × 2048.
- A Node check that parses the output with the zod schema and enforces the size budget (rig.json ≤ 200 KB,
  atlas ≤ 3 MB). The schema lives in `packages/character`; this check imports it once that package exists.
