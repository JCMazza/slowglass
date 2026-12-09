/** The Bench (home) stub (owner W4): links to every route group so the scaffold can be walked by hand. */
import { Link, Redirect, type Href } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { useOnboardingStatus } from '../../src/features/onboarding/index';
import { INK, StubScreen } from '../../src/shared/ui/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

const ROOMS: readonly (readonly [string, Href])[] = [
  ['Welcome', '/welcome'],
  ['Pane', '/chat'],
  ['Notebook', '/notebook'],
  ['Rituals', '/rituals'],
  ['Errands', '/errands'],
  ['Settings', '/settings'],
  ['Customize', '/customize'],
  ['Paywall', '/paywall'],
];

export default function Bench() {
  // A first visit starts at the Door (SPEC-030 SG-ONBOARD-001); the Bench stays a scaffold until its own slice.
  const onboarding = useOnboardingStatus();
  if (onboarding.status === 'needed') return <Redirect href="/welcome" />;
  return (
    <StubScreen title="Slowglass" owner="W4 (the Bench)">
      {ROOMS.map(([label, href]) => (
        <Link key={label} href={href} style={styles.link}>
          {label}
        </Link>
      ))}
      {__DEV__ ? (
        <Link href="/gallery" style={styles.link} testID="open-dev-gallery">
          <Text>Dev gallery</Text>
        </Link>
      ) : null}
    </StubScreen>
  );
}

const styles = StyleSheet.create({
  link: { color: INK, fontSize: 18, paddingVertical: 8 },
});
