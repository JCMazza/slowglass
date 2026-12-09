/** SPEC-033 SG-NOTIFY-002: the expo-notifications adapter behind AppDeps.askNotifyPermission. */
import * as Notifications from 'expo-notifications';
import { requestNotifyPermission } from './index';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  AndroidNotificationVisibility: { PRIVATE: 0 },
  setNotificationChannelAsync: jest.fn(async () => null),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));

test('SG-NOTIFY-002: creates the private letters channel before asking, then reports the answer', async () => {
  expect(await requestNotifyPermission()).toEqual({ ok: true, value: 'granted' });
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
    'letters',
    expect.objectContaining({ name: 'Notes from Hollis', lockscreenVisibility: 0 }),
  );
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
  expect(await requestNotifyPermission()).toEqual({ ok: true, value: 'refused' });
});

test('SG-NOTIFY-002: a thrown native call becomes a platform error, not a crash', async () => {
  jest.mocked(Notifications.requestPermissionsAsync).mockRejectedValueOnce(new Error('no module'));
  const r = await requestNotifyPermission();
  expect(r).toMatchObject({ ok: false, error: { kind: 'platform', code: 'NativeModuleMissing' } });
});
