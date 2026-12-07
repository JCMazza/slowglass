/**
 * Root layout (W4-owned after M0; seeded by O). Order matters (STANDARDS §7):
 *   RootErrorBoundary → DepsProvider → the route Stack (each group has its own boundary)
 *   CrisisLine sits OUTSIDE every boundary, so it survives any render crash.
 */
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createAppDeps } from '../src/composition/index';
import { DepsProvider } from '../src/shared/lib/index';
import { CrisisLine, FoggedGlass, PAPER, RootErrorBoundary } from '../src/shared/ui/index';

/** expo-router's own boundary for errors thrown by this layout itself. */
export function ErrorBoundary() {
  return <FoggedGlass testID="layout-error" />;
}

const deps = createAppDeps();

export default function RootLayout() {
  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        <RootErrorBoundary>
          <DepsProvider deps={deps}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: PAPER } }} />
          </DepsProvider>
        </RootErrorBoundary>
      </View>
      <SafeAreaView edges={['bottom']} style={styles.crisis}>
        <CrisisLine />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: PAPER, flex: 1 },
  content: { flex: 1 },
  crisis: { backgroundColor: PAPER },
});
