/**
 * The Door and the first visit (owner W4; SPEC-030 SG-ONBOARD-001..009). Finishing opens the Pane on top of the
 * home, so Back from the first letter lands with Hollis rather than leaving the app.
 */
import { useRouter } from 'expo-router';
import { OnboardingFlow } from '../../src/features/onboarding/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function Welcome() {
  const router = useRouter();
  return (
    <OnboardingFlow
      onDone={() => {
        router.replace('/');
        router.push('/chat');
      }}
    />
  );
}
