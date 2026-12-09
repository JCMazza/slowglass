/**
 * "Hollis would like to write to you" (SPEC-033 SG-NOTIFY-001..003). A sample note first (Hollis's own
 * register, inside the card only), then the permission ask in the plain register with two plain answers.
 * No guilt either way: "Not now" is a full answer and goes straight home.
 */
import { StyleSheet, View } from 'react-native';
import { t } from '../../../shared/i18n/index';
import { Button, Heading, Pane, SPACE, Text } from '../../../shared/ui/index';
import { Frame } from './frame';

export interface WriteScreenProps {
  readonly name: string;
  readonly busy: boolean;
  readonly onYes: () => void;
  readonly onNotNow: () => void;
}

export function WriteScreen({ name, busy, onYes, onNotNow }: WriteScreenProps) {
  return (
    <Frame testID="paywall-write">
      <Heading level="title">{t('write.title', { name })}</Heading>
      <Text variant="body" tone="secondary">
        {t('write.lede')}
      </Text>
      <Pane
        elevation="raised"
        testID="write-sample"
        accessibilityLabel={`${t('write.sampleLabel')}. ${t('write.sample')}`}
      >
        <View style={styles.card}>
          <Text variant="label" tone="precious">
            {t('write.sampleLabel')}
          </Text>
          <Text variant="letter">{t('write.sample')}</Text>
        </View>
      </Pane>
      <Text variant="body">{t('write.ask')}</Text>
      <Text variant="caption" tone="secondary">
        {t('write.private')}
      </Text>
      <View style={styles.answers}>
        <Button label={t('write.yes')} onPress={onYes} busy={busy} testID="write-yes" />
        <Button
          label={t('write.notNow')}
          onPress={onNotNow}
          variant="secondary"
          disabled={busy}
          testID="write-not-now"
        />
      </View>
      <Text variant="caption" tone="secondary">
        {t('write.later')}
      </Text>
    </Frame>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACE.sm },
  answers: { gap: SPACE.sm },
});
