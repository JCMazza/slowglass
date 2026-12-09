/**
 * One Field Note as a specimen label (SPEC-035). A coloured tab on the left says where it came from at a
 * glance (decorative: the detail line says it in words). Ink reads in full ink; pencil in a softer tone.
 * Amend opens an editor in place; Strike and Forget ask first, in place. Nothing here touches the DB.
 */
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Icon,
  Pane,
  SPACE,
  Text,
  TextField,
  useTheme,
  type TextFieldHandle,
} from '../../../shared/ui/index';
import type { NoteView } from '../data/notebook-store';
import { amendProblem, NOTE_MAX } from '../data/notebook-actions';
import { nb } from '../model/notebook-copy';

type Mode = 'idle' | 'amend' | 'strike' | 'forget';

export interface NoteCardProps {
  readonly note: NoteView;
  readonly detail: string;
  readonly name: string;
  readonly struck?: boolean;
  /** Any notebook action is under way: every control waits. */
  readonly busy: boolean;
  readonly canTombstone: boolean;
  readonly onAmend: (text: string) => Promise<boolean>;
  readonly onPress: (pressed: boolean) => Promise<boolean>;
  readonly onStrike: () => Promise<boolean>;
  readonly onForget: () => Promise<boolean>;
}

function useTab(provenance: NoteView['provenance']): string {
  const { color } = useTheme();
  switch (provenance) {
    case 'typed':
      return color.accent.pigment;
    case 'pasted':
      return color.precious.amber;
    case 'ocr':
      return color.accent.primary;
    case 'tool':
      return color.emphasis.fig;
  }
}

function Amend({ props, close }: { readonly props: NoteCardProps; readonly close: () => void }) {
  const field = useRef<TextFieldHandle>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    const text = field.current?.value() ?? '';
    const p = amendProblem(text);
    if (p !== null) {
      setProblem(nb(p === 'empty' ? 'amendEmpty' : 'amendLong'));
      return;
    }
    if (await props.onAmend(text)) close();
  };
  return (
    <View style={styles.block}>
      <TextField
        ref={field}
        label={nb('amendLabel')}
        initialValue={props.note.text}
        hint={nb('amendFieldHint', { name: props.name })}
        error={problem}
        softLimit={NOTE_MAX}
        multiline
        onChangeText={() => {
          setProblem(null);
        }}
        testID={`amend-field-${props.note.uid}`}
      />
      <View style={styles.actions}>
        <Button
          label={nb('amendSave')}
          icon="check"
          busy={props.busy}
          onPress={() => void save()}
          testID={`amend-save-${props.note.uid}`}
        />
        <Button
          label={nb('amendCancel')}
          variant="quiet"
          onPress={close}
          testID={`amend-cancel-${props.note.uid}`}
        />
      </View>
    </View>
  );
}

function Confirm({
  props,
  kind,
  close,
}: {
  readonly props: NoteCardProps;
  readonly kind: 'strike' | 'forget';
  readonly close: () => void;
}) {
  const yes = async () => {
    const ok = kind === 'strike' ? await props.onStrike() : await props.onForget();
    if (!ok) close();
  };
  return (
    <View style={styles.block}>
      <Text variant="body">{nb(kind === 'strike' ? 'strikeAsk' : 'forgetAsk', { name: props.name })}</Text>
      <View style={styles.actions}>
        <Button
          label={nb(kind === 'strike' ? 'strikeYes' : 'forgetYes')}
          icon={kind}
          busy={props.busy}
          onPress={() => void yes()}
          testID={`${kind}-yes-${props.note.uid}`}
        />
        <Button
          label={nb('keep')}
          variant="quiet"
          onPress={close}
          testID={`${kind}-keep-${props.note.uid}`}
        />
      </View>
    </View>
  );
}

function Actions({ props, open }: { readonly props: NoteCardProps; readonly open: (m: Mode) => void }) {
  const { note, name } = props;
  if (props.struck === true) {
    return props.canTombstone ? (
      <View style={styles.actions}>
        <Button
          label={nb('forget')}
          hint={nb('forgetHint')}
          icon="forget"
          variant="quiet"
          disabled={props.busy}
          onPress={() => {
            open('forget');
          }}
          testID={`forget-${note.uid}`}
        />
      </View>
    ) : null;
  }
  return (
    <View style={styles.actions}>
      <Button
        label={nb('amend')}
        hint={nb('amendHint')}
        icon="amend"
        variant="secondary"
        disabled={props.busy}
        onPress={() => {
          open('amend');
        }}
        testID={`amend-${note.uid}`}
      />
      <Button
        label={nb(note.pressed ? 'unpress' : 'press')}
        hint={nb(note.pressed ? 'unpressHint' : 'pressHint')}
        icon="press"
        variant="quiet"
        busy={props.busy}
        onPress={() => void props.onPress(!note.pressed)}
        testID={`press-${note.uid}`}
      />
      {props.canTombstone ? (
        <>
          <Button
            label={nb('strike')}
            hint={nb('strikeHint', { name })}
            icon="strike"
            variant="quiet"
            disabled={props.busy}
            onPress={() => {
              open('strike');
            }}
            testID={`strike-${note.uid}`}
          />
          <Button
            label={nb('forget')}
            hint={nb('forgetHint')}
            icon="forget"
            variant="quiet"
            disabled={props.busy}
            onPress={() => {
              open('forget');
            }}
            testID={`forget-${note.uid}`}
          />
        </>
      ) : null}
    </View>
  );
}

/** Ends the note with a full stop unless it already has closing punctuation. O(1). */
const sentence = (text: string): string => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** The note itself: text and detail line, read as one item by screen readers. */
function NoteBody({
  note,
  detail,
  struck,
}: {
  readonly note: NoteView;
  readonly detail: string;
  readonly struck: boolean;
}) {
  const tone = struck ? 'tertiary' : note.ink === 'ink' ? 'primary' : 'secondary';
  // The group label replaces the children's text, so state the mark and the crossing-out in words.
  const state = struck ? `${nb('struckLabel')} ` : note.pressed ? `${nb('pressedLabel')} ` : '';
  return (
    <View accessible accessibilityLabel={`${state}${sentence(note.text)} ${detail}`}>
      <Text variant="letter" tone={tone} style={struck ? styles.struck : null}>
        {note.text}
      </Text>
      <View style={styles.meta}>
        {note.pressed && !struck ? (
          <View style={styles.mark}>
            <Icon name="press" size={16} tone="primary" />
            <Text variant="label" tone="primary">
              {nb('pressedMark')}
            </Text>
          </View>
        ) : null}
        <Text variant="caption" tone="secondary">
          {detail}
        </Text>
      </View>
    </View>
  );
}

/** The coloured tab: provenance colour, wider when pressed, hairline when crossed out. Decorative. */
function Tab({ note, struck }: { readonly note: NoteView; readonly struck: boolean }) {
  const { color } = useTheme();
  const tab = useTab(note.provenance);
  return (
    <View
      style={[
        styles.tab,
        note.pressed && !struck ? styles.pressedTab : null,
        { backgroundColor: struck ? color.line.hairline : tab },
      ]}
    />
  );
}

export function NoteCard(props: NoteCardProps) {
  const { note, detail } = props;
  const [mode, setMode] = useState<Mode>('idle');
  const close = () => {
    setMode('idle');
  };
  const struck = props.struck === true;
  return (
    <Pane elevation="card" padding="md" testID={`note-${note.uid}`}>
      <View style={styles.row}>
        <Tab note={note} struck={struck} />
        <View style={styles.body}>
          <NoteBody note={note} detail={detail} struck={struck} />
          {mode === 'idle' ? <Actions props={props} open={setMode} /> : null}
          {mode === 'amend' ? <Amend props={props} close={close} /> : null}
          {mode === 'strike' || mode === 'forget' ? (
            <Confirm props={props} kind={mode} close={close} />
          ) : null}
        </View>
      </View>
    </Pane>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: SPACE.md },
  tab: { width: 6, borderRadius: 3, alignSelf: 'stretch' },
  pressedTab: { width: 10, borderRadius: 5 },
  body: { flex: 1, gap: SPACE.sm },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.xs },
  mark: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  struck: { textDecorationLine: 'line-through' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  block: { gap: SPACE.sm },
});
