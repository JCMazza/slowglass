/**
 * /sit: Sit with Hollis (owner W4; SPEC-033). Lives in the (rituals) group so routes.ts stays as it is.
 * Sitting needs no DB, consent or network, so it opens whatever the onboarding state; Hollis's chosen name is
 * used once it is known.
 */
import { useRouter } from 'expo-router';
import { useOnboardingStatus } from '../../src/features/onboarding/index';
import { SitScreen } from '../../src/features/sit/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

const DEFAULT_NAME = 'Hollis';

export default function Sit() {
  const router = useRouter();
  const s = useOnboardingStatus();
  const name = s.status === 'done' ? s.name : DEFAULT_NAME;
  return (
    <SitScreen
      name={name}
      onWrite={() => {
        router.replace('/chat');
      }}
      onHome={() => {
        router.replace('/');
      }}
    />
  );
}
