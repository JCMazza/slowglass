/**
 * Onboarding state over the encrypted DB (SPEC-030 §6.2). Loads the saved step, then advances only along
 * declared edges; each step is persisted before it is shown (SG-ONBOARD-004), so a restart resumes there.
 * A failed write leaves the person on the current step with everything they entered (SG-ERR-025).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SqlDriver, StorageCode } from '@slowglass/core';
import { useDeps, useSql } from '../../../shared/lib/index';
import {
  createOnboardingStore,
  type OnboardingSnapshot,
  type OnboardingStore,
} from '../data/onboarding-store';
import { transition, type FlowEvent, type Step } from '../model/flow';

export type OnboardingState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly code: StorageCode }
  | {
      readonly status: 'ready';
      readonly snapshot: OnboardingSnapshot;
      readonly store: OnboardingStore;
      readonly sql: SqlDriver;
    };

/** Loads the saved onboarding snapshot once the DB is open. */
export function useOnboardingSnapshot(): OnboardingState {
  const { clock, logger } = useDeps();
  const db = useSql();
  const sql = db.status === 'ready' ? db.sql : null;
  const store = useMemo(() => (sql === null ? null : createOnboardingStore(sql, clock)), [sql, clock]);
  const [state, setState] = useState<OnboardingState>({ status: 'loading' });
  useEffect(() => {
    if (store === null || sql === null) return;
    let live = true;
    void store.load().then((r) => {
      if (!live) return;
      if (r.ok) setState({ status: 'ready', snapshot: r.value, store, sql });
      else {
        logger.error(r.error);
        setState({ status: 'failed', code: r.error.code });
      }
    });
    return () => {
      live = false;
    };
  }, [store, sql, logger]);
  if (db.status === 'failed') return db;
  return state;
}

/** The current step plus `advance(event, persist?)`; `persist` runs before the step changes. */
export function useFlow(initial: OnboardingSnapshot, store: OnboardingStore) {
  const { logger } = useDeps();
  const [step, setStep] = useState<Step>(initial.step);
  const [name, setName] = useState(initial.name);
  const [problem, setProblem] = useState(false);
  const advance = useCallback(
    async (event: FlowEvent, persist?: () => Promise<boolean>): Promise<boolean> => {
      const next = transition(step, event);
      if (next === null) return false;
      if (persist !== undefined && !(await persist())) {
        setProblem(true);
        return false;
      }
      const saved = await store.saveStep(next);
      if (!saved.ok) {
        logger.error(saved.error);
        setProblem(true);
        return false;
      }
      setProblem(false);
      setStep(next);
      return true;
    },
    [step, store, logger],
  );
  return { step, name, setName, problem, advance };
}
