// expect: none -- adapters are boundary files: they may catch
export function open(f: () => number): number {
  try {
    return f();
  } catch {
    return -1;
  }
}
