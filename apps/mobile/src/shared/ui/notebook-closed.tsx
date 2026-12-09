/**
 * The encrypted DB is still opening or could not open (SPEC-025 STO-*; plain register). Shown by every W4
 * screen that needs the DB. The code is never shown (SG-ERR-004); the root crisis entry stays on screen.
 */
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { StorageCode } from '@slowglass/core';
import { t } from '../i18n/index';
import { Heading, SPACE, Text, useTheme } from './design-system';

export function NotebookOpening({ testID = 'notebook-opening' }: { readonly testID?: string }) {
  const { color } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: color.surface.ground }]} testID={testID}>
      <ActivityIndicator accessibilityLabel={t('age.checking')} color={color.accent.primary} />
    </View>
  );
}

export function NotebookClosed({
  code,
  testID = 'notebook-closed',
}: {
  readonly code: StorageCode;
  readonly testID?: string;
}) {
  const { color } = useTheme();
  const full = code === 'DiskFull';
  return (
    <View style={[styles.root, { backgroundColor: color.surface.ground }]} testID={testID}>
      <Heading level="title">{full ? t('errors.STO-01.title') : t('pane.notebookClosed')}</Heading>
      <Text variant="body">{full ? t('errors.STO-01.body') : t('errors.STO-04.body')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: SPACE.md, justifyContent: 'center', padding: SPACE.xl },
});
