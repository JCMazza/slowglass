# SPEC-021 design: Hollis cutout rig

Companion to [`spec.md`](./spec.md). File format: [`file-format.md`](./file-format.md). Everything here is normative for W1-S1/S2 unless marked UNVERIFIED.

## 1. Space and units

- **Rig space:** pixels of the 3x master render (shell about 840 px wide), origin at the `body` pivot, x right, y down, angles in radians clockwise. CharacterView scales rig space to the view with one uniform transform.
- **Atlas:** one `hollis.atlas.webp`, ≤ 2048 × 2048, parts trimmed to alpha bounds plus a 6 px bleed (05 §3.1). Shell maps are separate textures (§7).
- **Cameras:** parts come from `CAM_34` only. `CAM_profile` is for the model sheet and future poses.

## 2. Parts and layer order

Back to front. "Band" is the draw-call group (§6.4): consecutive rigid sprites share one `Atlas` draw.

| z | Part id | Kind | Bone | Band | Notes |
|---|---|---|---|---|---|
| 0 | `contact_shadow` | sprite | body | A | Painted soft ellipse; scales with posture |
| 1 | `leg_back_far` | sprite | leg_back_far | A | |
| 2 | `leg_front_far` | sprite | leg_front_far | A | |
| 3 | `tail` | sprite | tail | A | |
| 4 | `neck` | mesh (≈ 60 v) | neck_0..2, head | B | Modelled 30% longer than shown; slides under the shell rim |
| 5 | `leg_back_near` | sprite | leg_back_near | C | |
| 6 | `leg_front_near` | sprite | leg_front_near | C | |
| 7 | `shell` | shader (§7) | body | D | Tone map + ID map → 13 scute colours; rim (index 0) keeps its painted pigment |
| 8 | rings | procedural paths (§7.3) | body | D | ≤ 11 paths, rebuilt only on change |
| 9 | `slot.shellTop`, `slot.shellSide` | sprite | slot bones | E | Blanket for tuck-in uses `shellTop` |
| 10 | `slot.neck` | sprite | slot_neck | E | Scarf |
| 11 | `head` | sprite | head | E | Skull, beak line, far-eye sliver painted in |
| 12 | `jaw` | mesh (≈ 30 v) | jaw, head | F | Visemes |
| 13 | `eye_white` | sprite | head | F | Clip region for the pupil |
| 14 | `pupil` | sprite | eye | F | Clipped to `eye_white` |
| 15 | `lid_lower` | mesh (≈ 20 v) | lid_lower, head | F | |
| 16 | `lid_upper` | mesh (≈ 30 v) | lid_upper, head | F | The main expressive part |
| 17 | `slot.face`, `slot.head` | sprite | slot bones | G | Spectacles over the eye; hats last |

Mesh vertices total ≈ 140 (limit 150). The near eye only: in the 3/4 view the far eye is a painted sliver on `head`.

**The 13 scutes** are regions of the ID map, not separate sprites: vertebral `V1`–`V5` (indices 1–5, nuchal to rear), costal left `C1L`–`C4L` (6–9), costal right `C1R`–`C4R` (10–13). Index 0 is the rim, seams and anything that is not a customisable scute. Each scute also has an outline polygon (≤ 24 points) and an areola centre in the rig file, used for rings (§7.3) and Scratch hit-testing (§5.2).

## 3. Bones (20, the limit)

| # | Bone | Parent | Drives |
|---|---|---|---|
| 0 | root | — | Placement in the scene |
| 1 | body | root | Shell, breathing lift, posture height |
| 2–4 | neck_0, neck_1, neck_2 | body, 2, 3 | Neck extension and curl (chain) |
| 5 | head | neck_2 | Head tilt and turn |
| 6 | jaw | head | Visemes, yawn |
| 7 | eye | head | Pupil offset (gaze) |
| 8 | lid_upper | head | Blink, mood lid height and tilt |
| 9 | lid_lower | head | Mood (quietly pleased), sleepy |
| 10–13 | leg_front_near, leg_front_far, leg_back_near, leg_back_far | body | Tuck and extend |
| 14 | tail | body | Tuck |
| 15–19 | slot_head, slot_face, slot_neck, slot_shellTop, slot_shellSide | head, head, neck_1, body, body | Accessory anchors |

Order above is the file order; every parent index is lower than its child's (SG-RIG-001).

## 4. Inputs

Held in Reanimated shared values. Numeric inputs live in one `Float32Array`; enums are indices into the contract enums.

| Input | Type | Range | Default | Source |
|---|---|---|---|---|
| `gazeX`, `gazeY` | number | −1..1 | 0, 0 | Touch point, text caret, idle glances |
| `blink` | number | 0..1 | 0 | Manual extra closure on top of auto blinks |
| `neckExtension` | number | 0..1 | 0.55 | 0 withdrawn, 0.55 neutral, 1 full stretch |
| `mood` | `HollisMood` | 6 values | `deadpan` | SSE `mood` frame or screen |
| `viseme` | `Viseme` | 5 values | `rest` | v1.1 voice; text chat leaves it at `rest` |
| `scutePalette` | 13 × swatch id | 24 swatches | natal set from the Sitting | Look screen |
| `accessories` | slot → accessory id or none | 5 slots | none | Look screen |
| `rings` | `RigRing[]` | any length | [] | Keeping ring ledger (W2) |
| `warmth` | number | 0..1 | 1 | Keeping: lamp and sun |
| `posture` | `RigPosture` | 5 values | `out` | Keeping |
| `restState` | `RigRestState` | 4 values | `awake` | Keeping (Winter Rest) |
| `reduceMotion` | boolean | | OS value | Accessibility setting |

Clamping (SG-RIG-013): `NaN` → default, ±∞ → range end, unknown enum → default.

## 5. Behaviour

### 5.1 Events

`RigEvent` (contract proposal): `USER_TYPING`, `USER_IDLE`, `TURN_STARTED`, `STREAM_STARTED`, `STREAM_DONE`, `TURN_FAILED`, `ERRAND_STARTED`, `ERRAND_RETURNED`, `GOODBYE`, `OPEN`, `REST_BEGIN`, `REST_END`, `KNOCK`, `CLIP_DONE`, `CRISIS_OPEN`, `CRISIS_CLOSE`, `GESTURE_START {kind}`, `GESTURE_END {kind}`, `MIST`. Gesture kinds: `lamp`, `mist`, `scratch`, `sit` (07 `CareGesture`). CharacterView turns `restState` changes into `REST_BEGIN` / `REST_END`.

### 5.2 Keeping gestures (overlay layer; only in `idle` or `listening`)

| Gesture | Trigger | Motion | Ends |
|---|---|---|---|
| Warm the Lamp | `warmth` rises (W4 maps the chain drag; the sun warms him by mid-morning if nobody does) | Posture `tucked` → `out` with exponential approach τ = 1 s (95% by 3 s, SG-RIG-027); lids from sleepy to deadpan; legs extend | `warmth` settles |
| Mist | `MIST` | Double blink, head pulls back 2° over 250 ms and returns over 600 ms | after 1 s |
| Scratch the Shell | `GESTURE_START scratch`; W4 hit-tests the 13 scute polygons and fires one soft haptic per scute crossed (throttled) | Neck to 1.0 over 1.2 s, eyes close to 80%, head up 6°, then he holds completely still | `GESTURE_END` → back over 1.5 s |
| Sit With | long-press beside him | `lean` pose over 1.2 s, eyes close over 2 s; after 8 s `doze` (breath slows to 0.12 Hz) | `GESTURE_END` → back over 1.5 s |
| Tuck-in (goodbye) | `GOODBYE` | Yawn (jaw `wide`, lids 60%, 1.2 s), neck withdraws to 0.1, lids close, blanket sprite fades in on `shellTop` | `OPEN` |

Nothing here keeps a count or emits a domain event (SG-RIG-028).

### 5.3 Winter Rest

1. `REST_BEGIN` → `drowsy` (lids 60%, 1 s) → tuck-in → `asleep` posture. The Bench scene places him in the straw box (the box front is a scene sprite drawn over his legs); the rig does not draw the box. Within 3 s (SG-RIG-025).
2. **Sleep loop:** breathing 0.08 Hz at half amplitude, eyes closed, no blinks or glances. Frost-flowers belong to the glasshouse shaders, not the rig.
3. `KNOCK` or `REST_END` → `waking` on the next frame (SG-RIG-026): lids open over 1.5 s, neck extends over 2 s, posture `out`. The optional warm bath is a W4 scene with the `bathSoak` pose.
4. `CLIP_DONE` → `idle`.

### 5.4 Clips (Blender Actions exported as poses)

Clips are static poses (per-bone TRS), not keyframe curves; time comes from springs, fades and the procedural layers. ≤ 48 clips.

- **Posture:** `pose.tucked`, `pose.out` (rest), `pose.lean`, `pose.doze`, `pose.asleep`.
- **Mood (additive):** `mood.unimpressed` (upper lid 35%, head tilt −3°), `mood.sleepy` (upper lid 55%, neck −0.1), `mood.quietlyPleased` (upper lid 20%, lower lid up 15%, neck +0.08), `mood.sideEye` (pupil to the edge, head 4° away, lid 30%), `mood.withdrawn` (neck to 0.1, lids 40%). `deadpan` is the zero pose.
- **Gaze extremes:** `gaze.left`, `gaze.right`, `gaze.up`, `gaze.down` (eye 1.0, head 0.35, neck_2 0.15).
- **Neck:** `neck.in`, `neck.out`. **Lids:** `lid.closed`. **Visemes:** `jaw.open`, `jaw.wide`, `jaw.round`, `jaw.closed`.
- **Keeping:** `gesture.scratchStretch`, `gesture.yawn`, `pose.bathSoak`; v1-S: `gesture.sketch` (pencil in the face slot), `gesture.liftSheet`.
- **Flipbooks** (pre-rendered, loaded only while playing, ≤ 12 frames at ≤ 12 fps, 06 raw §4.1): `errand.depart`, `errand.return`.

## 6. Per-frame algorithm (UI thread, one `useFrameCallback` worklet)

```ts
/** @complexity time O(B·K + B + V·k + S) space O(1) extra @bounds B ≤ 20 (hard 48), K ≤ 5, V ≤ 150, k ≤ 2, S ≤ 24 */
function evaluateFrame(rig: RigBuffers, inp: Float32Array, st: RigState, dtMs: number): void {
  'worklet';
  st.accum += dtMs;
  if (st.accum < 12.0) return;                 // SG-RIG-010: 60 Hz on 60/120 Hz screens, 45 Hz on 90 Hz; never above 60
  const dt = Math.min(st.accum, 50) / 1000; st.accum = 0;
  stepProcedural(st, inp, dt);                 // springs (gaze, neck, posture), blink scheduler, breath phase, fades
  blendLayers(rig, st);                        // local[B·5] = rest + Σ w_k·clip_k (rot by shortest arc)   O(B·K)
  toAffine(rig.local, rig.localAff, rig.B);    // TRS → [a b c d e f], no shear                          O(B)
  composePose(rig.parent, rig.localAff, rig.world, rig.B);  // ALGORITHMS H20                           O(B)
  skinMatrices(rig.world, rig.invRest, rig.skin, rig.B);    // skin_b = world_b · invRest_b             O(B)
  skinVertices(rig);                           // LBS into skinned[V·2], then sv.modify()                O(V·k)
  writeRSXforms(rig);                          // per sprite: scos, ssin, tx, ty from world + pivot      O(S)
  if (!allFinite(rig)) restPose(rig);          // SG-RIG-012                                             O(B + V)
}
```

Rules:
- Every array is allocated at mount. No closures, object literals or array literals inside the loop (lint for `src/hot/**`).
- Springs use the exact critically damped solution, not an Euler step, so the damping ratio stays 1 at any `dt` (P5).
- The blink scheduler draws exponential gaps from an injected `Random`, seeded in tests (P3).

### 6.1 Draw calls

Seven bands (A–G in §2) in one Skia `Group` under the root transform:
- four `Atlas` draws (A, C, E, G);
- two `Vertices` draws: B (neck) and F (jaw and both lids, merged into one mesh at export so they share a draw);
- the shell `Shader` fill and ≤ 11 ring paths (D).

Target: ≤ 8 GPU draws for Hollis plus the ring paths (UNVERIFIED until the GPU trace in the spike).

## 7. The shell

### 7.1 Texture contract (from Blender)

- `shell_tone.webp` (RGBA): **R** = tone position 0..1 (0 = shadow band, 0.5 = base, 1 = light band, with the brushed band edges baked in); **G** = pigment gain ÷ 2 (albedo unevenness × dry edge, 0.5 = neutral); **A** = alpha. Rendered by `sg_gouache.py` with a tone-output material (`sg_tone` pass, W1-S1 task).
- `shell_idmap.png` (8-bit): red = scute index × 16; 0 elsewhere (SG-RIG-003). Already produced by `sg_gouache.py --render-idmap` (tested).

### 7.2 Scute shader (SkSL sketch, UNVERIFIED until the spike)

```glsl
uniform shader tone;      // shell_tone
uniform shader ids;       // shell_idmap, sampled with nearest filtering
uniform half3 shadowC[14]; uniform half3 baseC[14]; uniform half3 lightC[14];   // [0] = rim pigment

half4 main(float2 xy) {
  half4 t = tone.eval(xy);
  if (t.a <= 0.0) { return half4(0); }
  int id = int(floor(ids.eval(xy).r * 255.0 / 16.0 + 0.5));
  half3 s = shadowC[0]; half3 b = baseC[0]; half3 l = lightC[0];
  for (int k = 1; k < 14; k++) { if (k == id) { s = shadowC[k]; b = baseC[k]; l = lightC[k]; } }  // ES2-safe indexing
  half3 c = t.r < 0.5 ? mix(s, b, t.r * 2.0) : mix(b, l, (t.r - 0.5) * 2.0);
  c *= t.g * 2.0;
  return half4(c * t.a, t.a);              // premultiplied
}
```

Colour uniforms come from `palette.json` scute swatches (base, light, shadow already derived), converted once per palette change (SG-RIG-016). Array uniforms are supported by RN Skia (`uniform float3 colors[12]`, Context7); the loop works around ES2 dynamic-indexing limits.

### 7.3 Rings (biologically honest growth)

Real annuli form at each scute's growing edge, so the newest ring is outermost and spacing narrows with age. Ring *k* (0 = oldest) on scute *s* is that scute's outline scaled about its areola by

`σ_k = σ₀ + (1 − σ₀) · (1 − e^(−(k+1)/τ))`, with σ₀ = 0.28 (natal areola, painted in the Sitting) and τ = `cfg.rig.ringTau` (default 16).

σ_k depends only on *k*, so appending a ring never moves another (P6). Rings older than the newest `cfg.rig.ringsDrawn` (52) merge into one hatched band between σ₀ and the oldest drawn ring. Strokes: quiet = 0.75 px hairline in `rings.quiet`; inscribed = 1.25 px in its ink; rest = 2.5 px in `rings.rest`; chapter (v1-S) = inscribed plus a second hairline 2 px outside. One `SkPath` per ink plus quiet, rest and merged band: ≤ 11 paths, drawn under the `body` transform. The amber ink-bleed when a ring is inscribed is a 900–1,400 ms reveal of that ring's path (art bible §9).

## 8. Exporter (`tools/rig-export/`, W1-S2)

`export_rig.py` (runs in Blender headless) reads the cutout armature and part planes, writes bones in topological order, part rects and pivots from `parts.json`, mesh vertices/UVs/indices with weights pruned to 2 influences and renormalised, scute outlines (marching squares on the ID map, simplified to ≤ 24 points) and areolae, and clips from Actions. `pack_atlas.py` packs trimmed parts (MaxRects, 6 px bleed, power-of-two not required). Then the zod schema and budgets run in Node (SG-RIG-002, SG-RIG-004). Fails loudly; never writes a partial file.

## 9. Testing and Rig Lab

- Vitest: P1–P7 with fast-check; pose snapshots (rig + inputs + time + seed → `world[]`, `skinned[]`); state-machine model test.
- Bench: `evaluate-frame.bench.ts` (relative in CI on V8; absolute on device via the dev bench screen).
- Rig Lab (`apps/mobile/app/(dev)/rig-lab.tsx`, dev builds only): a slider per numeric input, pickers per enum, buttons per event, palette and accessory pickers, a ring-count stepper, Reduce Motion toggle and a frame-time readout (p50/p95 over 600 frames). The founder signs off gate G2 here on a physical Android and iPhone.

## 10. Memory

Atlas 2048² RGBA ≈ 16 MB GPU; shell tone + ID map at 1024² ≈ 4 MB + 1 MB; flipbook ≤ 12 MB only while playing; CPU buffers ≈ 25 KB (mostly the clip table); ring paths ≤ 200 KB. Fits the 60 MB decoded-image budget for the scene screen with two plate keys resident (05 §5) only if plates stay within their own budget; the spike measures both together.
