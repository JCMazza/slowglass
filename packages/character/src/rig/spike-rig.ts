/**
 * Placeholder Hollis rig for the W1-S1 spike (SPEC-021 §15 Wave 1). Fifteen of the twenty SPEC-021 bones
 * (design.md §3), in file order so every parent index is lower than its child's. Rest poses are in rig space:
 * points of a ~300 pt wide 3/4 figure facing right, origin at the body pivot, y down. Parts are flat
 * placeholder shapes until the Blender part renders exist (no AI pixels; SPEC-021 design §1).
 */

export const BONES = [
  'root',
  'body',
  'neck_0',
  'neck_1',
  'neck_2',
  'head',
  'jaw',
  'eye',
  'lid_upper',
  'lid_lower',
  'leg_front_near',
  'leg_front_far',
  'leg_back_near',
  'leg_back_far',
  'tail',
] as const;
export type BoneName = (typeof BONES)[number];

/** Bone index by name, for the view and the evaluator. */
export const B = {
  root: 0,
  body: 1,
  neck0: 2,
  neck1: 3,
  neck2: 4,
  head: 5,
  jaw: 6,
  eye: 7,
  lidUpper: 8,
  lidLower: 9,
  legFrontNear: 10,
  legFrontFar: 11,
  legBackNear: 12,
  legBackFar: 13,
  tail: 14,
} as const satisfies Readonly<Record<string, number>>;

export interface BoneDef {
  readonly name: BoneName;
  readonly parent: number;
  /** [tx, ty, rotation, sx, sy] relative to the parent. */
  readonly rest: readonly [number, number, number, number, number];
}

export const SPIKE_RIG: readonly BoneDef[] = [
  { name: 'root', parent: -1, rest: [0, 0, 0, 1, 1] },
  { name: 'body', parent: B.root, rest: [0, 0, 0, 1, 1] },
  { name: 'neck_0', parent: B.body, rest: [88, -18, -0.12, 1, 1] },
  { name: 'neck_1', parent: B.neck0, rest: [18, 0, -0.08, 1, 1] },
  { name: 'neck_2', parent: B.neck1, rest: [18, 0, -0.06, 1, 1] },
  { name: 'head', parent: B.neck2, rest: [22, -4, 0.22, 1, 1] },
  { name: 'jaw', parent: B.head, rest: [14, 10, 0, 1, 1] },
  { name: 'eye', parent: B.head, rest: [10, -6, 0, 1, 1] },
  { name: 'lid_upper', parent: B.head, rest: [10, -15, 0, 1, 0.12] },
  { name: 'lid_lower', parent: B.head, rest: [10, 3, 0, 1, 1] },
  { name: 'leg_front_near', parent: B.body, rest: [62, 18, 0.1, 1, 1] },
  { name: 'leg_front_far', parent: B.body, rest: [38, 12, -0.05, 1, 1] },
  { name: 'leg_back_near', parent: B.body, rest: [-64, 18, -0.1, 1, 1] },
  { name: 'leg_back_far', parent: B.body, rest: [-40, 12, 0.05, 1, 1] },
  { name: 'tail', parent: B.body, rest: [-104, 2, 0.3, 1, 1] },
];

/** Eye geometry the evaluator and view share (rig units). */
export const EYE = { radius: 9, pupil: 4.5, lidHeight: 18 } as const;
