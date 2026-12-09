/**
 * The Notebook (SPEC-030 SG-MEM-001..003; SPEC-035). What Hollis keeps about the person, each note showing
 * where it came from, pencil or ink and the day it was written down, with Amend, Press, Strike and Forget.
 * Pressed notes come first; the reading answers are shown read only; crossed-out notes sit at the end with
 * Forget as their only action. The crisis line sits above every route (app/_layout.tsx).
 */
import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View } from 'react-native';
import type { SqlDriver } from '@slowglass/core';
import { useSql } from '../../../shared/lib/index';
import { t } from '../../../shared/i18n/index';
import {
  Divider,
  Heading,
  Icon,
  NotebookClosed,
  NotebookOpening,
  Pane,
  SPACE,
  Text,
  useTheme,
} from '../../../shared/ui/index';
import type { NoteView } from '../data/notebook-store';
import { nb } from '../model/notebook-copy';
import { NoteCard } from './note-card';
import { useNotebook, type Notebook } from './use-notebook';

const FROM = {
  typed: 'notebook.from.typed',
  pasted: 'notebook.from.pasted',
  ocr: 'notebook.from.ocr',
  tool: 'notebook.from.tool',
} as const;

export function noteDetail(n: Pick<NoteView, 'ink' | 'provenance' | 'recorded_at'>, locale: string): string {
  const date = new Date(n.recorded_at).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return t('notebook.detail', {
    ink: t(n.ink === 'ink' ? 'notebook.ink' : 'notebook.pencil'),
    from: t(FROM[n.provenance]),
    date,
  });
}

function Section({
  title,
  caption,
  children,
  testID,
}: {
  readonly title: string;
  readonly caption?: string;
  readonly children: ReactNode;
  readonly testID: string;
}) {
  return (
    <View style={styles.section} testID={testID}>
      <Divider tone="brass" spacing="xs" />
      <View accessible accessibilityRole="header" accessibilityLabel={title}>
        <Text variant="label" tone="secondary">
          {title}
        </Text>
      </View>
      {caption === undefined ? null : (
        <Text variant="caption" tone="secondary">
          {caption}
        </Text>
      )}
      <View style={styles.list}>{children}</View>
    </View>
  );
}

function Cards({
  notes,
  book,
  name,
  struck = false,
}: {
  readonly notes: readonly NoteView[];
  readonly book: Notebook;
  readonly name: string;
  readonly struck?: boolean;
}) {
  return notes.map((n) => (
    <NoteCard
      key={n.uid}
      note={n}
      detail={noteDetail(n, 'en-US')}
      name={name}
      struck={struck}
      busy={book.busy}
      canTombstone={book.canTombstone}
      onAmend={(text) => book.amend(n.uid, text)}
      onPress={(p) => book.press(n.uid, p)}
      onStrike={() => book.strike(n.uid)}
      onForget={() => book.forget(n.uid)}
    />
  ));
}

function Reading({ lines }: { readonly lines: readonly string[] }) {
  const { color } = useTheme();
  return (
    <Pane elevation="card" padding="md">
      <View style={styles.reading}>
        {lines.map((line) => (
          <View key={line} style={styles.readingLine}>
            <View style={[styles.dot, { backgroundColor: color.precious.amber }]} />
            <Text variant="letter" style={styles.flex}>
              {line}
            </Text>
          </View>
        ))}
      </View>
    </Pane>
  );
}

const OUTCOME_LINE = {
  problem: 'writeProblem',
  gone: 'gone',
  struck: 'struck',
  forgotten: 'forgotten',
} as const;

/** The line after an action. A polite live region (Android) plus an announcement (iOS), so it is heard. */
function Outcome({ book }: { readonly book: Notebook }) {
  const line = book.outcome === null ? null : nb(OUTCOME_LINE[book.outcome]);
  useEffect(() => {
    if (line !== null) AccessibilityInfo.announceForAccessibility(line);
  }, [line, book.data]);
  if (line === null) return null;
  const plain = book.outcome === 'problem' || book.outcome === 'gone';
  return (
    <View accessibilityLiveRegion="polite" testID="notebook-outcome">
      <Text variant={plain ? 'body' : 'letter'} tone={book.outcome === 'problem' ? 'problem' : 'secondary'}>
        {line}
      </Text>
    </View>
  );
}

function Notes({ sql, name }: { readonly sql: SqlDriver; readonly name: string }) {
  const book = useNotebook(sql);
  const d = book.data;
  if (d === null) return <NotebookOpening />;
  const pressed = d.notes.filter((n) => n.pressed);
  const rest = d.notes.filter((n) => !n.pressed);
  const blank = d.notes.length === 0 && d.struck.length === 0 && d.reading.length === 0;
  return (
    <View style={styles.list}>
      <Outcome book={book} />
      {blank ? (
        <Pane elevation="card" padding="lg" testID="notebook-empty">
          <View style={styles.empty}>
            <Icon name="fern" size={32} tone="primary" />
            <Text variant="letter">{nb('empty')}</Text>
          </View>
        </Pane>
      ) : null}
      {pressed.length > 0 ? (
        <Section
          title={nb('pressedTitle')}
          caption={nb('pressedCaption', { name })}
          testID="notebook-pressed"
        >
          <Cards notes={pressed} book={book} name={name} />
        </Section>
      ) : null}
      {rest.length > 0 ? (
        <Section title={nb('notesTitle')} testID="notebook-notes">
          <Cards notes={rest} book={book} name={name} />
        </Section>
      ) : null}
      {d.reading.length > 0 ? (
        <Section title={nb('readingTitle')} caption={nb('readingCaption')} testID="notebook-reading">
          <Reading lines={d.reading} />
        </Section>
      ) : null}
      {d.struck.length > 0 ? (
        <Section title={nb('struckTitle')} caption={nb('struckCaption', { name })} testID="notebook-struck">
          <Cards notes={d.struck} book={book} name={name} struck />
        </Section>
      ) : null}
    </View>
  );
}

export function NotebookScreen({ name }: { readonly name: string }) {
  const { color } = useTheme();
  const db = useSql();
  if (db.status === 'opening') return <NotebookOpening />;
  if (db.status === 'failed') return <NotebookClosed code={db.code} />;
  return (
    <ScrollView
      style={{ backgroundColor: color.surface.ground }}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      testID="notebook"
    >
      <Heading level="title">{t('notebook.title')}</Heading>
      <Text variant="body" tone="secondary">
        {nb('subtitle', { name })}
      </Text>
      <Notes sql={db.sql} name={name} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: SPACE.md, padding: SPACE.lg, paddingTop: SPACE.xxl },
  list: { gap: SPACE.md },
  section: { gap: SPACE.sm },
  reading: { gap: SPACE.sm },
  readingLine: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.sm },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 9 },
  flex: { flex: 1 },
  empty: { gap: SPACE.md, alignItems: 'flex-start' },
});
