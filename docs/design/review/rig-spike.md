# Rig spike (W1-S1, SPEC-021 §15 Wave 1)

Date: 2026-12-07. Branch `ws/w1-s1-design-system`. Status: **core proven in tests; device numbers still open.**

## What was built

- **Pure rig core** in `packages/character/src/hot/` (worklet-safe TypeScript, no React, no Skia):
  - `compose-pose.ts`: TRS → 2×3 affine, then forward kinematics over a parent-ordered bone table. One pass, O(B)
    time, O(1) extra space, on flat `number[]` buffers.
  - `spring.ts`: the exact critically damped solution (ζ = 1), so it stays stable at any frame time. A no-cross
    clamp snaps to the target if a step would pass it.
  - `procedural.ts`: Poisson blinks (mean gap 4 s, 0.6 s floor, 15% doubles; close 70 ms, hold 40 ms, open
    110 ms), breathing at 0.2 Hz and idle glances. The random source is a seeded mulberry32. Under Reduce
    Motion, breathing and glances stop and only lid blinks remain (SPEC-021 A4).
  - `evaluate-frame.ts`: one frame. Clamp inputs, then procedural layers, then springs (gaze 350 ms, neck
    900 ms), then local TRS, then FK. A finiteness guard draws the rest pose if anything goes non-finite. Poses
    update at most 60 times a second (12 ms floor), even on 90 or 120 Hz screens.
  - `frame-stats.ts`: frame-pacing counters and a fixed cost histogram. p95 is read from the histogram, so
    nothing is sorted on the UI thread.
- **Placeholder rig** `packages/character/src/rig/spike-rig.ts`: 15 of the 20 SPEC-021 bones (root, body, neck
  ×3, head, jaw, eye, both lids, four legs, tail). Parts are flat Skia shapes (ovals and rounded rects) in
  palette scute and skin swatches. **No AI-generated pixels.** Blender part renders were not practical in this
  slice. They come with the art pipeline.
- **Dev route** `apps/mobile/app/(dev)/rig-spike.tsx`:
  - One `useFrameCallback` runs `evaluateFrame` on the UI thread. Each part's Skia `Group` reads its world
    matrix through a derived value.
  - Buttons move gaze, neck extension and the lids. "Sweep all inputs" drives everything at once, as in
    SPEC-021 A1.
  - The screen prints one line of frame pacing and evaluation cost every 10 s.
  - The Lamplight and Reduce Motion switches come from the gallery frame.

## Verified

| Check | How | Result |
|---|---|---|
| P1: FK equals the naive recursive product (≤ 48 random bones) | `compose-pose.test.ts`, fast-check, seed 21 | PASS |
| P2: any input, including NaN and ±∞, gives finite transforms and keeps the pupil inside the eye | `evaluate-frame.test.ts`, fast-check | PASS |
| P3: same seed, inputs and frame times give identical output | `evaluate-frame.test.ts`, fast-check | PASS |
| P5: springs never overshoot and never cross their target, at any velocity | `spring.test.ts`, fast-check | PASS |
| A4: Reduce Motion plus 60 s idle gives lid-only motion | `evaluate-frame.test.ts`, fake clock | PASS |
| Pose updates capped at 60/s on a 120 Hz frame clock | `evaluate-frame.test.ts` | PASS |
| Blink mean gap 3.6–5.0 s, doubles 10–20% (1 h simulated) | `evaluate-frame.test.ts` | PASS |
| Metro bundles the route for Android, with worklets transformed in the package sources | `expo start --port 8083`, Android bundle request, `__workletHash` present for `evaluateFrame` | PASS |

### Evaluation cost on the host (proxy only)

The A1 sweep ran for 60 s of simulated 60 Hz frames, through the same code and stats path the route uses:

| Runtime | Mean | p95 | Max |
|---|---|---|---|
| Node 24 (JIT) | 0.002 ms | ≤ 0.02 ms | 0.29 ms |
| Node 24 `--jitless` (closer to Hermes, which has no JIT) | 0.011 ms | ≤ 0.02 ms | 0.41 ms |

The A1 budget is a p95 of ≤ 0.5 ms per frame update. The core is more than an order of magnitude under it on a
laptop, even without a JIT. A Pixel 6a-class phone is perhaps 3–5× slower per core, so there is room to spare.
This is not the device measurement A1 asks for.

## Not verified: emulator FPS

The emulator measurement **did not run**. The read-only `slowglass_api35` instance on port 5554 failed to
start on this host three times:

1. Windowed with the host GPU: it hung before boot. No adb port opened and the CPU stayed idle.
2. Headless with SwiftShader: it crashed with a segfault (exit 139) at cold boot.
3. Headless again: same crash.

Another emulator on port 5556 went away during the same window. It was left alone. Every process this slice
started (emulator and Metro on 8083) was stopped.

Also, this worktree has no `android/` build. A device run uses the dev client already installed in the AVD's
user data. No new native modules were added (expo-font, Skia, Reanimated and Worklets are already in the app).

To finish the check (W1-S2, or anyone with a working emulator or phone):

```sh
emulator -avd slowglass_api35 -read-only -port 5554
cd apps/mobile && npx expo start --dev-client --port 8083
adb -s emulator-5554 reverse tcp:8083 tcp:8083
# open the dev client at http://localhost:8083, then Dev gallery → Rig spike
# leave "Sweep all inputs" on for 60 s, then record the 10 s lines (fps, janky, worst, eval p95)
```

## Known costs and next steps (W1-S2)

- The view allocates one 9-number matrix array per part per pose (15 × 60/s). This is fine for the spike. The
  W1-S2 `CharacterView` should write into reused `SkMatrix` objects, or use a single `Atlas`/`drawVertices` call
  for skinned parts (SPEC-021 design §7).
- The spike has no skinning yet (SG-RIG mesh deformation), no state machine, no rig file loader and no rings. All
  of these belong to W1-S2.
- Emulator numbers are an indication only. A1 needs a Pixel 6a-class Android phone and an iPhone 12-class
  phone. Those are queued for the founder (no store builds or paid services were used).
