/** Dev only: the old scaffold list of every room, so each route can still be walked by hand. */
import { Link, type Href } from 'expo-router';
import { StyleSheet } from 'react-native';
import { INK, StubScreen } from '../../src/shared/ui/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

const ROOMS: readonly (readonly [string, Href])[] = [
  ['Home', '/'],
  ['Welcome', '/welcome'],
  ['Pane', '/chat'],
  ['Notebook', '/notebook'],
  ['Rituals', '/rituals'],
  ['Errands', '/errands'],
  ['Settings', '/settings'],
  ['Customize', '/customize'],
  ['Paywall', '/paywall'],
  ['Hollis 3D (pacing)', '/hollis-3d'],
  ['Dev gallery', '/gallery'],
];

export default function Rooms() {
  return (
    <StubScreen title="Dev rooms" owner="dev only">
      {ROOMS.map(([label, href]) => (
        <Link key={label} href={href} style={styles.link}>
          {label}
        </Link>
      ))}
    </StubScreen>
  );
}

const styles = StyleSheet.create({
  link: { color: INK, fontSize: 18, paddingVertical: 8 },
});
