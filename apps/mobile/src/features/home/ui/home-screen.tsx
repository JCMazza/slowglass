/**
 * Home: Hollis alive in his glasshouse window, a greeting for the time of day, and two ways in (the Pane and the
 * Notebook). The crisis bar is the root layout's, below every screen. The live canvas comes in as `stage`, so
 * this feature never loads three.js itself and the screen stays testable without a GL context.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ErrorBoundary } from 'react-error-boundary';
import { t } from '../../../shared/i18n/index';
import { Button, Heading, RADIUS, SPACE, Text, useTheme } from '../../../shared/ui/index';
import { GREETING_KEYS, partOfDay } from '../model/greeting';

export interface HomeScreenProps {
  /** Hollis's name, as the person chose it at the Door. */
  readonly name: string;
  /** The local hour (0–23) that picks the greeting. */
  readonly hour: number;
  /** The live Hollis; a failed GL context leaves the empty glasshouse window, never a broken home. */
  readonly stage: ReactNode;
  readonly onWrite: () => void;
  readonly onNotebook: () => void;
  /** Dev builds only: a quiet way to the developer rooms. */
  readonly devLink?: ReactNode;
}

/** The arched window's sky; matches the scene's clear colour so a slow first frame never flashes. */
const WINDOW_SKY = '#FFE7A8';

export function HomeScreen({ name, hour, stage, onWrite, onNotebook, devLink }: HomeScreenProps) {
  const { color } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: color.surface.ground }]} testID="home">
      <View
        style={[styles.window, { borderColor: color.surface.card, backgroundColor: WINDOW_SKY }]}
        testID="home-window"
      >
        <ErrorBoundary fallback={<View style={styles.fill} testID="home-window-empty" />}>
          {stage}
        </ErrorBoundary>
      </View>
      <View style={styles.words}>
        <View
          style={styles.nameRow}
          accessible
          accessibilityRole="header"
          accessibilityLabel={t('pane.aiLabel', { name })}
        >
          <Text variant="label" tone="secondary" decorative>
            {name}
          </Text>
          <View style={[styles.mark, { borderColor: color.trust.brass }]}>
            <Text variant="label" tone="trust" decorative>
              {t('pane.aiMark')}
            </Text>
          </View>
        </View>
        <Heading level="title" testID="home-greeting">
          {t(GREETING_KEYS[partOfDay(hour)])}
        </Heading>
      </View>
      <View style={styles.actions}>
        <Button
          label={t('home.write', { name })}
          hint={t('home.writeHint', { name })}
          icon="letter"
          onPress={onWrite}
          style={styles.write}
          testID="home-write"
        />
        <Button
          label={t('home.notebook')}
          hint={t('home.notebookHint', { name })}
          variant="secondary"
          onPress={onNotebook}
          testID="home-notebook"
        />
        {devLink}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.xxl,
    paddingBottom: SPACE.lg,
    gap: SPACE.lg,
  },
  // The signature: a round-headed glasshouse window. RN clamps the radius to half the width, so the top is a
  // true semicircle on any phone.
  window: {
    borderTopLeftRadius: RADIUS.round,
    borderTopRightRadius: RADIUS.round,
    borderBottomLeftRadius: RADIUS.control,
    borderBottomRightRadius: RADIUS.control,
    borderWidth: 6,
    flex: 1,
    minHeight: 240,
    overflow: 'hidden',
  },
  fill: { flex: 1 },
  words: { gap: SPACE.xs, paddingHorizontal: SPACE.xs },
  nameRow: { alignItems: 'center', flexDirection: 'row', gap: SPACE.sm },
  mark: { borderRadius: RADIUS.control, borderWidth: 1, paddingHorizontal: SPACE.xs },
  actions: { gap: SPACE.sm },
  write: { minHeight: 56 },
});
