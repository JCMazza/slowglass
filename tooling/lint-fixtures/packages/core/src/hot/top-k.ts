// expect: none -- hot kernels take preallocated outputs, mutate typed arrays and use `!`
/**
 * @complexity time O(n log k) space O(1)
 * @bounds n <= 150, k <= 8
 */
export function topK(
  scores: Float64Array,
  ids: Int32Array,
  n: number,
  k: number,
  outScores: Float64Array,
  outIds: Int32Array,
): void {
  let filled = 0;
  for (let i = 0; i < n && filled < k; i++) {
    outScores[filled] = scores[i]!;
    outIds[filled] = ids[i]!;
    filled++;
  }
}
