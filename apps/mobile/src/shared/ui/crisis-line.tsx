/**
 * The crisis entry point (STANDARDS §7.4, constitution C3; SPEC-008 SG-SAFE-003). Rendered by the root
 * layout OUTSIDE every error boundary, so a crash anywhere still leaves it on screen. Tapping it opens the
 * bundled crisis card (988 call and text, 741741, 911) in place. Needs no network, model or database.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n/index';
import { CrisisCard } from './crisis-card';
import { BRASS, INK, PAPER } from './theme';

export const CRISIS_TEL = 'tel:988';

export function CrisisLine() {
  const [open, setOpen] = useState(false);
  return (
    <View>
      {open ? (
        <View style={styles.cardWrap}>
          <CrisisCard
            testID="crisis-line-card"
            onClose={() => {
              setOpen(false);
            }}
          />
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('crisis.entry')}
        accessibilityHint={t('crisis.entryHint')}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          setOpen((o) => !o);
        }}
        style={styles.bar}
        testID="crisis-line"
      >
        <Text style={styles.text}>{t('crisis.entry')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  cardWrap: { paddingHorizontal: 12, paddingTop: 8 },
  bar: {
    backgroundColor: PAPER,
    borderTopColor: BRASS,
    borderTopWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 10,
  },
  text: { color: INK, fontSize: 14, textAlign: 'center', textDecorationLine: 'underline' },
});
