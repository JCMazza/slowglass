/**
 * The Sitting, placeholder (SPEC-030 SG-ONBOARD-009). The portrait sitting, the pencil Field Notes and the
 * reply pairs come later; this step says so plainly and opens the Pane. It asks nothing about health.
 */
import { t } from '../../../shared/i18n/index';
import { Button, Heading, Text } from '../../../shared/ui/index';
import { Frame } from './frame';

export function SittingScreen({ name, onFinish }: { readonly name: string; readonly onFinish: () => void }) {
  return (
    <Frame testID="onboarding-sitting">
      <Heading level="title">{t('sitting.title')}</Heading>
      <Text variant="letter">{t('sitting.body', { name })}</Text>
      <Button label={t('sitting.finish')} onPress={onFinish} testID="sitting-finish" />
    </Frame>
  );
}
