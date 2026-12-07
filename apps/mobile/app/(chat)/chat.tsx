/**
 * The Pane (owner W4; SPEC-030 SG-CHAT-001..006). Reachable only after onboarding, so a blocked age gate never
 * reaches a cloud call (SG-AGE-009). A store that will not open shows the closed notebook, not a crash.
 */
import { Redirect } from 'expo-router';
import { PaneScreen } from '../../src/features/chat/index';
import { currentNotices, ONBOARDING_CONFIG, useOnboardingStatus } from '../../src/features/onboarding/index';
import { NotebookClosed, NotebookOpening } from '../../src/shared/ui/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

const RECIPIENT = ONBOARDING_CONFIG.recipients[0]?.recipient.legalName ?? '';
/** What a stored cloud consent must match before a letter may leave the phone (SPEC-030 SG-CHAT-007). */
const CLOUD_NOTICES = currentNotices(ONBOARDING_CONFIG);

export default function Chat() {
  const s = useOnboardingStatus();
  switch (s.status) {
    case 'loading':
      return <NotebookOpening />;
    case 'failed':
      return <NotebookClosed code={s.code} />;
    case 'needed':
      return <Redirect href="/welcome" />;
    case 'done':
      return <PaneScreen name={s.name} recipient={RECIPIENT} cloudNotices={CLOUD_NOTICES} />;
  }
}
