/** Placeholder for a route group whose owning stream has not landed its screens yet. */
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { INK, INK_SOFT, PAPER } from './theme';

export interface StubScreenProps {
  readonly title: string;
  readonly owner: string;
  readonly children?: ReactNode;
}

export function StubScreen({ title, owner, children }: StubScreenProps) {
  return (
    <View style={styles.root} testID={`stub-${title.toLowerCase()}`}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.owner}>Coming with {owner}.</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: PAPER, flex: 1, padding: 24, paddingTop: 64 },
  title: { color: INK, fontSize: 28, marginBottom: 8 },
  owner: { color: INK_SOFT, fontSize: 15, marginBottom: 24 },
});
