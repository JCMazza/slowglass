/**
 * Under-18 refusal (SPEC-014 SG-AGE-004/008/009; SPEC-030 SG-ONBOARD-008). Kind and plain, crisis lines
 * visible, and an appeal path: ask the phone's age setting again (only an adult signal lifts the block; the
 * date of birth is not asked again, so the gate can't be retyped past) or email support.
 */
import { useState } from 'react';
import { Linking } from 'react-native';
import type { AgeSignal } from '../../../shared/lib/index';
import { t } from '../../../shared/i18n/index';
import { Button, CrisisCard, Heading, Text } from '../../../shared/ui/index';
import { gateFromSignal } from '../model/age';
import { Frame } from './frame';

export interface ClosedProps {
  readonly signal: AgeSignal;
  readonly supportEmail: string;
  readonly onAdult: () => void;
}

export function ClosedScreen({ signal, supportEmail, onAdult }: ClosedProps) {
  const [checking, setChecking] = useState(false);
  const [stillClosed, setStillClosed] = useState(false);
  const recheck = () => {
    setChecking(true);
    void signal.request().then((s) => {
      setChecking(false);
      if (gateFromSignal(s) === 'adult') onAdult();
      else setStillClosed(true);
    });
  };
  const subject = encodeURIComponent(t('age.appealSubject'));
  return (
    <Frame testID="onboarding-closed">
      <Heading level="title">{t('age.closedTitle')}</Heading>
      <Text variant="body">{t('age.closedBody')}</Text>
      <CrisisCard testID="closed-crisis-card" />
      <Button
        label={t('age.recheck')}
        hint={t('age.recheckHint')}
        onPress={recheck}
        busy={checking}
        variant="secondary"
        testID="age-recheck"
      />
      {stillClosed ? (
        <Text variant="body" tone="secondary" testID="age-recheck-none">
          {t('age.recheckNone')}
        </Text>
      ) : null}
      <Button
        label={t('age.appeal')}
        onPress={() => {
          Linking.openURL(`mailto:${supportEmail}?subject=${subject}`).catch(() => undefined);
        }}
        variant="quiet"
        testID="age-appeal"
      />
    </Frame>
  );
}
