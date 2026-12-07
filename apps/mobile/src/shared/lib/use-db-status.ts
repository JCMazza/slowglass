/**
 * Encrypted-DB readiness for screens. `openDb` is memoized by the composition root, so every caller
 * shares one bootstrap. Errors surface as a storage code only (never a message).
 */
import { useEffect, useState } from 'react';
import type { StorageCode } from '@slowglass/core';
import type { DbReady } from '@slowglass/storage';
import { useDeps } from './deps';

export type DbState =
  | { readonly status: 'opening' }
  | { readonly status: 'ready'; readonly db: DbReady }
  | { readonly status: 'failed'; readonly code: StorageCode };

export function useDbStatus(): DbState {
  const { openDb } = useDeps();
  const [state, setState] = useState<DbState>({ status: 'opening' });
  useEffect(() => {
    let live = true;
    void openDb().then((r) => {
      if (live) setState(r.ok ? { status: 'ready', db: r.value } : { status: 'failed', code: r.error.code });
    });
    return () => {
      live = false;
    };
  }, [openDb]);
  return state;
}
