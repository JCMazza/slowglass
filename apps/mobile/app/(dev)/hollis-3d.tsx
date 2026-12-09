/**
 * Native 3D spike screen (dev only; docs/design/review/native-3d-spike.md): a toon-shaded, animated Hollis
 * rendered with three.js inside the native app. Owner: O (spike); W1 keeps or deletes it.
 */
// Imported directly (not via the ui index) so three and expo-gl load only on this dev screen.
import { Hollis3D } from '../../src/shared/ui/hollis-3d/hollis-3d';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function Hollis3DScreen() {
  return <Hollis3D />;
}
