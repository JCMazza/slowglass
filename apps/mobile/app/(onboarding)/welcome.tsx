/**
 * The Door and the first visit (owner W4; SPEC-030 SG-ONBOARD-001..010, SPEC-031). Finishing Meet Hollis hands
 * over to the paywall (SG-ONBOARD-016), which comes right before the payoff.
 */
import { useRouter } from 'expo-router';
import { OnboardingFlow } from '../../src/features/onboarding/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function Welcome() {
  const router = useRouter();
  return (
    <OnboardingFlow
      onDone={() => {
        router.replace('/paywall');
      }}
    />
  );
}
