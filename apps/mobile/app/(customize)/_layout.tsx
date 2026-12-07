/** Route group (customize) (owner W1). Every screen in it re-exports the shared RouteErrorBoundary. */
import { Stack } from 'expo-router';

export default function GroupLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
