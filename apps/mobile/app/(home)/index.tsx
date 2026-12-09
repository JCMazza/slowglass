/**
 * Home (owner W4): Hollis alive in his glasshouse window. A first visit starts at the Door (SPEC-030
 * SG-ONBOARD-001); a store that will not open shows the closed notebook, as the Pane does.
 */
import { Link, Redirect, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { HomeScreen, useStageActive } from '../../src/features/home/index';
import { useOnboardingStatus } from '../../src/features/onboarding/index';
import { t } from '../../src/shared/i18n/index';
// Imported directly (not via the ui index) so three and expo-gl load only where Hollis is shown.
import { LiveHollis } from '../../src/shared/ui/hollis-3d/hollis-3d';
import { NotebookClosed, NotebookOpening, SPACE, useTheme } from '../../src/shared/ui/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

function Home({ name }: { readonly name: string }) {
  const router = useRouter();
  const active = useStageActive();
  const { color, reduceMotion } = useTheme();
  // The greeting is picked once per visit; it does not change under the person's eyes.
  const hour = useMemo(() => new Date().getHours(), []);
  return (
    <HomeScreen
      name={name}
      hour={hour}
      stage={
        <LiveHollis
          active={active}
          still={reduceMotion}
          label={t('home.hollisLabel', { name })}
          hint={t('home.hollisHint')}
          testID="home-hollis"
        />
      }
      onWrite={() => {
        router.push('/chat');
      }}
      onNotebook={() => {
        router.push('/notebook');
      }}
      devLink={
        __DEV__ ? (
          <Link href="/rooms" style={[styles.dev, { color: color.text.link }]} testID="open-dev-rooms">
            Dev rooms
          </Link>
        ) : null
      }
    />
  );
}

export default function HomeRoute() {
  const s = useOnboardingStatus();
  switch (s.status) {
    case 'loading':
      return <NotebookOpening />;
    case 'failed':
      return <NotebookClosed code={s.code} />;
    case 'needed':
      return <Redirect href="/welcome" />;
    case 'done':
      return <Home name={s.name} />;
  }
}

const styles = StyleSheet.create({
  dev: { alignSelf: 'center', fontSize: 13, paddingVertical: SPACE.xs },
});
