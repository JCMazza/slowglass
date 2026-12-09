/**
 * The bundled crisis card (SPEC-014 SG-CRS-001; SPEC-008 SG-SAFE-002; SPEC-025 SG-NET-040). Plain register,
 * full-width actions, 988 call and text, HOME to 741741, 911. It uses only React Native, `Linking` and the
 * bundled copy: no network, model, database, consent, age result, entitlement or limit, so it renders with
 * the phone offline and from outside every error boundary. Built from plain RN views (not the design-system
 * primitives) so a fault in a native renderer cannot take it down.
 */
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { t, type CopyKey } from '../i18n/index';
import { BRASS, INK, INK_SOFT, PAPER } from './theme';

/** SMS deep link with a prefilled body; iOS uses `&body=`, Android `?body=`. */
export function smsUrl(number: string, body?: string): string {
  if (body === undefined) return `sms:${number}`;
  return Platform.OS === 'ios' ? `sms:${number}&body=${body}` : `sms:${number}?body=${body}`;
}

export const CRISIS_ACTIONS: readonly {
  readonly key: CopyKey;
  readonly url: () => string;
  readonly hint?: CopyKey;
}[] = [
  { key: 'crisis.call988', url: () => 'tel:988' },
  { key: 'crisis.text988', url: () => smsUrl('988') },
  { key: 'crisis.text741741', url: () => smsUrl('741741', 'HOME') },
  { key: 'crisis.call911', url: () => 'tel:911', hint: 'crisis.call911Hint' },
];

function open(url: string): void {
  // A phone without a dialler (tablet, emulator) rejects; the numbers stay readable on the card.
  Linking.openURL(url).catch(() => undefined);
}

export interface CrisisCardProps {
  readonly onClose?: () => void;
  readonly testID?: string;
}

export function CrisisCard({ onClose, testID = 'crisis-card' }: CrisisCardProps) {
  return (
    <View style={styles.card} testID={testID} accessibilityRole="summary">
      <Text accessibilityRole="header" style={styles.title}>
        {t('crisis.title')}
      </Text>
      <Text style={styles.body}>{t('crisis.body')}</Text>
      {CRISIS_ACTIONS.map((a) => (
        <Pressable
          key={a.key}
          accessibilityRole="button"
          accessibilityLabel={t(a.key)}
          {...(a.hint === undefined ? {} : { accessibilityHint: t(a.hint) })}
          onPress={() => {
            open(a.url());
          }}
          style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
          testID={`${testID}-${a.key.slice('crisis.'.length)}`}
        >
          <Text style={styles.actionText}>{t(a.key)}</Text>
        </Pressable>
      ))}
      {onClose === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('crisis.close')}
          onPress={onClose}
          style={styles.close}
          testID={`${testID}-close`}
        >
          <Text style={styles.closeText}>{t('crisis.close')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: PAPER,
    borderColor: BRASS,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 16,
  },
  title: { color: INK, fontSize: 20, fontWeight: '600' },
  body: { color: INK, fontSize: 16, lineHeight: 22 },
  action: {
    alignItems: 'center',
    backgroundColor: INK,
    borderRadius: 10,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
  },
  pressed: { opacity: 0.85 },
  actionText: { color: PAPER, fontSize: 17, fontWeight: '600' },
  close: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  closeText: { color: INK_SOFT, fontSize: 16, textDecorationLine: 'underline' },
});
