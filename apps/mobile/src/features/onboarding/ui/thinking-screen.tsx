/**
 * S4 thinking-service consent (SPEC-014 SG-CNS-002/003/004/006; §6.5 template). The copy is built from the
 * `DataRecipient` descriptors in config, never from a vendor name in code. Two choices of equal weight (same
 * variant, size and type), nothing pre-selected, no confirm-shaming. Leaving the screen any other way records
 * nothing (SG-CNS-003). A decision counts only once it is written to the ledger; if the write does not
 * succeed the buttons stay and a plain line says nothing changed (SG-ERR-025).
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Decision } from '@slowglass/contracts/privacy';
import { t } from '../../../shared/i18n/index';
import { Button, Heading, SPACE, Text } from '../../../shared/ui/index';
import type { OnboardingConfig } from '../model/onboarding-config';
import { Frame } from './frame';

export interface ThinkingProps {
  readonly recipients: OnboardingConfig['recipients'];
  /** Resolves true once every recipient's decision is in the ledger. */
  readonly onDecide: (d: Exclude<Decision, 'withdrawn'>) => Promise<boolean>;
}

function RecipientCopy({ entry }: { readonly entry: OnboardingConfig['recipients'][number] }) {
  const r = entry.recipient;
  return (
    <View style={styles.block}>
      <Text variant="body">{t('consent.body1', { legalName: r.legalName })}</Text>
      <Text variant="body">{t('consent.body2', { legalName: r.legalName, days: r.retentionDays })}</Text>
    </View>
  );
}

export function ThinkingScreen({ recipients, onDecide }: ThinkingProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const first = recipients[0];
  if (first === undefined) return null;
  const names = recipients.map((e) => e.recipient.legalName).join(', ');
  const decide = (d: Exclude<Decision, 'withdrawn'>) => {
    setBusy(true);
    void onDecide(d).then((saved) => {
      setBusy(false);
      setProblem(!saved);
    });
  };
  return (
    <Frame testID="onboarding-thinking">
      <Heading level="title">{t('consent.title', { legalName: names })}</Heading>
      {recipients.map((e) => (
        <RecipientCopy key={e.recipient.id} entry={e} />
      ))}
      <Text variant="body">{t('consent.body3')}</Text>
      <View style={styles.choices}>
        <Button
          label={t('consent.grant', { shortName: first.shortName })}
          variant="secondary"
          disabled={busy}
          onPress={() => {
            decide('granted');
          }}
          testID="consent-grant"
        />
        <Button
          label={t('consent.decline')}
          variant="secondary"
          disabled={busy}
          onPress={() => {
            decide('declined');
          }}
          testID="consent-decline"
        />
      </View>
      {problem ? (
        <Text variant="body" tone="problem" testID="consent-problem">
          {t('consent.saveProblem')}
        </Text>
      ) : null}
      <Text variant="caption" tone="secondary">
        {t('consent.withdraw')}
      </Text>
    </Frame>
  );
}

const styles = StyleSheet.create({
  block: { gap: SPACE.sm },
  choices: { gap: SPACE.md },
});
