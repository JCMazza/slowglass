/** KeyVault over expo-secure-store with the native modules mocked at the Jest boundary (06 §6.2). */
import * as SecureStore from 'expo-secure-store';
import { getRandomBytes } from 'expo-crypto';
import { createSecureStoreKeyVault, KEY_BYTES } from './secure-store-key-vault';

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 5,
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('expo-crypto', () => ({ getRandomBytes: jest.fn() }));

beforeEach(() => {
  jest.mocked(SecureStore.getItemAsync).mockReset();
  jest.mocked(SecureStore.setItemAsync).mockReset().mockResolvedValue(undefined);
  jest.mocked(getRandomBytes).mockReturnValue(new Uint8Array(KEY_BYTES).fill(1));
});

test('SG-STORE-001 creates a 32-byte DEK once, device-only, after-first-unlock, never biometric-bound', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  const res = await createSecureStoreKeyVault().getOrCreate('db.dek');
  expect(res.ok && res.value.length).toBe(KEY_BYTES);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('sg.v1.db.dek', '01'.repeat(KEY_BYTES), {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    requireAuthentication: false,
  });
});

test('SG-STORE-002 returns the stored key without creating a new one', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('ff'.repeat(KEY_BYTES));
  const res = await createSecureStoreKeyVault().getOrCreate('db.dek');
  expect(res.ok && res.value[0]).toBe(0xff);
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});

test('SG-STORE-003 a malformed stored value is KeyInvalidated, never silently replaced', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('not-hex');
  const res = await createSecureStoreKeyVault().getOrCreate('db.dek');
  expect(res.ok ? null : res.error.code).toBe('KeyInvalidated');
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});

test('SG-STORE-004 a locked keychain maps to DeviceLocked', async () => {
  jest.mocked(SecureStore.getItemAsync).mockRejectedValue(new Error('User interaction is not allowed.'));
  const res = await createSecureStoreKeyVault().get('db.dek');
  expect(res.ok ? null : res.error.code).toBe('DeviceLocked');
});

test('SG-STORE-021 an unrecognised key-store failure is never KeyMissing (no "start fresh"), and nothing is created', async () => {
  jest.mocked(SecureStore.getItemAsync).mockRejectedValue(new Error('Could not decrypt the value for key'));
  const res = await createSecureStoreKeyVault().getOrCreate('db.dek');
  expect(res.ok ? null : res.error.code).not.toBe('KeyMissing');
  expect(res.ok ? null : res.error.code).toBe('DeviceLocked');
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});

test('SG-STORE-003 an invalidated Keystore key maps to KeyInvalidated', async () => {
  jest.mocked(SecureStore.getItemAsync).mockRejectedValue(new Error('KeyPermanentlyInvalidatedException'));
  const res = await createSecureStoreKeyVault().get('db.dek');
  expect(res.ok ? null : res.error.code).toBe('KeyInvalidated');
});

test('SG-STORE-027 the dev drill vault uses its own slots and never the real DEK slot', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  await createSecureStoreKeyVault({ prefix: 'sg.drill.' }).getOrCreate('db.dek');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
    'sg.drill.db.dek',
    expect.any(String),
    expect.anything(),
  );
});
