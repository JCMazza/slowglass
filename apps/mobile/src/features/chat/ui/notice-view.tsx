/**
 * A Pane notice from the error-copy catalogue (SPEC-025 §6.7.1 anatomy: title, body, flavour, at most one
 * action, support reference where shown). Not a modal and never auto-dismissed (SG-ERR-015/029). The
 * SG-CRS-008 line goes with it unless the screen already shows a crisis line (SG-ERR-010, SG-CHAT-006).
 */
import { StyleSheet, View } from 'react-native';
import { t } from '../../../shared/i18n/index';
import { Button, DegradedCrisisLine, Pane, SPACE, Text } from '../../../shared/ui/index';
import type { PaneNotice } from '../model/pane-copy';

export interface NoticeViewProps {
  readonly notice: PaneNotice;
  readonly showCrisisLine: boolean;
  readonly onRetry: () => void;
}

export function NoticeView({ notice, showCrisisLine, onRetry }: NoticeViewProps) {
  return (
    <Pane elevation="card" padding="md" testID={`notice-${notice.id}`}>
      <View style={styles.body}>
        {notice.title === null ? null : <Text variant="label">{notice.title}</Text>}
        <Text variant="body">{notice.body}</Text>
        {notice.flavour === null ? null : (
          <Text variant="caption" tone="secondary">
            {notice.flavour}
          </Text>
        )}
        {notice.ref === null ? null : (
          <Text variant="caption" tone="secondary" selectable>
            {t('pane.ref', { ref: notice.ref })}
          </Text>
        )}
        {notice.canRetry ? (
          <Button label={t('pane.tryAgain')} variant="secondary" onPress={onRetry} testID="notice-retry" />
        ) : null}
        {notice.crisisLine && showCrisisLine ? <DegradedCrisisLine /> : null}
      </View>
    </Pane>
  );
}

const styles = StyleSheet.create({ body: { gap: SPACE.sm } });
