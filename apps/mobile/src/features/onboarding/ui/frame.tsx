/** A scrolling onboarding page on the glass ground (reflows at 200% font scale; no fixed heights). */
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SPACE, useTheme } from '../../../shared/ui/index';

export function Frame({ children, testID }: { readonly children: ReactNode; readonly testID: string }) {
  const { color } = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: color.surface.ground }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      testID={testID}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: SPACE.lg, padding: SPACE.xl, paddingTop: SPACE.xxxl },
});
