/** S2 "Hollis is an AI" (SPEC-014 SG-AID-004, D7, D12). Plain register; an acknowledgement, not a consent. */
import { t } from '../../../shared/i18n/index';
import { Button, Heading, Pane, Text } from '../../../shared/ui/index';
import { Frame } from './frame';

export function DisclosureScreen({ onAck }: { readonly onAck: () => void }) {
  return (
    <Frame testID="onboarding-disclosure">
      <Heading level="title">{t('disclosure.title')}</Heading>
      <Text variant="body">{t('disclosure.body1')}</Text>
      <Text variant="body">{t('disclosure.body2')}</Text>
      <Pane elevation="card">
        <Text variant="caption" tone="secondary">
          {t('disclosure.tally')}
        </Text>
      </Pane>
      <Text variant="caption" tone="secondary">
        {t('disclosure.updates')}
      </Text>
      <Button label={t('disclosure.ack')} onPress={onAck} testID="disclosure-ack" />
    </Frame>
  );
}
