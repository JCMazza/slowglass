/**
 * The price plate, right before the payoff (SPEC-033 SG-BILL-001..005). Plain register: the house speaks
 * about money, never Hollis. Two equal plans on a brass plate, the cancel terms, what stays free for good,
 * and the honest no-card preview as the one filled button. No countdown, discount, badge or preselection.
 * A plan tap starts the same local preview and says so (payments open with the store release).
 */
import { StyleSheet, View } from 'react-native';
import { t } from '../../../shared/i18n/index';
import { Button, Divider, Heading, Pane, RADIUS, SPACE, Text, useTheme } from '../../../shared/ui/index';
import type { PaywallConfig } from '../model/paywall-config';
import { formatUsd, perMonthCents } from '../model/price';
import { Frame } from './frame';
import { PlanButton } from './plan-button';

export interface PlateScreenProps {
  readonly name: string;
  readonly config: PaywallConfig;
  /** Set once a plan was tapped: the store-release note replaces the plate's actions. */
  readonly planNoted: boolean;
  readonly busy: boolean;
  readonly onPreview: () => void;
  readonly onPlan: () => void;
  readonly onCarryOn: () => void;
}

export function PlateScreen({
  name,
  config,
  planNoted,
  busy,
  onPreview,
  onPlan,
  onCarryOn,
}: PlateScreenProps) {
  const { color } = useTheme();
  const days = config.previewDays;
  return (
    <Frame testID="paywall-plate">
      <Text variant="label" tone="trust">
        {t('paywall.eyebrow')}
      </Text>
      <Heading level="title">{t('paywall.title', { name })}</Heading>
      <Text variant="body" tone="secondary">
        {t('paywall.lede')}
      </Text>

      <Pane elevation="raised" testID="paywall-brass-plate">
        <View style={[styles.brass, { borderColor: color.trust.brass }]}>
          <Text variant="label" tone="trust">
            {t('paywall.plateLabel')}
          </Text>
          <View style={styles.plans}>
            <PlanButton
              price={t('paywall.monthly', { price: formatUsd(config.monthlyCents) })}
              note={t('paywall.monthlyNote')}
              hint={t('paywall.planHint')}
              onPress={onPlan}
              disabled={busy || planNoted}
              testID="paywall-plan-monthly"
            />
            <PlanButton
              price={t('paywall.yearly', { price: formatUsd(config.yearlyCents) })}
              note={t('paywall.yearlyNote', { perMonth: formatUsd(perMonthCents(config.yearlyCents)) })}
              hint={t('paywall.planHint')}
              onPress={onPlan}
              disabled={busy || planNoted}
              testID="paywall-plan-yearly"
            />
          </View>
          <Text variant="caption" tone="secondary" testID="paywall-cancel">
            {t('paywall.cancel')}
          </Text>
          <Divider tone="brass" />
          <Text variant="label" tone="trust">
            {t('paywall.freeTitle')}
          </Text>
          <Text variant="body" testID="paywall-free">
            {t('paywall.free', { name, letters: config.freeLettersPerWeek })}
          </Text>
        </View>
      </Pane>

      <PlateFooter
        days={days}
        planNoted={planNoted}
        busy={busy}
        onPreview={onPreview}
        onCarryOn={onCarryOn}
      />
    </Frame>
  );
}

/** The one filled action: the no-card preview, or, after a plan tap, the store-release note. */
function PlateFooter({
  days,
  planNoted,
  busy,
  onPreview,
  onCarryOn,
}: Pick<PlateScreenProps, 'planNoted' | 'busy' | 'onPreview' | 'onCarryOn'> & { readonly days: number }) {
  return planNoted ? (
    <View accessibilityLiveRegion="polite" style={styles.note} testID="paywall-store-note">
      <Pane>
        <View style={styles.noteBody}>
          <Text variant="action">{t('paywall.storeTitle')}</Text>
          <Text variant="body">{t('paywall.storeBody', { days })}</Text>
        </View>
      </Pane>
      <Button label={t('paywall.carryOn')} onPress={onCarryOn} testID="paywall-carry-on" />
    </View>
  ) : (
    <View style={styles.note}>
      <Button
        label={t('paywall.preview', { days })}
        onPress={onPreview}
        busy={busy}
        testID="paywall-preview"
      />
      <Text variant="caption" tone="secondary" testID="paywall-preview-note">
        {t('paywall.previewNote', { days })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brass: { borderRadius: RADIUS.control, borderWidth: 2, gap: SPACE.md, padding: SPACE.lg },
  plans: { gap: SPACE.md },
  note: { gap: SPACE.sm },
  noteBody: { gap: SPACE.xs },
});
