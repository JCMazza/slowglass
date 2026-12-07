/**
 * The crisis entry point (STANDARDS §7.4, constitution C3). Rendered by the root layout OUTSIDE every
 * error boundary, so a crash anywhere still leaves it on screen. Needs no network, model or database.
 * Copy and the full resource list (988 / 741741 / 911, localized) land with W4's crisis card.
 */
import { Linking, Pressable, StyleSheet, Text } from 'react-native';
import { BRASS, PAPER } from './theme';

export const CRISIS_TEL = 'tel:988';

export function CrisisLine() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Need someone now? Call or text 988"
      onPress={() => void Linking.openURL(CRISIS_TEL)}
      style={styles.bar}
      testID="crisis-line"
    >
      <Text style={styles.text}>Need someone now? Call or text 988</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: PAPER, borderTopColor: BRASS, borderTopWidth: 1, paddingVertical: 10 },
  text: { color: BRASS, fontSize: 14, textAlign: 'center' },
});
