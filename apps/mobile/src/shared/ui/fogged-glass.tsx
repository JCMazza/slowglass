/**
 * The last-resort fallback (STANDARDS §7.1): "The glass has fogged. Let's wipe it." with a retry.
 * A static painted Hollis replaces the placeholder pane when W1's assets land.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GLASS, INK, INK_SOFT, PAPER } from './theme';

export interface FoggedGlassProps {
  readonly onRetry?: () => void;
  readonly testID?: string;
}

export function FoggedGlass({ onRetry, testID = 'fogged-glass' }: FoggedGlassProps) {
  return (
    <View style={styles.root} testID={testID}>
      <View style={styles.pane} />
      <Text style={styles.title}>The glass has fogged.</Text>
      <Text style={styles.body}>Let's wipe it.</Text>
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={styles.button}
          testID={`${testID}-retry`}
        >
          <Text style={styles.buttonText}>Wipe the glass</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', backgroundColor: PAPER, flex: 1, justifyContent: 'center', padding: 24 },
  pane: { backgroundColor: GLASS, borderRadius: 12, height: 120, marginBottom: 24, width: 96 },
  title: { color: INK, fontSize: 20, marginBottom: 4 },
  body: { color: INK_SOFT, fontSize: 16, marginBottom: 24 },
  button: { borderColor: INK, borderRadius: 20, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 10 },
  buttonText: { color: INK, fontSize: 16 },
});
