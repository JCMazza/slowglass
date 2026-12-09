import { initialPoseState, transition, type Pose, type PoseState } from './pose-machine';
import { CH, CHANNEL_COUNT, TUNING, blink, createPoseTargets, envelope, glance } from './pose-targets';
import { createSpringBank } from './spring';

const at = (pose: Pose, t: number) => {
  const targets = createPoseTargets();
  targets.write(initialPoseState(pose, 0), t, 1);
  return targets.out;
};
const ch = (out: Float32Array, c: number) => out[c] ?? Number.NaN;

describe('pose targets (SPEC-036 §6.4)', () => {
  test('one spring per channel, and every channel is written and finite (SPEC-036/P2)', () => {
    expect(TUNING).toHaveLength(CHANNEL_COUNT);
    expect(Object.keys(CH)).toHaveLength(CHANNEL_COUNT);
    for (const pose of ['idle', 'wave', 'happy', 'listening', 'writing', 'sitting', 'sleepy'] as const) {
      for (let t = 0; t < 12; t += 0.37) expect(at(pose, t).every(Number.isFinite)).toBe(true);
    }
  });

  test('sitting half-closes the eyes and sleepy nearly shuts them [SG-RIG-306]', () => {
    expect(ch(at('idle', 2), CH.lidUpper)).toBeLessThan(0.2);
    expect(ch(at('sitting', 2), CH.lidUpper)).toBeGreaterThan(0.45);
    expect(ch(at('sitting', 2), CH.lidUpper)).toBeLessThan(0.7);
    for (let t = 0; t < 14; t += 0.5) expect(ch(at('sleepy', t), CH.lidUpper)).toBeGreaterThan(0.8);
  });

  test('sitting and sleepy breathe slower than idle', () => {
    const idle = ch(at('idle', 2), CH.breathRate);
    expect(ch(at('sitting', 2), CH.breathRate)).toBeLessThan(idle);
    expect(ch(at('sleepy', 2), CH.breathRate)).toBeLessThan(ch(at('sitting', 2), CH.breathRate));
  });

  test('wave raises the paw mid-wave and puts it down by the end', () => {
    expect(ch(at('wave', 1.2), CH.armRaise)).toBeGreaterThan(0.9);
    expect(ch(at('wave', 2.59), CH.armRaise)).toBeLessThan(0.05);
  });

  test('happy tilts his head and smiles with his eyes, and never lifts him (no bounce) [SG-RIG-307]', () => {
    const mid = at('happy', 1.4);
    expect(Math.abs(ch(mid, CH.headRoll))).toBeGreaterThan(0.15);
    expect(ch(mid, CH.lidUpper)).toBeGreaterThan(0.7);
    expect(ch(mid, CH.lidLower)).toBeGreaterThan(0.4);
    // No channel moves him up: the body's only vertical motion is breathing.
    expect(Object.keys(CH)).not.toContain('lift');
  });

  test('writing brings out the notebook and pen; nothing else does', () => {
    expect(ch(at('writing', 1), CH.props)).toBe(1);
    for (const pose of ['idle', 'wave', 'happy', 'listening', 'sitting', 'sleepy'] as const) {
      expect(ch(at(pose, 1), CH.props)).toBe(0);
    }
  });

  test('listening leans in and faces you', () => {
    const out = at('listening', 1);
    expect(ch(out, CH.reach)).toBeGreaterThan(0.5);
    expect(ch(out, CH.headYaw)).toBe(0);
  });

  test('a tap turns him toward it; when sleepy it only stirs him [SG-RIG-304] [SG-RIG-305]', () => {
    const tapped = (s: PoseState) => {
      const targets = createPoseTargets();
      targets.write(transition(s, { kind: 'tap', x: 1, y: 0, at: 1 }), 1.5, 1);
      return targets.out;
    };
    expect(ch(tapped(initialPoseState('idle')), CH.headYaw)).toBeGreaterThan(0.5);
    const sleepy = tapped(initialPoseState('sleepy'));
    expect(ch(sleepy, CH.headYaw)).toBe(0);
    expect(ch(sleepy, CH.lidUpper)).toBeLessThan(ch(at('sleepy', 1.5), CH.lidUpper));
  });

  test('reduce motion shrinks the idle look-around [SG-RIG-310]', () => {
    const targets = createPoseTargets();
    const t = 4; // a glance off to the side
    targets.write(initialPoseState('idle'), t, 1);
    const full = Math.abs(ch(targets.out, CH.headYaw));
    targets.write(initialPoseState('idle'), t, 0.35);
    expect(Math.abs(ch(targets.out, CH.headYaw))).toBeCloseTo(full * 0.35);
  });

  test('write resolves a finished one-shot back to its base', () => {
    const targets = createPoseTargets();
    const s = transition(initialPoseState('sitting'), { kind: 'pose', pose: 'wave', at: 0 });
    expect(targets.write(s, 10, 1).active).toBe('sitting');
  });

  test('envelope, glance and blink stay in range', () => {
    for (let t = -1; t < 40; t += 0.05) {
      expect(envelope(t, 2.6)).toBeGreaterThanOrEqual(0);
      expect(envelope(t, 2.6)).toBeLessThanOrEqual(1);
      expect(blink(t)).toBeGreaterThanOrEqual(0);
      expect(blink(t)).toBeLessThanOrEqual(1);
      expect(Math.abs(glance(t)[0])).toBeLessThan(0.5);
    }
  });

  test('springs carry a pose change over without a jump and settle on the target [SG-RIG-302]', () => {
    const bank = createSpringBank(TUNING);
    bank.target.set(at('idle', 1));
    bank.snap();
    bank.target.set(at('sleepy', 1));
    const before = bank.value[CH.lidUpper] ?? 0;
    bank.step(1 / 60);
    expect(Math.abs((bank.value[CH.lidUpper] ?? 0) - before)).toBeLessThan(0.1);
    for (let i = 0; i < 600; i += 1) bank.step(1 / 60);
    expect(bank.value[CH.lidUpper]).toBeCloseTo(ch(at('sleepy', 1), CH.lidUpper), 3);
  });
});
