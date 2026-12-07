/** Route group (onboarding) (owner W4). Every screen in it re-exports the shared RouteErrorBoundary. */
import { Stack } from 'expo-router';

export default function GroupLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
