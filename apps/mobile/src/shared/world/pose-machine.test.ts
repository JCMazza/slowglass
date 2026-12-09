import {
  ONE_SHOT_S,
  POSES,
  TAP_S,
  initialPoseState,
  isOneShot,
  poseAge,
  resolve,
  tapStrength,
  transition,
  type Pose,
  type PoseState,
} from './pose-machine';

const pose = (s: PoseState, p: Pose, at: number) => transition(s, { kind: 'pose', pose: p, at });

describe('pose state machine (SPEC-036 §6.2)', () => {
  test('starts in the asked persistent pose; a one-shot start sits on idle', () => {
    expect(initialPoseState('sleepy')).toMatchObject({ base: 'sleepy', active: 'sleepy' });
    expect(initialPoseState('wave')).toMatchObject({ base: 'idle', active: 'wave' });
  });

  test('a persistent pose becomes both the base and the active pose [SG-RIG-302]', () => {
    const s = pose(initialPoseState(), 'listening', 4);
    expect(s).toMatchObject({ base: 'listening', active: 'listening', since: 4 });
  });

  test('asking again for the pose he is in keeps its clock', () => {
    const s = pose(initialPoseState('sitting', 2), 'sitting', 9);
    expect(s.since).toBe(2);
  });

  test.each(['wave', 'happy'] as const)(
    '%s plays once over its base and then he returns to it [SG-RIG-303]',
    (shot) => {
      const s = pose(initialPoseState('writing', 0), shot, 10);
      expect(s).toMatchObject({ base: 'writing', active: shot });
      expect(resolve(s, 10 + ONE_SHOT_S[shot] - 0.01).active).toBe(shot);
      const after = resolve(s, 10 + ONE_SHOT_S[shot] + 5);
      expect(after).toMatchObject({ active: 'writing', since: 10 + ONE_SHOT_S[shot] });
    },
  );

  test('a one-shot asked again restarts', () => {
    const s = pose(pose(initialPoseState(), 'wave', 1), 'wave', 2);
    expect(s.since).toBe(2);
  });

  test('a persistent pose asked during a one-shot cuts it short', () => {
    const s = pose(pose(initialPoseState(), 'happy', 1), 'sitting', 1.5);
    expect(s).toMatchObject({ base: 'sitting', active: 'sitting' });
  });

  test('asking for the base pose during a one-shot lets the one-shot finish [SG-RIG-303]', () => {
    const s = pose(pose(initialPoseState('sitting'), 'happy', 1), 'sitting', 1.2);
    expect(s).toMatchObject({ base: 'sitting', active: 'happy', since: 1 });
  });

  test('a tap never changes the pose and clamps its point to the view [SG-RIG-304]', () => {
    const s = transition(initialPoseState('sleepy'), { kind: 'tap', x: 3, y: -0.5, at: 7 });
    expect(s).toMatchObject({ base: 'sleepy', active: 'sleepy', tapAt: 7, tapX: 1, tapY: -0.5 });
  });

  test('the tap reaction rises, holds and is gone by TAP_S', () => {
    const s = transition(initialPoseState(), { kind: 'tap', x: 0, y: 0, at: 1 });
    expect(tapStrength(initialPoseState(), 5)).toBe(0);
    expect(tapStrength(s, 0.5)).toBe(0);
    expect(tapStrength(s, 1.4)).toBe(1);
    expect(tapStrength(s, 1 + TAP_S)).toBe(0);
    for (let t = 1; t < 1 + TAP_S; t += 0.01) {
      const k = tapStrength(s, t);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
    }
  });

  test('every pose is reachable from every pose, and age never goes negative (SPEC-036/P1)', () => {
    for (const from of POSES) {
      for (const to of POSES) {
        const s = pose(initialPoseState(from, 0), to, 3);
        expect(resolve(s, 3).active).toBe(to);
        expect(poseAge(s, -5)).toBe(0);
        expect(isOneShot(s.base)).toBe(false);
      }
    }
  });
});
