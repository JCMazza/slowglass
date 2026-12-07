/** Sentry option defaults (privacy spec SG-TEL-003). No Sentry call is made here. */
import { scrubEvent, sentryOptions } from './sentry-options';

test('SG-TEL-003 no default PII, screenshots, view hierarchy, logs or session tracking', () => {
  const opts = sentryOptions('https://k@example.invalid/1');
  expect(opts).not.toHaveProperty('sendDefaultPii', true);
  expect(opts).toMatchObject({
    attachScreenshot: false,
    attachViewHierarchy: false,
    reportAccessibilityIdentifier: false,
    enableLogs: false,
    enableAutoSessionTracking: false,
  });
});

test('SG-TEL-003 scrubEvent drops user, request, extra and every free-text message', () => {
  const out = scrubEvent({
    type: undefined,
    user: { id: 'install-1' },
    request: { url: 'https://x' },
    extra: { note: 'my dose' },
    message: 'I feel sick',
    exception: { values: [{ type: 'TypeError', value: 'cannot read my dose' }] },
  });
  expect(out).toEqual({
    type: undefined,
    message: 'redacted',
    exception: { values: [{ type: 'TypeError', value: 'TypeError' }] },
  });
});

test('console breadcrumbs are dropped and others lose message and data', () => {
  const { beforeBreadcrumb } = sentryOptions('d');
  expect(beforeBreadcrumb?.({ category: 'console', message: 'x' }, undefined)).toBeNull();
  expect(
    beforeBreadcrumb?.({ category: 'navigation', message: 'x', data: { to: '/chat' } }, undefined),
  ).toEqual({
    category: 'navigation',
  });
});
