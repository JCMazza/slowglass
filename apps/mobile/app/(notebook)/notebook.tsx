/** The Notebook, read only (owner W4; SPEC-030 SG-MEM-001..003). */
import { Redirect } from 'expo-router';
import { NotebookScreen } from '../../src/features/notebook/index';
import { useOnboardingStatus } from '../../src/features/onboarding/index';
import { NotebookClosed, NotebookOpening } from '../../src/shared/ui/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function Notebook() {
  const s = useOnboardingStatus();
  switch (s.status) {
    case 'loading':
      return <NotebookOpening />;
    case 'failed':
      return <NotebookClosed code={s.code} />;
    case 'needed':
      return <Redirect href="/welcome" />;
    case 'done':
      return <NotebookScreen name={s.name} />;
  }
}
