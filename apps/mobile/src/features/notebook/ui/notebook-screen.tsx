/**
 * The Notebook, read only (SPEC-030 SG-MEM-001..003). Each note shows where it came from (typed, pasted, a
 * photo or an errand), pencil or ink, and the day it was written down. Amend, Strike, Press and search come
 * with the memory slice.
 */
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { SqlDriver } from '@slowglass/core';
import { useDeps, useSql } from '../../../shared/lib/index';
import { t } from '../../../shared/i18n/index';
import {
  Heading,
  NotebookClosed,
  NotebookOpening,
  Pane,
  SPACE,
  Text,
  useTheme,
} from '../../../shared/ui/index';
import { listCurrentNotes, type NoteView } from '../data/notebook-store';

const FROM = {
  typed: 'notebook.from.typed',
  pasted: 'notebook.from.pasted',
  ocr: 'notebook.from.ocr',
  tool: 'notebook.from.tool',
} as const;

export function noteDetail(n: NoteView, locale: string): string {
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

function NoteCard({ note }: { readonly note: NoteView }) {
  const detail = noteDetail(note, 'en-US');
  return (
    <Pane
      elevation="card"
      padding="md"
      accessibilityLabel={`${note.text}. ${detail}`}
      testID={`note-${note.uid}`}
    >
      <Text variant="letter" tone={note.ink === 'ink' ? 'primary' : 'secondary'}>
        {note.text}
      </Text>
      <Text variant="caption" tone="secondary">
        {detail}
      </Text>
    </Pane>
  );
}

type Load =
  { readonly status: 'loading' } | { readonly status: 'ready'; readonly notes: readonly NoteView[] };

function Notes({ sql, name }: { readonly sql: SqlDriver; readonly name: string }) {
  const { logger } = useDeps();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    void listCurrentNotes(sql).then((r) => {
      if (!live) return;
      if (!r.ok) logger.error(r.error);
      setLoad({ status: 'ready', notes: r.ok ? r.value : [] });
    });
    return () => {
      live = false;
    };
  }, [sql, logger]);
  if (load.status === 'loading') return <NotebookOpening />;
  return (
    <View style={styles.list}>
      {load.notes.length === 0 ? (
        <Text variant="body" tone="secondary" testID="notebook-empty">
          {t('notebook.empty', { name })}
        </Text>
      ) : (
        load.notes.map((n) => <NoteCard key={n.uid} note={n} />)
      )}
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
      testID="notebook"
    >
      <Heading level="title">{t('notebook.title')}</Heading>
      <Text variant="body" tone="secondary">
        {t('notebook.subtitle', { name })}
      </Text>
      <Notes sql={db.sql} name={name} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: SPACE.md, padding: SPACE.lg, paddingTop: SPACE.xxl },
  list: { gap: SPACE.md },
});
