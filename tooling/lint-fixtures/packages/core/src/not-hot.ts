// expect: max-params, functional/no-let, functional/no-throw-statements -- purity outside hot paths
export function sum4(a: number, b: number, c: number, d: number): number {
  let total = a + b;
  total += c + d;
  if (total < 0) throw new RangeError('negative');
  return total;
}
