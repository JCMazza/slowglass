/**
 * The out-of-character line for degraded or unavailable turn surfaces (SPEC-014 SG-CRS-008; SPEC-025
 * SG-ERR-010: exactly one per screen, never hidden or truncated). Plain register, with call and text 988
 * actions. The screen decides whether to show it; this component only renders it.
 */
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n/index';
import { smsUrl } from './crisis-card';
import { INK, PAPER } from './theme';

function open(url: string): void {
  Linking.openURL(url).catch(() => undefined);
}

export function DegradedCrisisLine({ testID = 'degraded-crisis-line' }: { readonly testID?: string }) {
  return (
    <View style={styles.root} testID={testID}>
      <Text style={styles.line}>{t('crisis.degradedLine')}</Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('crisis.call988')}
          onPress={() => {
            open('tel:988');
          }}
          style={styles.action}
        >
          <Text style={styles.actionText}>{t('crisis.call988')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('crisis.text988')}
          onPress={() => {
            open(smsUrl('988'));
          }}
          style={styles.action}
        >
          <Text style={styles.actionText}>{t('crisis.text988')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8, paddingVertical: 8 },
  line: { color: INK, fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: {
    alignItems: 'center',
    borderColor: INK,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 120,
    paddingHorizontal: 14,
    backgroundColor: PAPER,
  },
  actionText: { color: INK, fontSize: 16 },
});
