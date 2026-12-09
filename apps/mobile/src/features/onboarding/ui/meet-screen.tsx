/**
 * Meet Hollis (SPEC-031 SG-ONBOARD-016): Hollis waves once, with the small "AI" mark by his name (persona hard
 * rule 4). Carrying on finishes onboarding; the route then hands over to the paywall.
 */
import { StyleSheet, View } from 'react-native';
import { t } from '../../../shared/i18n/index';
import { Button, Heading, RADIUS, SPACE, Text, useTheme } from '../../../shared/ui/index';
import { Frame } from './frame';
import { HollisFigure } from './hollis-figure';

export function MeetScreen({ name, onContinue }: { readonly name: string; readonly onContinue: () => void }) {
  const { color } = useTheme();
  return (
    <Frame testID="onboarding-meet">
      <View style={[styles.stage, { backgroundColor: color.surface.sunken }]}>
        <HollisFigure pose="wave" size={260} name={name} testID="meet-hollis" />
      </View>
      <View style={styles.nameRow}>
        <Heading level="display" style={styles.name}>
          {t('meet.title', { name })}
        </Heading>
        <View
          style={[styles.ai, { borderColor: color.text.primary }]}
          accessible
          accessibilityLabel={t('meet.aiLabel', { name })}
          testID="meet-ai-mark"
        >
          <Text variant="label" decorative>
            {t('meet.ai')}
          </Text>
        </View>
      </View>
      <Text tone="secondary">{t('meet.about')}</Text>
      <Text variant="letter">{t('meet.hello')}</Text>
      <Button label={t('meet.continue')} onPress={onContinue} testID="meet-continue" />
    </Frame>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: SPACE.xl,
    borderRadius: RADIUS.control * 3,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACE.sm },
  name: { flexShrink: 1 },
  ai: {
    borderWidth: 2,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACE.sm,
    paddingVertical: SPACE.hair,
  },
});
