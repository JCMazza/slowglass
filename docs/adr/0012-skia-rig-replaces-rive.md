# ADR-0012: Hollis is a Skia + Reanimated cutout rig, not Rive

- Status: accepted (M0, 2026-12-07); spike 5 DEFERRED (needs physical devices)
- Deciders: founder (plan amendment A3), O, W1
- Related: 06 §9, 05-asset-pipeline, SPEC-021, ALGORITHMS (Skia rig per frame)

## Context and Problem Statement

Hollis is the product. He needs smooth idle motion, poses, a 13-scute shell the user can paint and 8 accessories, at 60 fps on mid-range Android. The original plan used Rive, but Rive's free exports show a splash and the paid plan (Cadet, $108/yr) breaks the free-first rule (C9). The art is AI- and tool-made in Blender, so the pipeline should start there.

## Considered Options

1. Rive (paid plan to remove the splash).
2. Lottie (no runtime recolouring of individual scutes; heavy JSON).
3. **A Blender-authored 2D cutout rig exported to `hollis.rig.json` plus a texture atlas, played by `@shopify/react-native-skia` and `react-native-reanimated`, with the scutes coloured by an SkSL palette shader.**

## Decision Outcome

Chosen option 3.

- `tools/rig-export` (W1) exports bones, a mesh of about 150 vertices, about 20 atlas parts and pose clips from Blender.
- Per frame: pose blend O(B·K), forward kinematics in topological order O(B), linear-blend skinning O(V·2) into preallocated `Float32Array`s, one atlas draw per z-band. Budget: under 0.5 ms per frame (UNVERIFIED).
- The rig sits inside its own React error boundary; the fallback is a static PNG of Hollis. The crisis card never depends on it.
- Both native modules were installed in M0 and build under the New Architecture (Stage 3).

### Consequences

- Good: $0, full control of the look, and scutes recoloured at runtime.
- Bad: we own the runtime (about a few hundred lines) and the exporter.
- Bad: no visual state-machine editor; states live in code (SPEC-021).

### Confirmation

- A bench `BENCH-RIG-FRAME` (W1) and the dev Rig Lab screen.
- **Spike 5 (DEFERRED, not failed):** 150-vertex mesh + 20-part atlas + scute shader at 60 fps on a low-end Android phone and an iPhone. It needs physical devices, which are deferred under zero spend. The pre-freeze fallback if it fails later: fewer vertices and a baked shell texture per palette.
- **Emulator smoke (indication only, 2026-12-07):** a rig-shaped Skia scene driven by one Reanimated frame callback held 58.6 fps average on the API 35 emulator (`docs/spikes/M0-spikes.md` §5). It shows the stack works on RN 0.88 / Fabric; it is not the spike 5 result.
