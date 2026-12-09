/**
 * The progress UI hook: subscribes a component to the model download (useSyncExternalStore, so React
 * re-renders only when the state object changes, ~200 times per download at most).
 */
import { useSyncExternalStore } from 'react';
import type { DownloadState, ModelDownload } from './download';

export function useModelDownload(download: ModelDownload): DownloadState {
  return useSyncExternalStore(download.subscribe, download.getSnapshot, download.getSnapshot);
}

/** Whole-percent progress for a bar or a screen reader, or null when there is no transfer to show. */
export function progressPercent(s: DownloadState): number | null {
  if (s.phase === 'downloading' || s.phase === 'paused' || s.phase === 'waiting-for-wifi') {
    return Math.floor((s.doneBytes / s.totalBytes) * 100);
  }
  return s.phase === 'verifying' || s.phase === 'ready' ? 100 : null;
}
