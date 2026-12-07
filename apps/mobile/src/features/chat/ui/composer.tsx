/**
 * The Composer (SPEC-025 §6.8 never-lose-typed-text). The text lives in the design-system TextField with a
 * draft binding (saved 300 ms after a change, on blur, on background and on unmount; restored on open,
 * SG-ERR-020/022). Send stays enabled offline (SG-NET-003). The field clears only after the letter is
 * committed (SG-NET-001/002); a failed commit leaves every character in place.
 */
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../../../shared/i18n/index';
import { Button, SPACE, TextField, type DraftStore, type TextFieldHandle } from '../../../shared/ui/index';
import { DRAFT_KEY, LETTER_MAX } from './use-pane';

const COUNT_FROM = 7000;

export interface ComposerProps {
  readonly name: string;
  readonly drafts: DraftStore;
  readonly onSend: (text: string) => Promise<boolean>;
}

export function Composer({ name, drafts, onSend }: ComposerProps) {
  const field = useRef<TextFieldHandle>(null);
  const [sending, setSending] = useState(false);
  const send = () => {
    const text = field.current?.value() ?? '';
    if (text.trim() === '' || sending) return;
    setSending(true);
    void onSend(text).then((committed) => {
      setSending(false);
      // Clear only what was committed. If more was typed while the commit ran, the field is left as it is:
      // a repeat is better than a lost word (SG-ERR-024).
      if (committed && field.current?.value() === text) field.current.clear();
    });
  };
  return (
    <View style={styles.root}>
      <TextField
        ref={field}
        label={t('pane.composerLabel', { name })}
        multiline
        softLimit={LETTER_MAX}
        countFrom={COUNT_FROM}
        formatCount={(count, limit) => t('pane.count', { count, limit })}
        draft={{ key: DRAFT_KEY, store: drafts }}
        testID="composer-input"
      />
      <Button label={t('pane.send')} icon="send" onPress={send} busy={sending} testID="composer-send" />
    </View>
  );
}

const styles = StyleSheet.create({ root: { gap: SPACE.sm } });
