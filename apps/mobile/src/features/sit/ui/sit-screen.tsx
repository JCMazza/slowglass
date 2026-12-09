/**
 * Sit with Hollis (SPEC-033): choose a length and, if you like, name the task; Hollis sits with you inside a
 * soft ring of time; one check-in at halfway; a quiet end with his happy pose and one line. No counts, no
 * streaks, no scores (SG-GAME-201). The crisis line belongs to the root layout and is never covered here
 * (SG-RITUAL-210). Navigation is the route's job: this screen only calls `onWrite` and `onHome`.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useDeps, useSql } from '../../../shared/lib/index';
import {
  Button,
  Heading,
  RADIUS,
  SPACE,
  Text,
  TextField,
  useTheme,
  type TextFieldHandle,
} from '../../../shared/ui/index';
import { loadSitDraft, SIT_DRAFT_KEY, sitDraftStore, sitTask } from '../data/sit-memory';
import { lengthLabel, sitCopy } from '../model/sit-copy';
import { SIT_LENGTHS, type SitMinutes } from '../model/sitting';
import { HollisFigure } from './hollis-figure';
import { TimeRing } from './time-ring';
import { useSit, type SitView } from './use-sit';

export interface SitScreenProps {
  /** Hollis's name (the person may have renamed him). */
  readonly name: string;
  /** Open the Pane to write to Hollis about the sit. */
  readonly onWrite: () => void;
  /** Go back home. */
  readonly onHome: () => void;
}

const RING = 280;
const FIGURE = 176;
const MIN_TARGET = SPACE.xxxl;

/** The task-text DraftStore: memory always, plus the `draft` row once the DB is open (SG-RITUAL-202). */
function useSitDrafts() {
  const { clock, logger } = useDeps();
  const db = useSql();
  const sql = db.status === 'ready' ? db.sql : null;
  const [loaded, setLoaded] = useState(db.status === 'failed');
  useEffect(() => {
    if (sql === null) {
      if (db.status === 'failed') setLoaded(true);
      return undefined;
    }
    let live = true;
    void loadSitDraft(sql).then(() => {
      if (live) setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [sql, db.status]);
  const store = useMemo(
    () =>
      sitDraftStore(sql, {
        now: () => clock.now(),
        onError: (e) => {
          logger.error(e);
        },
      }),
    [sql, clock, logger],
  );
  return loaded ? store : null;
}

function LengthChoice({
  value,
  onChange,
}: {
  readonly value: SitMinutes;
  readonly onChange: (m: SitMinutes) => void;
}) {
  const { color } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={sitCopy('lengthLabel')} style={styles.lengths}>
      {SIT_LENGTHS.map((m) => {
        const on = m === value;
        return (
          <Pressable
            key={m}
            accessibilityRole="radio"
            accessibilityLabel={lengthLabel(m)}
            accessibilityState={{ checked: on }}
            onPress={() => {
              onChange(m);
            }}
            style={[
              styles.length,
              {
                backgroundColor: on ? color.accent.pigment : color.surface.card,
                borderColor: on ? color.text.primary : color.line.control,
              },
            ]}
            testID={`sit-length-${String(m)}`}
          >
            <Text variant="action">{lengthLabel(m)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Choosing({ name, sit }: { readonly name: string; readonly sit: SitView }) {
  const drafts = useSitDrafts();
  const field = useRef<TextFieldHandle>(null);
  const [minutes, setMinutes] = useState<SitMinutes>(25);
  return (
    <>
      <HollisFigure pose="wave" size={FIGURE} label={name} />
      <Heading level="title">{sitCopy('chooseTitle')}</Heading>
      <Text variant="letter">{sitCopy('chooseLine')}</Text>
      {drafts === null ? null : (
        <TextField
          ref={field}
          label={sitCopy('taskLabel')}
          hint={sitCopy('taskHint')}
          draft={{ key: SIT_DRAFT_KEY, store: drafts }}
          testID="sit-task"
        />
      )}
      <Text variant="label" tone="secondary">
        {sitCopy('lengthLabel')}
      </Text>
      <LengthChoice value={minutes} onChange={setMinutes} />
      <Button
        label={sitCopy('start')}
        onPress={() => {
          // Save the task now, so the sitting screen shows it on its first frame.
          field.current?.flush();
          sit.start(minutes);
        }}
        testID="sit-start"
      />
    </>
  );
}

/** Reads `text` aloud once when the view appears: TalkBack does not reliably read a live region that mounts. */
function useAnnounce(text: string) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}

function Card({
  children,
  announce,
  testID,
}: {
  readonly children: ReactNode;
  readonly announce: string;
  readonly testID: string;
}) {
  const { color } = useTheme();
  useAnnounce(announce);
  return (
    <View
      style={[styles.card, { backgroundColor: color.surface.card, borderColor: color.line.hairline }]}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      {children}
    </View>
  );
}

function Sitting({ name, sit }: { readonly name: string; readonly sit: SitView }) {
  const task = sitTask();
  const line = sit.sitting?.stillGoing === true ? sitCopy('stillGoingReply') : sitCopy('sittingLine');
  return (
    <>
      <View style={styles.center}>
        <TimeRing progress={sit.progress} size={RING}>
          <HollisFigure pose="idle" size={FIGURE} label={name} />
        </TimeRing>
      </View>
      {task === '' ? null : (
        <Text variant="body" tone="secondary" testID="sit-task-line">
          {sitCopy('sittingTask', { task })}
        </Text>
      )}
      {sit.phase === 'check-in' ? (
        <Card testID="sit-check-in" announce={sitCopy('checkInLine')}>
          <Text variant="letter">{sitCopy('checkInLine')}</Text>
          <Button label={sitCopy('stillGoing')} onPress={sit.stillGoing} testID="sit-still-going" />
          <Button
            label={sitCopy('doneEarly')}
            variant="secondary"
            onPress={sit.doneEarly}
            testID="sit-done-early"
          />
          <Button label={sitCopy('needBreak')} variant="quiet" onPress={sit.needBreak} testID="sit-break" />
        </Card>
      ) : null}
      {sit.phase === 'resting' ? (
        <Card testID="sit-resting" announce={sitCopy('restingLine')}>
          <Text variant="letter">{sitCopy('restingLine')}</Text>
          <Button label={sitCopy('backToIt')} onPress={sit.resume} testID="sit-back" />
        </Card>
      ) : null}
      {sit.phase === 'sitting' ? <Text variant="letter">{line}</Text> : null}
      {sit.phase === 'check-in' ? null : (
        <Button label={sitCopy('doneEarly')} variant="quiet" onPress={sit.doneEarly} testID="sit-stop" />
      )}
    </>
  );
}

function Done({ name, sit, onWrite, onHome }: SitScreenProps & { readonly sit: SitView }) {
  const early = sit.sitting?.endedEarly === true;
  const line = early ? sitCopy('doneEarlyLine') : sitCopy('doneLine');
  useAnnounce(`${sitCopy('doneTitle')} ${line}`);
  // Leaving clears the finished sit (useSit, on unmount), so the screen stays as it is during the transition.
  return (
    <View style={styles.done} testID="sit-done">
      <View style={styles.center}>
        <HollisFigure pose="happy" size={FIGURE} label={name} />
      </View>
      <Heading level="title">{sitCopy('doneTitle')}</Heading>
      <Text variant="letter">{line}</Text>
      <Button label={sitCopy('writeTo', { name })} icon="send" onPress={onWrite} testID="sit-write" />
      <Button label={sitCopy('home')} variant="secondary" onPress={onHome} testID="sit-home" />
    </View>
  );
}

export function SitScreen(props: SitScreenProps) {
  const { color } = useTheme();
  const sit = useSit();
  return (
    <ScrollView
      style={{ backgroundColor: color.surface.ground }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      testID="sit-screen"
    >
      {sit.phase === 'choosing' ? <Choosing name={props.name} sit={sit} /> : null}
      {sit.phase === 'done' ? <Done {...props} sit={sit} /> : null}
      {sit.phase !== 'choosing' && sit.phase !== 'done' ? <Sitting name={props.name} sit={sit} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: SPACE.lg, padding: SPACE.xl, paddingTop: SPACE.xxxl },
  center: { alignItems: 'center' },
  done: { gap: SPACE.lg },
  lengths: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  length: {
    alignItems: 'center',
    borderRadius: RADIUS.control,
    borderWidth: 2,
    flexGrow: 1,
    justifyContent: 'center',
    minHeight: MIN_TARGET,
    paddingHorizontal: SPACE.md,
  },
  card: { borderRadius: RADIUS.paper, borderWidth: 1, gap: SPACE.sm, padding: SPACE.lg },
});
