---
id: SPEC-021
title: Hollis cutout rig (Skia + Reanimated) and its Blender export
status: draft
owner: W1
reviewers: [O, human]      # human: asset pipeline and character feel (gate G2)
safety_critical: false
systems: [Rig, Exporter, CharacterView]
areas: [RIG]
adrs: [ADR-0012]
flags: [rig.enabled]
contracts: [HollisRigFile, RigInputs, HollisMood, RigEvent]
supersedes: null
---

# SPEC-021: Hollis cutout rig (Skia + Reanimated) and its Blender export

<!-- Written by W1-S0 under docs/design/ (W1-owned). O may move it to docs/specs/021-hollis-rig/. design.md holds the
     parts, bones, file format, clips, shader and algorithms; this file holds the contract. -->

## 1. Problem

Hollis is the product's face, and Rive is out (free exports carry a splash; Cadet is paid; 06 §9). We need a free rig that plays Blender-painted gouache parts at 60 fps on a low-end Android phone, takes live inputs (gaze, blink, neck, mood, viseme, 13 scute colours, accessories, rings, Keeping posture and Winter Rest), and is fully testable in Vitest. This spec fixes the parts, the file format the Blender exporter writes, the runtime inputs and states, and the budgets, so W1-S1 (spike) and W1-S2 (runtime + Rig Lab) can build against it.

## 2. Goals and non-goals

- Goal: one rig file plus one atlas drive every Hollis appearance in the app (Bench, Pane, Ring ritual, Winter Rest, Rig Lab).
- Goal: deterministic, allocation-free pose evaluation that a property test can compare with a slow oracle.
- Goal: every Keeping gesture and Winter Rest state from `07-gamification-keeping.md` §9 has a defined pose or clip.
- Non-goal: the widget (uses pre-rendered stills per state), the Ring Card compositor, glasshouse plates and plants, voice lip-sync timing (v1.1; the viseme input exists now).
- Non-goal: designing Keeping rules. The rig consumes `rings`, `warmth`, `posture` and `restState`; it decides nothing.

## 3. Requirements (EARS)

**Export and assets**
- SG-RIG-001 (event) When `export_rig.py` runs on `hollis.blend`, the Exporter shall write `hollis.rig.json` and `hollis.atlas.webp` with bones listed so that every parent index is lower than its child's index.
- SG-RIG-002 (unwanted) If the rig has more than 20 bones, more than 150 skinned vertices, more than 2 influences on any vertex or an atlas larger than 2048 × 2048 px, then the Exporter shall fail and name the breached limit.
- SG-RIG-003 (ubiquitous) The Exporter shall encode the shell ID map with red = scute index × 16 for scute indices 1–13 and 0 for every other pixel.
- SG-RIG-004 (unwanted) If `hollis.rig.json` exceeds 200 KB or the atlas exceeds 3 MB on disk, then the Exporter shall fail the asset build.

**Loading and fallback**
- SG-RIG-005 (event) When CharacterView mounts, the Rig shall validate the rig file once and allocate every per-frame buffer before the first frame.
- SG-RIG-006 (unwanted) If the rig file fails validation, has an unsupported major schema version or its atlas fails to decode, then the CharacterView shall show the static portrait for the current mood and log `rig.load.failed` with the error code only.
- SG-RIG-007 (state) While the `rig.enabled` kill switch is off, the CharacterView shall show the static portrait for the current mood.

**Per frame**
- SG-RIG-008 (ubiquitous) The Rig shall evaluate each frame with zero heap allocations inside the frame callback.
- SG-RIG-009 (ubiquitous) The Rig shall compose world transforms in a single pass in bone index order.
- SG-RIG-010 (state) While the display refreshes faster than 60 Hz, the Rig shall update the pose at most 60 times per second.
- SG-RIG-011 (state) While CharacterView is off screen or the app is in the background, the Rig shall stop its frame callback.
- SG-RIG-012 (unwanted) If a frame produces a non-finite transform or vertex, then the Rig shall draw the rest pose for that frame and log `rig.frame.nonfinite` at most once per session.

**Inputs**
- SG-RIG-013 (ubiquitous) The Rig shall clamp every numeric input to its declared range (design.md §4) before use.
- SG-RIG-014 (event) When the gaze target changes, the Rig shall move pupils and head toward it with a critically damped spring that settles within `cfg.rig.gazeSettleMs` (default 350 ms).
- SG-RIG-015 (event) When the mood input changes, the Rig shall crossfade from the old mood pose to the new one over `cfg.rig.moodFadeMs` (default 450 ms, range 300–600 ms).
- SG-RIG-016 (event) When the scute palette changes, the Rig shall update only the shell shader's colour uniforms and shall not re-upload any texture.
- SG-RIG-017 (unwanted) If a scute palette entry is not one of the 24 swatch IDs in `design/palette.json`, then the Rig shall use that scute's default swatch and log `rig.input.invalid` with the field name only.
- SG-RIG-018 (event) When an accessory slot's ID changes, the Rig shall crossfade the slot's sprite to the new accessory over 200 ms.
- SG-RIG-019 (ubiquitous) The Rig shall derive ring geometry only from the ordered rings list, so that appending a ring never moves an existing ring.
- SG-RIG-020 (ubiquitous) The Rig shall draw at most `cfg.rig.ringsDrawn` (default 52) rings as individual strokes and merge all older rings into one band.

**Behaviour**
- SG-RIG-021 (state) While the Rig is in an awake state and Reduce Motion is off, the Rig shall schedule blinks as a Poisson process with mean gap `cfg.rig.blinkMeanMs` (default 4,000 ms) and a 15% chance of a double blink, drawn from an injected random source.
- SG-RIG-022 (state) While Reduce Motion is on, the Rig shall disable idle glances, breathing and flipbooks and hold still poses with lid blinks only.
- SG-RIG-023 (ubiquitous) The Rig shall move every part with damping ratio ≥ 1 and shall not apply overshoot, squash-and-stretch or bounce.
- SG-RIG-024 (unwanted) If the state machine receives an event that is not defined for its current state, then the Rig shall stay in that state.
- SG-RIG-025 (event) When `restState` becomes `resting`, the Rig shall play the tuck-in sequence and reach the straw-box sleep loop within 3 s.
- SG-RIG-026 (event) When a knock arrives while resting, the Rig shall start the waking sequence on the next frame.
- SG-RIG-027 (event) When `warmth` rises from 0 to 1, the Rig shall move posture from cold-tucked to warm-extended over 3–4 s.
- SG-RIG-028 (ubiquitous) The Rig shall not count, store or emit any record of gestures.
- SG-RIG-029 (state) While the crisis card is open, the Rig shall hold the attentive pose with lid blinks only.
- SG-RIG-030 (event) When the Rig enters a new state, the CharacterView shall update its accessibility label to the state's description from the i18n catalogue.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | differential | ∀ rig with B ≤ 48 random bones and random locals: `composePose` equals the naive recursive matrix product within 1e-5 | SG-RIG-009 | `packages/character/src/hot/compose-pose.test.ts` |
| P2 | invariant | ∀ input sequences (any values, including NaN and ±∞): every world transform and skinned vertex is finite, and each pupil centre stays inside its eye-white ellipse | SG-RIG-012, SG-RIG-013 | `evaluate-frame.test.ts` |
| P3 | round-trip / determinism | ∀ (rig, inputs, time, seed): two evaluations give byte-identical `world` and `skinned` arrays | SG-RIG-019, SG-RIG-021 | `evaluate-frame.test.ts` |
| P4 | model-based | ∀ event sequences: the reducer agrees with a table-driven model of §6.2, and undefined events are no-ops | SG-RIG-024, SG-RIG-025, SG-RIG-026 | `state-machine.test.ts` (`fc.commands`) |
| P5 | invariant | ∀ step changes of a spring target: distance to target is non-increasing every step (no overshoot) | SG-RIG-014, SG-RIG-023 | `spring.test.ts` |
| P6 | metamorphic | ∀ rings lists R and ring r: the geometry of R is a prefix of the geometry of R + [r] | SG-RIG-019 | `rings.test.ts` |
| P7 | differential | ∀ valid rig files: `parseRig(serialise(rig))` equals `rig`, and the zod schema rejects every mutation that breaks parent order or limits | SG-RIG-001, SG-RIG-002, SG-RIG-005 | `rig-file.test.ts` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | The Rig Lab on a Pixel 6a-class phone and an iPhone 12-class phone | All inputs are swept for 60 s | No dropped frames attributable to the rig; frame update p95 ≤ 0.5 ms | device check `docs/perf/rig.md` (BENCH-RIG-FRAME) |
| A2 | A rig file with 21 bones | The exporter runs | The build fails naming "bones 21 > 20" | unit (`export_rig` test) |
| A3 | The person picks 13 scute colours in Look | She changes one scute | Only that scute's colour changes on the next frame; no texture upload is recorded | unit + Rig Lab |
| A4 | Reduce Motion on | Hollis is idle for 60 s | Only lid blinks occur | unit (fake clock) + device check |
| A5 | Winter Rest begins | 3 s pass | Hollis is in the straw-box sleep loop; a knock starts waking on the next frame | unit (fake clock) |
| A6 | The rig file is corrupted | The Bench opens | The static portrait shows and `rig.load.failed` is logged with a code and no content | unit + Maestro `home-rig-fallback.yaml` |
| A7 | 60 rings exist | The shell is drawn | 52 individual rings plus one merged band; adding the 61st ring moves no other ring | prop P6 + golden |
| A8 | The crisis card opens over the Bench | Any time | Hollis holds the attentive pose with blinks only | unit |

## 6. Design

Full detail (parts, bones, layer order, file schema, clips, shader, algorithms) is in [`design.md`](./design.md).

### 6.1 Contracts and ports

Proposed to O for `packages/contracts` (zod 4). The rig file schema stays in `packages/character` because only the rig reads it; the input and mood types are shared with chat (the SSE `mood` frame) and Keeping.

```ts
export const HollisMood = z.enum(['deadpan', 'unimpressed', 'sleepy', 'quietlyPleased', 'sideEye', 'withdrawn']);
export const Viseme = z.enum(['rest', 'open', 'wide', 'round', 'closed']);
export const AccessorySlot = z.enum(['head', 'face', 'neck', 'shellTop', 'shellSide']);
export const RigPosture = z.enum(['tucked', 'out', 'lean', 'doze', 'asleep']);       // 07 §6
export const RigRestState = z.enum(['awake', 'drowsy', 'resting', 'waking']);       // 07 §6
export const RingKind = z.enum(['inscribed', 'quiet', 'rest']);                     // 07 §6 (chapter = inscribed + chapter flag)
export const RigRing = z.object({ kind: RingKind, ink: z.string().nullable(), chapter: z.boolean() }).strict();
export const RigEvent = z.discriminatedUnion('type', [ /* design.md §5.1 */ ]);
```

### 6.2 State machine (activity layer)

Gestures are an overlay layer, allowed only in `idle` and `listening` (design.md §5.2). Every row is a test case for P4.

| State | Event | Guard | Next state | Side effect |
|---|---|---|---|---|
| idle | `USER_TYPING` | | listening | gaze → caret |
| idle, listening | `TURN_STARTED` | | thinking | gaze → up-left, slow blink |
| thinking | `STREAM_STARTED` | | writing | head lowers to notebook |
| writing | `STREAM_DONE` | | idle | |
| thinking, writing | `TURN_FAILED` | | idle | no change of mood |
| idle, listening | `ERRAND_STARTED` | | awayOnErrand | departure flipbook; Hollis off-frame |
| awayOnErrand | `ERRAND_RETURNED` | | returning | return flipbook |
| returning | `CLIP_DONE` | | idle | |
| idle, listening, writing | `GOODBYE` | | tuckedIn | yawn, withdraw neck |
| tuckedIn | `OPEN` | | idle | gentle look-up |
| any awake state | `REST_BEGIN` | | resting | tuck-in → straw box (≤ 3 s) |
| resting | `KNOCK` or `REST_END` | | waking | emerge on next frame |
| waking | `CLIP_DONE` | | idle | |
| any state | `CRISIS_OPEN` | | attentive (substate) | blinks only; resumes prior state on `CRISIS_CLOSE` |

### 6.3 Sequence

1. Build time (Windows, Blender headless): `sg_gouache.py --render-parts` → part PNGs + `parts.json`; `export_rig.py` → `hollis.rig.json` + atlas (packer in `tools/rig-export/`). Validate with the zod schema and the size budget. All on the dev machine.
2. App start (device): load JSON (bundled or OTA), parse once, decode atlas and shell textures off the UI thread, allocate buffers.
3. Every frame (device, UI thread worklet): inputs → layer weights → pose blend → FK → skinning → RSXform buffers → Skia draws 7 bands.
4. On input change (JS thread): palette uniforms, accessory sprite swap, ring path rebuild. Never per frame.

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| `Int16Array parent[B]`, `Float32Array local[B·5]`, `world[B·6]` | pose blend + FK | O(B·K) + O(B) | O(B) | B ≤ 20 (hard 48), K ≤ 5 | Topological order makes FK one loop; typed arrays avoid GC |
| `Float32Array restVerts[V·2]`, `Uint8Array boneIdx[V·2]`, `Float32Array weights[V·2]`, `skinned[V·2]` | linear-blend skinning | O(V·k) | O(V) | V ≤ 150, k ≤ 2 | Skia `Vertices` takes a `Float32Array` updated in place via `modify` |
| RSXform buffer per z-band | rigid sprites | O(S) | O(S) | S ≤ 24 | One `Atlas` draw per band |
| SkPath per ring ink (≤ 11 paths) | ring rebuild on change | O(R·13·P) | O(R·13·P) | R ≤ 52, P ≤ 24 | Rebuilt only when rings change; ≤ 11 draws per frame |
| Mood/viseme/gaze clip table `Float32Array[clips·B·5]` | lookup | O(1) per clip | O(C·B) | C ≤ 48 | Clips are poses, not keyframe curves; time-varying motion is procedural |

## 7. Complexity budget (RefDevice-A, p95, UNVERIFIED until the W1-S1 spike)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| Frame update (blend, FK, skin, RSXform) | each frame ≤ 60 Hz | B ≤ 20, K ≤ 5, V ≤ 150 | O(B·K + B + V·k) ≈ 3k flops | O(B + V) | ≤ 0.5 ms UI thread | ≈ 25 KB buffers | BENCH-RIG-FRAME | LOD1: lids and neck become rigid sprites; then 30 Hz pose updates |
| Draw (7 bands: 4 atlas, 2 meshes, 1 shell shader; ≤ 11 ring paths) | each frame | fixed | O(pixels) GPU | — | whole frame ≤ 16.6 ms | atlas ≤ 16 MB GPU; shell maps ≤ 8 MB | BENCH-RIG-DRAW | Shell shader → pre-tinted cached image until palette changes |
| Ring path rebuild | rings change | R ≤ 52, P ≤ 24 | O(R·13·P) ≈ 16k ops | O(R·13·P) | ≤ 2 ms JS thread | ≤ 200 KB | BENCH-RIG-RINGS | Lower `cfg.rig.ringsDrawn` |
| Rig file parse | mount | ≤ 200 KB | O(bytes) | O(bytes) | ≤ 30 ms | freed after load | BENCH-RIG-LOAD | Precompiled binary rig (v1.1) |

Note for O: ALGORITHMS.md H20 counts ≈ 600 multiply-adds; with skinning included the frame is ≈ 3k flops. Still far inside budget; H20's text should be updated in the same PR that accepts this spec.

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent + retention |
|---|---|---|---|---|
| Rig evaluation and drawing | device | Must run at 60 fps offline | n/a (no cloud equivalent) | n/a (on device) |
| Mood input from the chat stream | device (consumes the SSE `mood` frame already received) | No new flow | n/a | n/a |
| Rig and atlas updates | bundled; OTA asset update | Same as other assets | n/a | EAS Update (existing) |

## 9. Privacy

| Field / artefact | Class | Stored where | In backup? | Reached by forget / erase? | Retention |
|---|---|---|---|---|---|
| `RigInputs` (gaze, mood, palette, accessories, rings, posture) | P1 (rings and ring inks derive from Keeping rows owned by W2) | memory only | no | n/a (derived each launch from stored rows) | process lifetime |
| Rig Lab presets | P0 | dev builds only | no | n/a | dev only |

- Logs: `rig.load.failed{code}`, `rig.input.invalid{field}`, `rig.frame.nonfinite{}`, `rig.perf.slow{bucket}` (dev builds). No input values are logged.
- Notification, widget or URL exposure: none. The widget uses static renders chosen by state.

## 10. Model-agnostic seam

- Ports and capability flags read: none. The rig takes `HollisMood` values; it does not know where they came from.
- New capability flags: none.
- Confirmation: this spec names no vendor model outside config entries. ☑
- Eval suites affected: none.

## 11. Errors

Codes proposed to O for the taxonomy (kind `asset`).

| Failure | kind / code | Retry / fallback | User-visible state (i18n key) | Logged as |
|---|---|---|---|---|
| Rig JSON invalid or wrong major version | asset / `RigInvalid` | none; static portrait | none (portrait looks normal) | `rig.load.failed{code}` |
| Atlas or shell texture decode fails | asset / `AtlasDecode` | retry once on next mount; static portrait | none | `rig.load.failed{code}` |
| Invalid input value | asset / `RigInput` | clamp or default | none | `rig.input.invalid{field}` |
| Non-finite frame | defect | rest pose for that frame | none | `rig.frame.nonfinite{}` once |

## 12. Safety and humane limits

- Crisis path: the crisis card sits outside CharacterView's error boundary and never waits for the rig. A rig failure cannot hide or delay it. While it is open, Hollis holds still (SG-RIG-029).
- Can anything here cut a reply mid-stream? No. The rig only reads stream events; it never gates them.
- Errand tier: n/a. The errand departure and return are visual only.

## 13. Gamification hook

- `domain_event` types emitted: none. The rig consumes `rings`, `warmth`, `posture` and `restState` and records nothing (SG-RIG-028).

## 14. Rollout and kill switch

- Flag: `rig.enabled` (signed static config). Off → static portraits per mood and state.
- Migration: `schema: "sg.rig/<major>"` in the file; the runtime accepts its own major only. Minor additions must be optional fields.
- Rollback: OTA the previous `hollis.rig.json` + atlas pair (they ship together, keyed by content hash).

## 15. Tasks

### Wave 1 (W1-S1 spike, parallel)
- [ ] Contracts diff to O: `HollisMood`, `Viseme`, `AccessorySlot`, `RigPosture`, `RigRestState`, `RigRing`, `RigEvent` [SG-RIG-013]
- [ ] Spike: 150-vertex skinned mesh + 20-sprite atlas + shell shader at 60 fps on a low-end Android and an iPhone, Reduce Motion handled [SG-RIG-008, SG-RIG-022]
- [ ] Failing tests for P1–P7; bench BENCH-RIG-FRAME baseline
- [ ] `sg_gouache.py`: add the `sg_tone` pass for the shell band map (design.md §7.1)

### Wave 2 (W1-S2)
- [ ] `tools/rig-export/export_rig.py` + atlas packer + zod validation and budgets [SG-RIG-001..004]
- [ ] `packages/character`: loader, `src/hot/**` evaluator, state machine, springs, blink scheduler, rings, CharacterView [SG-RIG-005..030]
- [ ] Rig Lab screen in `apps/mobile/app/(dev)/` with sliders, state buttons and a frame-time readout; founder gate G2

## 16. Open questions and UNVERIFIED items

- Hermes interpreter speed for the frame loop (bench on device; CI benches are relative only).
- Skia `Vertices` `indices` is documented as `number[]`; whether a `Uint16Array` is accepted without copying.
- Headless Skia in Node for visual goldens in CI.
- `useReducedMotion` from Reanimated as the Reduce Motion source (confirm against the installed version).
- Whether four `Atlas` bands interleaved with two `Vertices` meshes stay at ≤ 8 GPU draws on Android (GPU trace in the spike).

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| 2026-12-06 | W1-S0 (author) | draft | APIs checked via Context7: Skia `Vertices` (Float32Array + `modify`), `Atlas` + `useRSXformBuffer`, `RuntimeEffect` array uniforms (`uniform float3 x[n]`) and child shaders; Reanimated `useFrameCallback` (`timeSincePreviousFrame`, `setActive`) |
| | spec critic | | |
| | O | | |
