/**
 * The onboarding flow (SPEC-030 SG-ONBOARD-001): Door → age → "Hollis is an AI" → thinking service → naming →
 * Sitting. One route; the steps are the §6.2 state machine. No GLP-1 or health step (A12, SPEC-027).
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Decision } from '@slowglass/contracts/privacy';
import type { SqlDriver } from '@slowglass/core';
import { createIdGen, noAgeSignal, useDeps } from '../../../shared/lib/index';
import { LOCALE, t } from '../../../shared/i18n/index';
import { NotebookClosed, NotebookOpening, Text } from '../../../shared/ui/index';
import {
  createSqlConsentWriter,
  type OnboardingSnapshot,
  type OnboardingStore,
} from '../data/onboarding-store';
import type { AgeGateRecord } from '../model/age';
import { noticeVersion } from '../model/notice';
import { ONBOARDING_CONFIG, type OnboardingConfig } from '../model/onboarding-config';
import { AgeGateScreen } from './age-gate-screen';
import { ClosedScreen } from './closed-screen';
import { DisclosureScreen } from './disclosure-screen';
import { DoorScreen } from './door-screen';
import { NamingScreen } from './naming-screen';
import { SittingScreen } from './sitting-screen';
import { ThinkingScreen } from './thinking-screen';
import { useFlow, useOnboardingSnapshot } from './use-onboarding';

export interface OnboardingFlowProps {
  /** Called once onboarding is complete (the route opens the Pane). */
  readonly onDone: () => void;
  readonly config?: OnboardingConfig;
}

function useConsent(sql: SqlDriver, config: OnboardingConfig) {
  const { clock, logger } = useDeps();
  const writer = useMemo(() => createSqlConsentWriter(sql, { ids: createIdGen(clock), clock }), [sql, clock]);
  return useCallback(
    async (decision: Exclude<Decision, 'withdrawn'>): Promise<boolean> => {
      for (const { recipient } of config.recipients) {
        const r = await writer.record({
          purpose: 'ai.cloud',
          recipient_id: recipient.id,
          decision,
          notice_version: noticeVersion(config.noticeTemplateVersion, recipient),
          policy_version: config.policyVersion,
          surface: 'onboarding',
          locale: LOCALE,
        });
        if (!r.ok) {
          logger.error(r.error);
          return false;
        }
      }
      return true;
    },
    [writer, config, logger],
  );
}

interface StepsProps extends OnboardingFlowProps {
  readonly snapshot: OnboardingSnapshot;
  readonly store: OnboardingStore;
  readonly sql: SqlDriver;
}

function Steps({ snapshot, store, sql, onDone, config = ONBOARDING_CONFIG }: StepsProps) {
  const { clock, ageSignal = noAgeSignal } = useDeps();
  const flow = useFlow(snapshot, store);
  const recordConsent = useConsent(sql, config);
  const { advance } = flow;
  const now = useCallback(() => new Date(clock.now()), [clock]);
  const onAge = useCallback(
    (rec: Omit<AgeGateRecord, 'checkedAt'>) => {
      const save = async () => (await store.saveAgeGate({ ...rec, checkedAt: clock.now() })).ok;
      void advance({ type: rec.gate === 'adult' ? 'AGE_ADULT' : 'AGE_MINOR' }, save);
    },
    [advance, store, clock],
  );
  // Once only: the route's onDone navigates (replace home, push the Pane), so a re-render with a fresh
  // callback must not push a second Pane.
  const finished = useRef(false);
  useEffect(() => {
    if (flow.step !== 'done' || finished.current) return;
    finished.current = true;
    onDone();
  }, [flow.step, onDone]);
  const problem = flow.problem ? <Text tone="problem">{t('errors.UNK-03.body')}</Text> : null;
  switch (flow.step) {
    case 'door':
      return <DoorScreen door={config.door} onEnter={() => void advance({ type: 'ENTER' })} />;
    case 'age':
      return <AgeGateScreen signal={ageSignal} now={now} onDecided={onAge} />;
    case 'closed': {
      const lift = async () =>
        (await store.saveAgeGate({ gate: 'adult', source: 'os', checkedAt: clock.now() })).ok;
      const onAdult = () => void advance({ type: 'RECHECK_ADULT' }, lift);
      return <ClosedScreen signal={ageSignal} supportEmail={config.supportEmail} onAdult={onAdult} />;
    }
    case 'disclosure':
      return <DisclosureScreen onAck={() => void advance({ type: 'ACK' })} />;
    case 'thinking':
      return (
        <ThinkingScreen
          recipients={config.recipients}
          onDecide={(d) => advance({ type: 'DECIDED' }, () => recordConsent(d))}
        />
      );
    case 'naming': {
      const onName = (n: string) => {
        void advance({ type: 'NAMED' }, async () => (await store.saveName(n)).ok).then((moved) => {
          if (moved) flow.setName(n);
        });
      };
      return (
        <>
          <NamingScreen name={flow.name} onName={onName} />
          {problem}
        </>
      );
    }
    case 'sitting':
      return <SittingScreen name={flow.name} onFinish={() => void advance({ type: 'FINISH' })} />;
    case 'done':
      return null;
  }
}

export function OnboardingFlow(props: OnboardingFlowProps) {
  const state = useOnboardingSnapshot();
  switch (state.status) {
    case 'loading':
      return <NotebookOpening />;
    case 'failed':
      return <NotebookClosed code={state.code} />;
    case 'ready':
      return <Steps {...props} snapshot={state.snapshot} store={state.store} sql={state.sql} />;
  }
}
