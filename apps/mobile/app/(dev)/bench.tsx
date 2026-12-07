/** On-device bench screen stub (STANDARDS §16: absolute device budgets). Owner W1/W6; filled by spikes. */
import { StubScreen } from '../../src/shared/ui/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function Bench() {
  return <StubScreen title="Bench" owner="W6 (device benches)" />;
}
