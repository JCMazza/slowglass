/**
 * The Pane (SPEC-030 SG-CHAT-001..006): correspondence with Hollis over the encrypted outbox. The crisis
 * card opens in the same update as a flagged send, before any network call, and needs nothing but bundled
 * copy (SG-SAFE-002, SG-NET-040). One SG-CRS-008 line at most per screen (SG-ERR-010).
 */
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import type { SqlDriver } from '@slowglass/core';
import { useSql } from '../../../shared/lib/index';
import type { CloudNotice } from '../../privacy/index';
import { t } from '../../../shared/i18n/index';
import { CrisisCard, NotebookClosed, NotebookOpening, SPACE, Text, useTheme } from '../../../shared/ui/index';
import { Composer } from './composer';
import { LetterView, WritingLetter } from './letter-view';
import { NoticeView } from './notice-view';
import { PaneHeader } from './pane-header';
import { usePane } from './use-pane';

export interface PaneScreenProps {
  /** Hollis's name (the person may have renamed him). */
  readonly name: string;
  /** Legal name of the recipient that answers letters, for the off-the-record copy. */
  readonly recipient: string;
  /**
   * Every recipient of the chat route with the notice version shown today (SG-CHAT-007). A wired model is
   * asked only while the ledger holds a current `granted` decision for one of them; an empty list never is.
   */
  readonly cloudNotices: readonly CloudNotice[];
}

function PaneBody({ sql, name, recipient, cloudNotices }: PaneScreenProps & { readonly sql: SqlDriver }) {
  const { color } = useTheme();
  const p = usePane(sql, name, cloudNotices);
  const notice = p.notice;
  // The card renders below the letters, so on a long Pane it opens off screen: bring it into view (SG-SAFE-002).
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (!p.crisisOpen) return;
    const id = requestAnimationFrame(() => {
      scroll.current?.scrollToEnd({ animated: false });
    });
    return () => {
      cancelAnimationFrame(id);
    };
  }, [p.crisisOpen]);
  return (
    <View style={[styles.root, { backgroundColor: color.surface.ground }]} testID="pane">
      <ScrollView ref={scroll} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <PaneHeader name={name} recipient={recipient} />
        {p.letters.length === 0 && p.streaming === null ? (
          <Text variant="body" tone="secondary">
            {t('pane.empty')}
          </Text>
        ) : null}
        {p.letters.map((l) => (
          <LetterView key={l.uid} letter={l} name={name} />
        ))}
        {/* Card before the reply streams in (F19), so new text lands below it, not over it. */}
        {p.crisisOpen ? (
          <CrisisCard
            testID="pane-crisis-card"
            onClose={() => {
              p.setCrisisOpen(false);
            }}
          />
        ) : null}
        {p.streaming === null ? null : <WritingLetter text={p.streaming} name={name} />}
        {notice === null ? null : (
          <NoticeView notice={notice} showCrisisLine={!p.crisisOpen} onRetry={() => void p.retry()} />
        )}
      </ScrollView>
      <View style={styles.composer}>
        {p.drafts === null ? null : <Composer name={name} drafts={p.drafts} onSend={p.send} />}
      </View>
    </View>
  );
}

export function PaneScreen(props: PaneScreenProps) {
  const db = useSql();
  switch (db.status) {
    case 'opening':
      return <NotebookOpening />;
    case 'failed':
      return <NotebookClosed code={db.code} />;
    case 'ready':
      return <PaneBody {...props} sql={db.sql} />;
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { gap: SPACE.md, padding: SPACE.lg, paddingTop: SPACE.xxl },
  composer: { padding: SPACE.lg, paddingTop: SPACE.sm },
});
