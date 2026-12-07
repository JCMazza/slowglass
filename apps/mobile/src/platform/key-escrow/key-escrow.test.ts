/** KeyEscrow adapters with a fake native module (SPEC-016 lite). The real module runs in the escrow drill. */
import {
  createKeyEscrow,
  createLabelledEscrow,
  mapEscrowError,
  NONE_ESCROW,
  type KeyEscrowNative,
} from './key-escrow';
import { isKeyEscrowNative } from './native';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn(() => null) }));

function fakeNative(e2e: unknown = true) {
  const slots = new Map<string, string>();
  const calls: { label: string; cloud: boolean }[] = [];
  const native: KeyEscrowNative = {
    isEndToEndEncryptionAvailable: jest.fn(async () => e2e),
    store: jest.fn(async (label: string, hex: string, cloud: boolean) => {
      calls.push({ label, cloud });
      slots.set(label, hex);
      return null;
    }),
    retrieve: jest.fn(async (label: string) => slots.get(label) ?? null),
    remove: jest.fn(async (label: string) => slots.delete(label)),
  };
  return { native, slots, calls };
}

const BK = new Uint8Array(32).fill(0xab);

test('SG-BACKUP-001 round trip: store, retrieve, destroy the backup key in the bk slot, with cloud backup on', async () => {
  const { native, calls } = fakeNative();
  const escrow = createKeyEscrow(native, 'android');
  expect(escrow.kind).toBe('block-store');
  expect(await escrow.store(BK)).toEqual({ ok: true, value: undefined });
  expect(calls).toEqual([{ label: 'bk', cloud: true }]);
  const back = await escrow.retrieve();
  expect(back.ok && Array.from(back.value ?? [])).toEqual(Array.from(BK));
  await escrow.destroy();
  expect(await escrow.retrieve()).toEqual({ ok: true, value: null });
});

test('SG-BACKUP-002 SPEC-016/P1 never stores when escrow is not end-to-end encrypted', async () => {
  const { native } = fakeNative(false);
  const res = await createKeyEscrow(native, 'android').store(BK);
  expect(res.ok ? null : res.error).toMatchObject({ kind: 'platform', code: 'NotSupported' });
  expect(native.store).not.toHaveBeenCalled();
});

test('SG-BACKUP-002 a malformed E2E answer is treated as "no", never as "yes"', async () => {
  const { native } = fakeNative('yes');
  const res = await createKeyEscrow(native, 'ios').store(BK);
  expect(res.ok).toBe(false);
  expect(native.store).not.toHaveBeenCalled();
});

test('SG-BACKUP-003 a wrong-length key is refused before the native call', async () => {
  const { native } = fakeNative();
  const res = await createKeyEscrow(native, 'ios').store(new Uint8Array(16));
  expect(res.ok ? null : res.error.code).toBe('KeyInvalidated');
  expect(native.store).not.toHaveBeenCalled();
});

test('SG-BACKUP-004 native answers are validated: junk is an error, never a key', async () => {
  const { native, slots } = fakeNative();
  slots.set('bk', 'zz');
  expect((await createKeyEscrow(native, 'android').retrieve()).ok).toBe(false);
  slots.set('bk', 'ab'.repeat(16));
  const short = await createKeyEscrow(native, 'android').retrieve();
  expect(short.ok ? null : short.error.code).toBe('KeyInvalidated');
});

test('SG-BACKUP-005 error mapping keeps only the class of failure; unknown failures are never KeyMissing', () => {
  expect(mapEscrowError({ code: 'ERR_ESCROW_UNAVAILABLE' })).toMatchObject({
    kind: 'platform',
    code: 'NotSupported',
  });
  expect(mapEscrowError({ code: 'ERR_ESCROW_INPUT' })).toMatchObject({ code: 'KeyInvalidated' });
  expect(mapEscrowError(new Error('boom'))).toMatchObject({ kind: 'storage', code: 'DeviceLocked' });
});

test('SG-BACKUP-005 a rejected native call becomes an error value', async () => {
  const { native } = fakeNative();
  jest.mocked(native.retrieve).mockRejectedValue(Object.assign(new Error('x'), { code: 'ERR_ESCROW_IO' }));
  const res = await createLabelledEscrow(native).retrieve('bk');
  expect(res.ok ? null : res.error.code).toBe('DeviceLocked');
});

test('SG-BACKUP-006 the drill can do a local-only round trip without E2E; the port never can', async () => {
  const { native, calls } = fakeNative(false);
  const res = await createLabelledEscrow(native).store('drill', BK, { localOnly: true });
  expect(res.ok).toBe(true);
  expect(calls).toEqual([{ label: 'drill', cloud: false }]);
});

test('SG-BACKUP-007 without the native module the none adapter stores nothing and finds nothing', async () => {
  const escrow = createKeyEscrow(null, 'android');
  expect(escrow).toBe(NONE_ESCROW);
  expect(await escrow.isE2EAvailable()).toEqual({ ok: true, value: false });
  expect((await escrow.store(BK)).ok).toBe(false);
  expect(await escrow.retrieve()).toEqual({ ok: true, value: null });
});

test('isKeyEscrowNative checks every function', () => {
  expect(isKeyEscrowNative(fakeNative().native)).toBe(true);
  expect(isKeyEscrowNative({ store: () => null })).toBe(false);
  expect(isKeyEscrowNative(null)).toBe(false);
});
