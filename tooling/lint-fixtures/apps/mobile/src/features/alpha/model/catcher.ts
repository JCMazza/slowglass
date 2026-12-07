// expect: no-restricted-syntax -- try/catch only in boundary files
export function risky(f: () => number): number {
  try {
    return f();
  } catch {
    return 0;
  }
}
