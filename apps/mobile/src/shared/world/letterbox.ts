/**
 * A small tomato letterbox on a post by the path. When a letter arrives its marigold flag swings up and the
 * envelope slides out of the slot, both on a spring; when it is collected they go back.
 * @complexity update: time O(1), no allocation.
 */
import { BoxGeometry, CylinderGeometry, Group, SphereGeometry } from 'three';
import { type Kit, merge } from './scene-kit';
import { createSpringBank } from './spring';
import { P } from './world-palette';

export interface Letterbox {
  readonly group: Group;
  readonly setLetter: (waiting: boolean) => void;
  readonly update: (dt: number) => void;
}

function buildBox(kit: Kit) {
  return kit.mesh(
    merge([
      { geometry: new BoxGeometry(0.14, 1.1, 0.14), colour: P.woodDeep, place: { at: [0, 0.55, 0] } },
      { geometry: new BoxGeometry(0.5, 0.42, 0.72), colour: P.tomato, place: { at: [0, 1.3, 0] } },
      {
        geometry: new CylinderGeometry(0.25, 0.25, 0.72, 16, 1, false, 0, Math.PI),
        colour: P.tomato,
        place: { at: [0, 1.51, 0], rot: [Math.PI / 2, Math.PI / 2, 0] },
      },
      { geometry: new BoxGeometry(0.3, 0.035, 0.02), colour: P.ink, place: { at: [0, 1.42, 0.365] } },
      { geometry: new SphereGeometry(0.035, 8, 6), colour: P.marigold, place: { at: [0, 1.22, 0.37] } },
    ]),
    kit.painted(),
  );
}

export function buildLetterbox(kit: Kit): Letterbox {
  const group = new Group();
  group.position.set(3.85, 0, 3.15);
  group.rotation.y = -0.5;
  const box = buildBox(kit);
  const flag = new Group();
  flag.position.set(0.27, 1.25, -0.15);
  flag.add(
    kit.mesh(
      merge([
        { geometry: new BoxGeometry(0.03, 0.04, 0.42), colour: P.marigold, place: { at: [0, 0, 0.18] } },
        { geometry: new BoxGeometry(0.03, 0.2, 0.16), colour: P.marigold, place: { at: [0, 0.1, 0.33] } },
      ]),
      kit.painted(),
    ),
  );
  const letter = kit.mesh(
    merge([
      { geometry: new BoxGeometry(0.34, 0.22, 0.015), colour: P.chalk },
      { geometry: new BoxGeometry(0.07, 0.07, 0.02), colour: P.fig, place: { at: [0.1, 0.05, 0.005] } },
    ]),
    kit.painted(),
  );
  group.add(box, flag, letter);

  // Channel 0: the flag; channel 1: the envelope. A little overshoot so the flag lands with a nod.
  const springs = createSpringBank([
    { omega: 9, zeta: 0.45 },
    { omega: 7, zeta: 0.7 },
  ]);
  const apply = () => {
    const up = springs.value[0] ?? 0;
    const out = springs.value[1] ?? 0;
    flag.rotation.set(-up * (Math.PI / 2), 0, 0);
    letter.position.set(0, 1.42 + out * 0.08, 0.3 + out * 0.12);
    letter.rotation.set(-0.25 * out, 0, 0.12 * out);
    letter.visible = out > 0.03;
  };
  apply();
  return {
    group,
    setLetter: (waiting) => {
      springs.target.fill(waiting ? 1 : 0);
    },
    update: (dt) => {
      springs.step(dt);
      apply();
    },
  };
}
