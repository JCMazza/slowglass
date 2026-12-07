/** The escrow drill must never write or delete the real `bk` slot (SPEC-016 lite SG-BACKUP-006). */
import type { KeyEscrowNative } from './key-escrow';
import { portGate, runEscrowDrill } from './dev-drill';
import { loadKeyEscrowNative } from './native';

jest.mock('expo-crypto', () => ({ getRandomBytes: (n: number) => new Uint8Array(n).fill(7) }));
jest.mock('./native', () => ({ loadKeyEscrowNative: jest.fn() }));

const REAL_BK = 'ab'.repeat(32);

function deviceWithRealBk(e2e: boolean) {
  const slots = new Map<string, string>([['bk', REAL_BK]]);
  const touched: string[] = [];
  const native: KeyEscrowNative = {
    isEndToEndEncryptionAvailable: jest.fn(async () => e2e),
    store: jest.fn(async (label: string, hex: string) => {
      touched.push(`store:${label}`);
      slots.set(label, hex);
      return null;
    }),
    retrieve: jest.fn(async (label: string) => slots.get(label) ?? null),
    remove: jest.fn(async (label: string) => {
      touched.push(`remove:${label}`);
      return slots.delete(label);
    }),
  };
  return { native, slots, touched };
}

test.each([true, false])(
  'SG-BACKUP-006 the drill leaves an escrowed backup key untouched (E2E %s) and cleans its own slot',
  async (e2e) => {
    const { native, slots, touched } = deviceWithRealBk(e2e);
    jest.mocked(loadKeyEscrowNative).mockReturnValue(native);
    const report = await runEscrowDrill('android');
    expect(report.pass).toBe(true);
    expect(slots.get('bk')).toBe(REAL_BK);
    expect(slots.has('drill')).toBe(false);
    expect(touched.filter((t) => t.endsWith(':bk'))).toEqual([]);
  },
);

test('SG-BACKUP-002 the port gate fails the drill when the port would store without E2E', async () => {
  const { native } = deviceWithRealBk(true);
  expect((await portGate(native, 'android', false)).pass).toBe(false);
  expect((await portGate(native, 'android', true)).pass).toBe(true);
  expect(native.store).not.toHaveBeenCalled();
});

test('SG-BACKUP-007 the drill reports a binary without the native module', async () => {
  jest.mocked(loadKeyEscrowNative).mockReturnValue(null);
  expect((await runEscrowDrill('ios')).pass).toBe(false);
});
