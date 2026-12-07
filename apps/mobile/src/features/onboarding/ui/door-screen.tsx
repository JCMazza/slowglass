/**
 * The Door (SPEC-030 SG-ONBOARD-002/003; concept §Onboarding 1–2). The brass price plate comes before any
 * question or emotional hook: what stays free, the Membership price with the billed amount largest, and how to
 * cancel. One action, no countdown, discount, trial pressure or pre-selected plan.
 */
import { StyleSheet, View } from 'react-native';
import { t } from '../../../shared/i18n/index';
import { Button, Divider, Heading, Pane, SPACE, Text } from '../../../shared/ui/index';
import type { OnboardingConfig } from '../model/onboarding-config';
import { Frame } from './frame';

export function DoorScreen({
  door,
  onEnter,
}: {
  readonly door: OnboardingConfig['door'];
  readonly onEnter: () => void;
}) {
  return (
    <Frame testID="onboarding-door">
      <Heading level="display">{t('door.wordmark')}</Heading>
      <Text variant="letter" tone="secondary">
        {t('door.tagline')}
      </Text>
      <Pane elevation="raised" testID="door-price-plate">
        <View style={styles.plate}>
          <Text variant="label" tone="trust">
            {t('door.plateTitle')}
          </Text>
          <Text variant="body">{t('door.isAi')}</Text>
          <Text variant="body">{t('door.free', { letters: door.freeLettersPerWeek })}</Text>
          <Divider tone="brass" />
          <Text variant="label" tone="secondary">
            {t('door.memberLabel')}
          </Text>
          <Text variant="display" testID="door-price-monthly">
            {t('door.monthly', { price: door.monthly })}
          </Text>
          <Text variant="body" testID="door-price-yearly">
            {t('door.yearly', { price: door.yearly })}
          </Text>
          <Text variant="caption" tone="secondary">
            {t('door.cancel')}
          </Text>
        </View>
      </Pane>
      <Button label={t('door.enter')} onPress={onEnter} testID="door-enter" />
    </Frame>
  );
}

const styles = StyleSheet.create({ plate: { gap: SPACE.sm } });
