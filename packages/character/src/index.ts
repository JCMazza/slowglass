/**
 * @slowglass/character (owner W1; SPEC-021). W1-S1 spike: the pure, worklet-safe core of the Skia cutout rig
 * (forward kinematics, exact critically damped springs, blink/breath/glance layers) and a placeholder bone
 * table. The Skia view for the spike lives in apps/mobile/app/(dev)/rig-spike.tsx; CharacterView, the loader,
 * state machine and rig file schema land in W1-S2.
 */
export { AFF, allFinite, composePose, TRS, trsToAffine, type Buf, type IndexBuf } from './hot/compose-pose';
export {
  createRigState,
  evaluateFrame,
  IN,
  INPUT_COUNT,
  MIN_STEP_MS,
  NECK_DEFAULT,
  type RigState,
} from './hot/evaluate-frame';
export {
  COST_BUCKET_MS,
  COST_BUCKETS,
  costP95,
  createStats,
  JANK_MS,
  recordFrame,
  STAT,
  STATS_LENGTH,
  summariseStats,
  sweepInputs,
  type FrameSample,
} from './hot/frame-stats';
export { BLINK, BREATH_HZ, blinkCurve, GLANCE, type ProceduralState } from './hot/procedural';
export { omegaFor, SETTLE_99, springStep } from './hot/spring';
export { B, BONES, EYE, SPIKE_RIG, type BoneDef, type BoneName } from './rig/spike-rig';
