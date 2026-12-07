/** Route group (dev) (owner W1): dev-only gallery and bench. Release builds redirect to the Bench. */
import { Redirect, Stack } from 'expo-router';

export default function DevLayout() {
  if (!__DEV__) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
