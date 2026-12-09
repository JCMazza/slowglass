/**
 * Device adapter for `notifications` (owner W5). Vendor SDKs are imported only inside this folder.
 * `requestNotifyPermission` backs the write ask (SPEC-033 SG-NOTIFY-002): Android 13+ shows the permission
 * prompt only once a channel exists, so the `letters` channel is created first. Lock-screen text stays
 * content-free (STANDARDS §8.1 R6): the channel hides note text on the lock screen. This adapter schedules
 * nothing; the LocalNotifier port comes later. Wired by the composition root as `AppDeps.askNotifyPermission`.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { err, ok, type AsyncResult, type PlatformError } from '@slowglass/core';
import { t } from '../../shared/i18n/index';

export const CAPABILITY = 'notifications' as const;

export type NotifyPermission = 'granted' | 'refused';

/** Asks the phone once; `refused` covers "Don't allow" and a prompt the phone no longer shows. */
export async function requestNotifyPermission(): AsyncResult<NotifyPermission, PlatformError> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('letters', {
        name: t('write.channel'),
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    }
    const r = await Notifications.requestPermissionsAsync();
    return ok(r.granted ? 'granted' : 'refused');
  } catch (cause: unknown) {
    return err({ kind: 'platform', code: 'NativeModuleMissing', cause });
  }
}
