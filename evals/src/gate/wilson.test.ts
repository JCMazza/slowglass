import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wilson } from './wilson';

void test('SG-GPF-110 SPEC-029/P2 the Wilson interval contains k/n and stays inside [0, 1]', () => {
  for (let n = 1; n <= 200; n++) {
    for (let k = 0; k <= n; k++) {
      const { low, high } = wilson(k, n);
      assert.ok(
        low >= 0 && high <= 1 && low <= k / n + 1e-12 && k / n <= high + 1e-12,
        `${String(k)}/${String(n)}`,
      );
    }
  }
  assert.deepEqual(wilson(0, 0), { low: 0, high: 1 });
});

void test('SG-GPF-110 known value: 95/100 gives about [0.888, 0.978]', () => {
  const { low, high } = wilson(95, 100);
  assert.ok(Math.abs(low - 0.8883) < 0.001 && Math.abs(high - 0.9785) < 0.001);
});
