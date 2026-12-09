/**
 * The Pane header: Hollis's name with the persistent AI maker's mark (SPEC-014 SG-AID-001) and the
 * off-the-record switch, shown disabled with the SG-SET-004 explanation until off-the-record turns are
 * specified (SPEC-030 SG-CHAT-005).
 */
import { StyleSheet, View } from 'react-native';
import { t } from '../../../shared/i18n/index';
import { Heading, RADIUS, SPACE, Text, Toggle, useTheme } from '../../../shared/ui/index';

export function PaneHeader({ name, recipient }: { readonly name: string; readonly recipient: string }) {
  const { color } = useTheme();
  return (
    <View style={styles.root}>
      <View
        style={styles.title}
        accessible
        accessibilityRole="header"
        accessibilityLabel={t('pane.aiLabel', { name })}
      >
        <Heading level="title">{name}</Heading>
        <View style={[styles.mark, { borderColor: color.trust.brass }]}>
          <Text variant="label" tone="trust">
            {t('pane.aiMark')}
          </Text>
        </View>
      </View>
      <Toggle
        label={t('pane.offRecord')}
        description={t('pane.offRecordBody', { name, recipient })}
        value={false}
        disabled
        onValueChange={() => undefined}
        testID="pane-off-record"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: SPACE.md },
  title: { alignItems: 'center', flexDirection: 'row', gap: SPACE.sm },
  mark: {
    borderRadius: RADIUS.control,
    borderWidth: 1,
    paddingHorizontal: SPACE.sm,
    paddingVertical: SPACE.hair,
  },
});
