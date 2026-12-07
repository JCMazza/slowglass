import { SCUTE_COLOURS } from './palette';
import { DOME, RINGS, SCUTE_COUNT, SEGMENTS, buildScuteGeometry, scuteCentres } from './shell';

const VERTS_PER_SCUTE = RINGS * SEGMENTS + 1;

test('the shell has 13 scutes: 5 vertebral, 4 costal on each side', () => {
  const centres = scuteCentres();
  expect(centres).toHaveLength(SCUTE_COUNT);
  expect(centres.filter((c) => c.x === 0)).toHaveLength(5);
  expect(centres.filter((c) => c.x < 0)).toHaveLength(4);
  expect(centres.filter((c) => c.x > 0)).toHaveLength(4);
});

test('every scute has its own colour', () => {
  expect(SCUTE_COLOURS).toHaveLength(SCUTE_COUNT);
  expect(new Set(SCUTE_COLOURS).size).toBe(SCUTE_COUNT);
  const colour = buildScuteGeometry().getAttribute('color');
  const centreColours = Array.from({ length: SCUTE_COUNT }, (_, i) => {
    const v = i * VERTS_PER_SCUTE;
    return [colour.getX(v), colour.getY(v), colour.getZ(v)].map((n) => n.toFixed(4)).join(',');
  });
  expect(new Set(centreColours).size).toBe(SCUTE_COUNT);
});

test('the merged geometry is one mesh inside the dome footprint, on or above its surface', () => {
  const g = buildScuteGeometry();
  const position = g.getAttribute('position');
  expect(position.count).toBe(SCUTE_COUNT * VERTS_PER_SCUTE);
  expect(g.getIndex()?.count).toBe(SCUTE_COUNT * SEGMENTS * (1 + 2 * (RINGS - 1)) * 3);
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    expect(Number.isFinite(x + y + z)).toBe(true);
    expect(y).toBeGreaterThan(0);
    const r = (x / DOME.x) ** 2 + (y / DOME.y) ** 2 + (z / DOME.z) ** 2;
    expect(r).toBeGreaterThan(0.999);
    expect(r).toBeLessThan(1.35);
  }
});

test('scute faces point outward', () => {
  const g = buildScuteGeometry();
  const position = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  for (let i = 0; i < position.count; i += 1) {
    const dot =
      position.getX(i) * normal.getX(i) +
      position.getY(i) * normal.getY(i) +
      position.getZ(i) * normal.getZ(i);
    expect(dot).toBeGreaterThan(0);
  }
});
