/** Stub screen for (chat) (owner W4); replaced when the owning stream lands its first slice. */
import { StubScreen } from '../../src/shared/ui/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function Screen() {
  return <StubScreen title="Pane" owner="W4" />;
}
