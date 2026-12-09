import { partOfDay } from '../../features/home/model/greeting';
import { FOV_DEG, createCameraRig, fitDistance } from './camera-rig';
import { createSpringBank } from './spring';
import { LIGHTING, TIMES_OF_DAY, hexToRgb, mixLighting, smoothstep, timeOfDayForHour } from './time-of-day';

describe('time of day (SPEC-036 §6.4)', () => {
  test('hour edges: 05–11 morning, 12–16 afternoon, 17–21 evening, otherwise night [SG-RIG-308]', () => {
    const expected = [
      [0, 'night'],
      [4, 'night'],
      [5, 'morning'],
      [11, 'morning'],
      [12, 'afternoon'],
      [16, 'afternoon'],
      [17, 'evening'],
      [21, 'evening'],
      [22, 'night'],
      [23, 'night'],
    ] as const;
    for (const [hour, tod] of expected) expect(timeOfDayForHour(hour)).toBe(tod);
  });

  test('matches the home greeting for every hour, and wraps out-of-range hours (SPEC-036/P3)', () => {
    for (let h = 0; h < 24; h += 1) expect(timeOfDayForHour(h)).toBe(partOfDay(h));
    expect(timeOfDayForHour(24)).toBe('night');
    expect(timeOfDayForHour(-1)).toBe('night');
    expect(timeOfDayForHour(29)).toBe('morning');
  });

  test('the lamp is on at night and off in daylight; night is Lamplight navy', () => {
    expect(LIGHTING.morning.lamp).toBe(0);
    expect(LIGHTING.afternoon.lamp).toBe(0);
    expect(LIGHTING.night.lamp).toBeGreaterThan(LIGHTING.evening.lamp);
    expect(LIGHTING.night.skyHorizon).toEqual(hexToRgb('#10263A'));
  });

  test('blends are exact at the ends and stay between them [SG-RIG-309] (SPEC-036/P4)', () => {
    for (const a of TIMES_OF_DAY) {
      for (const b of TIMES_OF_DAY) {
        expect(mixLighting(LIGHTING[a], LIGHTING[b], 0)).toEqual(LIGHTING[a]);
        expect(mixLighting(LIGHTING[a], LIGHTING[b], 1)).toEqual(LIGHTING[b]);
        const mid = mixLighting(LIGHTING[a], LIGHTING[b], 0.5).sunIntensity;
        const lo = Math.min(LIGHTING[a].sunIntensity, LIGHTING[b].sunIntensity);
        const hi = Math.max(LIGHTING[a].sunIntensity, LIGHTING[b].sunIntensity);
        expect(mid).toBeGreaterThanOrEqual(lo);
        expect(mid).toBeLessThanOrEqual(hi);
      }
    }
    expect(mixLighting(LIGHTING.morning, LIGHTING.night, 7)).toEqual(LIGHTING.night);
  });

  test('smoothstep eases in and out', () => {
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(2)).toBe(1);
  });
});

describe('camera rig', () => {
  test('a narrower canvas moves the camera back so nothing is cropped', () => {
    expect(fitDistance(2, 1.5, 0.5)).toBeGreaterThan(fitDistance(2, 1.5, 1));
    const tan = Math.tan((FOV_DEG * Math.PI) / 360);
    expect(fitDistance(2, 1.5, 0.5) * tan * 0.5).toBeCloseTo(2);
  });

  test('drifts slowly with motion on and holds still with reduce motion [SG-RIG-310]', () => {
    const rig = createCameraRig();
    rig.setMotion(0);
    const a = [...rig.pose('hollis', 0.6, 0).position];
    const b = [...rig.pose('hollis', 0.6, 13).position];
    expect(b).toEqual(a);
    rig.setMotion(1);
    const c = [...rig.pose('hollis', 0.6, 13).position];
    expect(c).not.toEqual(a);
    expect(Math.hypot(c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!)).toBeLessThan(1.2);
  });
});

describe('spring bank', () => {
  test('is frame-rate independent within a small tolerance and clamps huge frames', () => {
    const run = (dt: number) => {
      const bank = createSpringBank([{ omega: 8, zeta: 0.7 }]);
      bank.target[0] = 1;
      for (let t = 0; t < 0.5; t += dt) bank.step(dt);
      return bank.value[0] ?? 0;
    };
    expect(run(1 / 30)).toBeCloseTo(run(1 / 120), 1);
    const bank = createSpringBank([{ omega: 8, zeta: 1 }]);
    bank.target[0] = 1;
    bank.step(30);
    expect(bank.value[0]).toBeLessThan(1);
  });
});
