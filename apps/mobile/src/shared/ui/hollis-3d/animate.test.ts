/** Reduce Motion: the still pose never moves with time, and a tap turns his head at once. */
import { createAnimator } from './animate';
import { BODY_Y, buildTortoise } from './model';

test('still: the same rest pose at any time, eyes open, no lift', () => {
  const parts = buildTortoise();
  const animate = createAnimator(parts);
  animate.setStill(true);
  const idle = { x: 0, y: 0, seq: 0 };
  for (const t of [0, 1.3, 7.9, 42]) {
    animate.step(t, 0.016, idle);
    expect(parts.body.position.y).toBeCloseTo(BODY_Y, 6);
    expect(parts.headPivot.rotation.y).toBeCloseTo(0, 6);
    parts.eyes.forEach((eye) => {
      expect(eye.scale.y).toBe(1);
    });
  }
  parts.dispose();
});

test('still: a tap turns the head in one frame and it stays there', () => {
  const parts = buildTortoise();
  const animate = createAnimator(parts);
  animate.setStill(true);
  animate.step(0, 0.016, { x: 0, y: 0, seq: 0 });
  animate.step(1, 0.016, { x: -1, y: 0, seq: 1 });
  const turned = parts.headPivot.rotation.y;
  expect(turned).toBeLessThan(0);
  expect(parts.body.position.y).toBeCloseTo(BODY_Y, 6);
  animate.step(30, 0.016, { x: -1, y: 0, seq: 1 });
  expect(parts.headPivot.rotation.y).toBe(turned);
  parts.dispose();
});

test('moving: he breathes, so the body rises off its rest height', () => {
  const parts = buildTortoise();
  const animate = createAnimator(parts);
  animate.setStill(false);
  animate.step(0.9, 0.016, { x: 0, y: 0, seq: 0 });
  expect(parts.body.position.y).toBeGreaterThan(BODY_Y);
  parts.dispose();
});
