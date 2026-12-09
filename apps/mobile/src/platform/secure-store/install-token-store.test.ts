/**
 * The install token's secure-store slot with the native module mocked at the Jest boundary (SPEC-006
 * SG-LIMIT-034, SG-LIMIT-043). The fake token is built at runtime; nothing here looks like a secret.
 */
import * as SecureStore from 'expo-secure-store';
import * as z from 'zod';
import { createSecureInstallTokenStore, INSTALL_TOKEN_SLOT } from './install-token-store';

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 5,
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

/** The shape platform/attest stores (its schema is passed in by the composition root). */
const Record = z.strictObject({
  v: z.literal(1),
  installId: z.string().regex(/^[0-9a-f]{64}$/),
  token: z.string().min(1),
  tier: z.enum(['probation', 'free', 'member']),
  receivedAt: z.int().nonnegative(),
  ttlMs: z.int().positive(),
});
const RECORD: z.infer<typeof Record> = {
  v: 1,
  installId: 'ab'.repeat(32),
  token: ['fake', 'install', 'token'].join('-'),
  tier: 'probation',
  receivedAt: 1_765_000_000_000,
  ttlMs: 86_400_000,
};
const OPTIONS = { keychainAccessible: 5, requireAuthentication: false };

beforeEach(() => {
  jest.mocked(SecureStore.getItemAsync).mockReset();
  jest.mocked(SecureStore.setItemAsync).mockReset().mockResolvedValue(undefined);
  jest.mocked(SecureStore.deleteItemAsync).mockReset().mockResolvedValue(undefined);
});

test('SG-LIMIT-043 saves one JSON record in its own slot: this device only, readable after first unlock, never biometric-bound', async () => {
  const saved = await createSecureInstallTokenStore(Record).save(RECORD);
  expect(saved.ok).toBe(true);
  expect(INSTALL_TOKEN_SLOT).toBe('sg.v1.install-token');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(INSTALL_TOKEN_SLOT, JSON.stringify(RECORD), OPTIONS);
});

test('SG-LIMIT-043 loads what it saved', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(JSON.stringify(RECORD));
  const loaded = await createSecureInstallTokenStore(Record).load();
  expect(loaded).toEqual({ ok: true, value: RECORD });
  expect(SecureStore.getItemAsync).toHaveBeenCalledWith(INSTALL_TOKEN_SLOT, OPTIONS);
});

test('SG-LIMIT-043 an empty slot is no token', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  expect(await createSecureInstallTokenStore(Record).load()).toEqual({ ok: true, value: null });
});

test.each([
  ['not JSON', '{oops'],
  ['another shape', JSON.stringify({ v: 2, token: 'x' })],
  ['an extra field', JSON.stringify({ ...RECORD, email: 'someone@example.test' })],
])(
  'SG-LIMIT-043 a stored value that is %s is no token (the device registers again), never an error',
  async (_name, raw) => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue(raw);
    expect(await createSecureInstallTokenStore(Record).load()).toEqual({ ok: true, value: null });
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  },
);

test('SG-LIMIT-037 a locked keychain is a typed storage error, never a throw', async () => {
  jest.mocked(SecureStore.getItemAsync).mockRejectedValue(new Error('User interaction is not allowed.'));
  const loaded = await createSecureInstallTokenStore(Record).load();
  expect(loaded.ok ? null : [loaded.error.kind, loaded.error.code]).toEqual(['storage', 'DeviceLocked']);
});

test('SG-LIMIT-037 a failed write is a typed storage error, never a throw', async () => {
  jest.mocked(SecureStore.setItemAsync).mockRejectedValue(new Error('keystore went away'));
  const saved = await createSecureInstallTokenStore(Record).save(RECORD);
  expect(saved.ok ? null : saved.error.kind).toBe('storage');
});

test('SG-LIMIT-043 clear removes the slot', async () => {
  const cleared = await createSecureInstallTokenStore(Record).clear();
  expect(cleared.ok).toBe(true);
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(INSTALL_TOKEN_SLOT, OPTIONS);
});
