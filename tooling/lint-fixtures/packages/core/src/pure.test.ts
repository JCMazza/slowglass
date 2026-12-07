// expect: none -- tests are exempt from the purity rules
export function boom(): never {
  throw new Error('expected in tests');
}
