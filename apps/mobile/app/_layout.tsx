/**
 * Root layout (W4-owned after M0; seeded by O). Order matters (STANDARDS §7):
 *   RootErrorBoundary → DepsProvider → ThemeProvider → the route Stack (each group has its own boundary)
 *   CrisisLine sits OUTSIDE every boundary, so it survives any render crash, and needs no theme or font.
 * Brand faces load here for the whole app (SPEC-029 SG-UI-013); a face that fails leaves the fallbacks.
 */
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createAppDeps } from '../src/composition/index';
import { DepsProvider } from '../src/shared/lib/index';
import {
  BRAND_FONTS,
  CrisisLine,
  FoggedGlass,
  PAPER,
  RootErrorBoundary,
  ThemeProvider,
} from '../src/shared/ui/index';

/** expo-router's own boundary for errors thrown by this layout itself. */
export function ErrorBoundary() {
  return <FoggedGlass testID="layout-error" />;
}

const deps = createAppDeps();

export default function RootLayout() {
  const [fontsLoaded] = useFonts(BRAND_FONTS);
  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        <RootErrorBoundary>
          <DepsProvider deps={deps}>
            <ThemeProvider fontsLoaded={fontsLoaded}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: PAPER } }} />
            </ThemeProvider>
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
