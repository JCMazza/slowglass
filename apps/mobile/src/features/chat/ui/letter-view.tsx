/**
 * One letter in the Pane (SPEC-030 SG-CHAT-001): full-width prose on paper, never a speech bubble. A person's
 * letter carries its status as an icon and a text label, never colour alone (SPEC-025 §6.7.6, SG-ERR-028).
 * A Hollis letter still being written is not announced word by word (SG-ERR-027).
 */
import { StyleSheet, View } from 'react-native';
import type { TurnState } from '@slowglass/contracts';
import { t } from '../../../shared/i18n/index';
import { Icon, Pane, SPACE, Text } from '../../../shared/ui/index';
import type { Letter } from '../data/chat-store';

type Label = 'status.sending' | 'status.inThePost' | 'status.sent';

/** §6.7.6: the label under a person's letter for its turn state; null state = acknowledged ("Sent"). */
export function statusLabel(turn: TurnState['s'] | null): Label {
  switch (turn) {
    case null:
    case 'streaming':
    case 'continuing':
    case 'partial':
    case 'complete':
    case 'cancelled':
      return 'status.sent';
    case 'queued':
    case 'sending':
      return 'status.sending';
    case 'waiting-for-network':
    case 'held':
    case 'failed':
      return 'status.inThePost';
  }
}

function Status({ turn }: { readonly turn: TurnState['s'] | null }) {
  const label = statusLabel(turn);
  return (
    <View style={styles.status} accessible accessibilityLabel={t(label)} accessibilityLiveRegion="polite">
      <Icon name={label === 'status.sent' ? 'check' : 'letter'} size={16} tone="secondary" />
      <Text variant="caption" tone="secondary" decorative>
        {t(label)}
      </Text>
    </View>
  );
}

export function LetterView({ letter, name }: { readonly letter: Letter; readonly name: string }) {
  const mine = letter.role === 'user';
  return (
    <Pane elevation="card" padding="lg" testID={`letter-${letter.uid}`}>
      <Text variant="label" tone="secondary">
        {mine ? t('pane.youWrote') : name}
      </Text>
      <Text variant="letter" selectable>
        {letter.body}
      </Text>
      {mine ? <Status turn={letter.turn} /> : null}
    </Pane>
  );
}

export function WritingLetter({ text, name }: { readonly text: string; readonly name: string }) {
  return (
    <Pane elevation="card" padding="lg" testID="letter-writing">
      <Text variant="label" tone="secondary">
        {name}
      </Text>
      <View accessibilityLiveRegion="none" importantForAccessibility="no-hide-descendants">
        <Text variant="letter">{text}</Text>
      </View>
      <Text variant="caption" tone="secondary">
        {t('status.writing', { name })}
      </Text>
    </Pane>
  );
}

const styles = StyleSheet.create({
  status: { alignItems: 'center', flexDirection: 'row', gap: SPACE.xs, marginTop: SPACE.sm },
});
