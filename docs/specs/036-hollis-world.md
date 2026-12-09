---
id: SPEC-036
title: Hollis animations and the glasshouse world (3D scene kit)
status: draft
owner: O
reviewers: [O, human]
safety_critical: false
systems: [scene kit, rig, glasshouse, HollisWorld]
areas: [RIG]
adrs: []
flags: []
contracts: []
supersedes: null
---

# SPEC-036: Hollis animations and the glasshouse world (3D scene kit)

<!-- Fast mode, 2026-12-09. Builds on the native 3D spike (ws/o-native-3d-spike, shared/ui/hollis-3d). -->

## 1. Problem

The founder's biggest complaint: the character, his motion and his world are missing, and that is what makes
the reference app work (a world worth sharing, a character not a chatbot, real motion). The 3D spike proved
three.js runs through expo-gl on our stack, but Hollis only breathes and blinks in front of a flat window. He
needs poses for the moments the app already has (hello, pleased, listening, writing, sitting with you,
sleepy at night) and a small home that changes with the time of day.

## 2. Goals and non-goals

- Goal: a framework-agnostic three.js kit (`apps/mobile/src/shared/world/kit.ts`): `buildHollis()` with named parts and seven poses driven by a small state machine through springs, and `buildGlasshouse({ timeOfDay })`.
- Goal: a native wrapper `<HollisWorld pose timeOfDay onHollisTap />` and a browser preview harness for tuning.
- Goal: 60 fps on a mid-range Android phone (RefDevice-A), one shadow-casting light.
- Non-goal: replacing the home, Meet Hollis, Sit or celebration screens in this slice (see `shared/world/README.md` for the swap plan). Non-goal: wardrobe, rooms, plant growth (Keeping).

## 3. Requirements (EARS)

- SG-RIG-301 (ubiquitous) The scene kit shall build Hollis and the glasshouse from three.js primitives with no image files other than one 4-texel toon ramp.
- SG-RIG-302 (event) When a persistent pose (idle, listening, writing, sitting, sleepy) is asked, the rig shall make it both the base and the active pose and blend to it through springs.
- SG-RIG-303 (event) When a one-shot pose (wave, happy) is asked, the rig shall play it once and then return to the persistent pose underneath. Asking for that persistent pose while the one-shot plays shall not cut it short.
- SG-RIG-304 (event) When the view is tapped, the rig shall turn Hollis toward the tap for 1.5 s without changing his pose.
- SG-RIG-305 (state) While Hollis is sleepy, the rig shall answer a tap with a stir of the lids and head only.
- SG-RIG-306 (state) While Hollis is sitting, the rig shall hold his upper lids between 45 % and 70 % closed.
- SG-RIG-307 (ubiquitous) The rig shall move Hollis's body upward only by breathing.
- SG-RIG-308 (ubiquitous) The glasshouse shall map hours 05–11 to morning, 12–16 to afternoon, 17–21 to evening and 22–04 to night, the same edges as the home greeting.
- SG-RIG-309 (event) When the time of day changes, the glasshouse shall blend its light over 2.4 s.
- SG-RIG-310 (state) While reduce motion is on, the scene shall hold the camera still, cut time-of-day changes and play idle movement (breath, sway, glances, tail) at 35 % of its size.
- SG-RIG-311 (state) While the caller reports its screen unfocused or the app is not in the foreground, HollisWorld shall render no frames.
- SG-RIG-312 (event) When a tap (one finger, lifted within 12 dp of where it went down) lands within Hollis's bounding sphere, or a screen reader sends the activate action, HollisWorld shall call onHollisTap. Scrolls, drags and multi-finger touches are not taps.
- SG-RIG-313 (ubiquitous) The scene shall stay within 60 draw calls and 40,000 triangles per frame, shadow pass included, at the default framing.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-036/P1 | invariant | ∀ pose a, b: after asking b from a once any one-shot in a has finished, resolve(·, now).active = b; base is never a one-shot | SG-RIG-302, SG-RIG-303 | `shared/world/pose-machine.test.ts` |
| SPEC-036/P2 | invariant | ∀ pose, t: every target channel is finite; no channel lifts the body | SG-RIG-307 | `shared/world/pose-targets.test.ts` |
| SPEC-036/P3 | differential | ∀ hour 0–23: timeOfDayForHour(h) = partOfDay(h) | SG-RIG-308 | `shared/world/time-of-day.test.ts` |
| SPEC-036/P4 | metamorphic | mixLighting(a, b, 0) = a, mixLighting(a, b, 1) = b, and every blended scalar lies between its ends | SG-RIG-309 | `shared/world/time-of-day.test.ts` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | Hollis writing | wave is asked | he waves for 2.6 s and goes back to writing | unit |
| A2 | Hollis sleepy | the view is tapped | lids lift partway, pose stays sleepy | unit |
| A3 | the preview harness | each pose and time of day button | the scene shows it; screenshots `C:\tmp\sg-shots\world-*.png` | manual (browser) |
| A4 | HollisWorld with `active={false}` or the app backgrounded | — | the Canvas frame loop is 'never' | RNTL |
| A5 | default framing, afternoon | preview stats | ≤ 60 draw calls and ≤ 40k triangles | manual (preview stats panel) |

## 6. Design

### 6.1 Contracts and ports

None. The kit is app-internal (`shared/world`); no contract or port changes. `three` and `@react-three/fiber`
are already app dependencies (spike).

### 6.2 State machine

| State | Event | Guard | Next state | Side effect |
|---|---|---|---|---|
| persistent P | pose Q persistent | Q = P | P (clock kept) | — |
| persistent P | pose Q persistent | Q ≠ P | Q (base = Q) | springs blend |
| any | pose W one-shot | — | W over base | springs blend |
| one-shot W | clock | age ≥ duration(W) | base | springs blend |
| any | tap(x, y) | — | unchanged | tap reaction 1.5 s (stir when sleepy) |

### 6.3 Sequence

All on device. Per frame: `targets.write(state, t)` → `springs.step(dt)` → apply to nodes; glasshouse sways
plants and, during a change, blends light; camera rig places the camera; r3f renders.

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| `Float32Array` targets + spring bank | write + step per frame | O(C × s), C = 17, s ≤ 12 sub-steps | O(C) preallocated | 17 channels | no allocation per frame; frame-rate independent |
| merged vertex-coloured geometries | build once | O(V) | O(V) | V ≈ 30k | fewer draw calls |
| sky dome vertex colours | repaint during a light change | O(V_sky) | O(1) extra | 273 vertices | only while blending |

## 7. Complexity budget (RefDevice-A, p95)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| scene update (JS) | every frame | 17 channels, 7 sways | O(1) | O(1) | 1.5 ms | < 64 KB | UNVERIFIED (device) | drop plant sway, then shadows |
| GPU frame | every frame | ≤ 60 draws, ≤ 40k tris | — | 1024² shadow map | 16.6 ms | ~8 MB GPU | UNVERIFIED (device) | `shadows={false}` (blob shadow), then 'diorama' off |

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent purpose + retention |
|---|---|---|---|---|
| scene, poses, light | device | nothing to compute elsewhere | n/a | n/a (on device) |

## 9. Privacy

| Field / artefact | Class (P0/P1/P2) | Stored where | In backup? | Reached by "forget" / "erase everything"? | Retention |
|---|---|---|---|---|---|
| none | — | — | — | — | — |

- Logs: none.
- Notification, widget or URL exposure: none.

## 10. Model-agnostic seam

- Ports and capability flags read: none.
- New capability flags proposed (contract change): none.
- Confirmation: this spec names no vendor model outside config entries. ☑
- Eval suites affected: none.

## 11. Errors

| Failure | kind / code | Retry / fallback | User-visible state (i18n key) | Logged as |
|---|---|---|---|---|
| GL context fails | boundary | the caller's error boundary shows the empty window (home already does) | none | route error boundary |

## 12. Safety and humane limits

- Crisis path affected? No: the scene is decoration; the crisis line stays in the root layout.
- Can anything in this spec cut a reply mid-stream? No: no network or model use.
- Motion: reduce motion honoured (SG-RIG-310); no bounce, sparkle, confetti or glowing orbs.

## 13. Gamification hook

- none (the letterbox flag shows a waiting letter; it counts nothing).

## 14. Rollout and kill switch

- Flag / kill switch: callers choose `HollisWorld` or the 2D figure; `shadows={false}` for weak GPUs.
- Migration: none. Rollback plan: callers keep the spike's `LiveHollis` until swapped.

## 15. Tasks

### Wave 1
- [x] Pose machine, targets, springs, time of day, camera rig with tests [SG-RIG-302..310, P1–P4]
- [x] Rig and glasshouse builders, preview harness [SG-RIG-301, SG-RIG-313]
- [x] HollisWorld wrapper with frame-loop test [SG-RIG-311, SG-RIG-312]

### Wave 2
- [ ] Swap the home, Meet Hollis, Sit and celebration to HollisWorld (README.md)
- [ ] On-device frame pacing on RefDevice-A

## 16. Open questions and UNVERIFIED items

- Shadow maps through expo-gl on Android are unverified on a device (the spike ran without them). Fallback is `shadows={false}`.
- GPU frame budget unverified on RefDevice-A; preview numbers are from desktop Chrome (SwiftShader).

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| 2026-12-09 | O (fast mode) | draft | built with the slice |
