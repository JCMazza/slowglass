/**
 * The paywall right before the payoff, then the ask to write (owner W5; SPEC-033). Answering the ask opens
 * home. The phone's permission prompt comes from AppDeps (composition root). The crisis line is the root layout's, outside every boundary, so it stays under both steps.
 */
import { useRouter } from 'expo-router';
import { PaywallFlow } from '../../src/features/paywall/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function Paywall() {
  const router = useRouter();
  return (
    <PaywallFlow
      onDone={() => {
        router.replace('/');
      }}
    />
  );
}
