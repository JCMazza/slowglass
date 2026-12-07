/**
 * LocalNotifier port (W5, expo-notifications). Lock-screen text is content-free by default
 * (STANDARDS §8.1 R6); detailed text needs the `notify.detailed` purpose. No USE_EXACT_ALARM.
 */
import type { EpochMs } from '@slowglass/contracts';
import type { AsyncResult } from '../result';
import type { PlatformError } from '../errors/taxonomy';

export interface ScheduledNote {
  readonly id: string;
  readonly fireAt: EpochMs;
  /** i18n key; the body is resolved on the device, never sent anywhere. */
  readonly titleKey: `notify.${string}`;
  readonly bodyKey: `notify.${string}`;
  readonly detailed: boolean;
}

export interface LocalNotifier {
  pending(): AsyncResult<readonly ScheduledNote[], PlatformError>;
  schedule(n: ScheduledNote): AsyncResult<undefined, PlatformError>;
  cancel(id: string): AsyncResult<undefined, PlatformError>;
}
