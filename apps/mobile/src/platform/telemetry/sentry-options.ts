/**
 * Sentry JS options (STANDARDS §8.1, privacy spec SG-TEL-002/003). Owner: W6 (seeded by M0).
 * Built here, used only after `improve.diagnostics` is granted: nothing in the app calls Sentry.init
 * before that (SG-TEL-002), and the native layer is held back by plugins/with-sentry-privacy.ts.
 * Native scrubbing (SG-TEL-006) and the sentry-envelope e2e test are W6's, before the DSN is ever set.
 */
import type { ReactNativeOptions } from '@sentry/react-native';

type Event = Parameters<NonNullable<ReactNativeOptions['beforeSend']>>[0];

/** Drops everything that could identify the user or carry their words; keeps exception types + stacks. */
export function scrubEvent(event: Event): Event {
  const rest = { ...event };
  delete rest.user;
  delete rest.request;
  delete rest.extra;
  const values = rest.exception?.values?.map((v) => ({ ...v, value: v.type ?? 'redacted' }));
  return {
    ...rest,
    ...(rest.message === undefined ? {} : { message: 'redacted' }),
    ...(values === undefined ? {} : { exception: { ...rest.exception, values } }),
  };
}

export function sentryOptions(dsn: string): ReactNativeOptions {
  return {
    dsn,
    // `sendDefaultPii` is left at its default (false); it is deprecated in 8.x and RN omits `dataCollection`.
    attachScreenshot: false,
    attachViewHierarchy: false,
    reportAccessibilityIdentifier: false,
    enableLogs: false,
    enableAutoSessionTracking: false,
    beforeBreadcrumb: (b) => {
      if (b.category === 'console') return null;
      const kept = { ...b };
      delete kept.message;
      delete kept.data;
      return kept;
    },
    beforeSend: (e) => scrubEvent(e),
  };
}
