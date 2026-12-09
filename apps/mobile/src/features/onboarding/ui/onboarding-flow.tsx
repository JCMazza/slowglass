/**
 * The onboarding flow (SPEC-030 SG-ONBOARD-001; SPEC-031): Door → age → "Hollis is an AI" → thinking service →
 * naming → personality reading → reading card → Meet Hollis. One route; the steps are the §6.2 state machine. No GLP-1 or health step (A12, SPEC-027).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { FlowEvent } from '../model/flow';
import { ONBOARDING_CONFIG, type OnboardingConfig } from '../model/onboarding-config';
import {
  firstUnanswered,
  isComplete,
  QUESTIONS,
  readCard,
  type Answers,
  type Question,
} from '../model/reading';
import { AgeGateScreen } from './age-gate-screen';
import { ClosedScreen } from './closed-screen';
import { DisclosureScreen } from './disclosure-screen';
import { DoorScreen } from './door-screen';
import { MeetScreen } from './meet-screen';
import { NamingScreen } from './naming-screen';
import { ReadingCardScreen } from './reading-card-screen';
import { ReadingScreen } from './reading-screen';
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

/**
 * Reading answers and the question on screen. A pick is stored before the next question shows
 * (SG-ONBOARD-012); after the last one the flow moves to the card. Returns `pick` and `back`.
 */
function useReading(initial: Answers, store: OnboardingStore, finish: () => Promise<boolean>) {
  const { logger } = useDeps();
  const [answers, setAnswers] = useState<Answers>(initial);
  const [index, setIndex] = useState(() => Math.min(firstUnanswered(initial), QUESTIONS.length - 1));
  const [problem, setProblem] = useState(false);
  // One pick at a time: a second tap while a write is in flight is ignored, so no stale set overwrites another.
  const busy = useRef(false);
  const pick = useCallback(
    async (q: Question, answerId: string) => {
      if (busy.current) return;
      busy.current = true;
      const next: Answers = { ...answers, [q.id]: answerId };
      // Shown at once and kept on a failed write, so the pick stays marked (SG-ERR-025); the next pick saves it.
      setAnswers(next);
      const saved = await store.saveAnswers(next);
      const at = QUESTIONS.findIndex((x) => x.id === q.id);
      if (!saved.ok) logger.error(saved.error);
      else if (at < QUESTIONS.length - 1) setIndex(at + 1);
      else if (firstUnanswered(next) < QUESTIONS.length) setIndex(firstUnanswered(next));
      const moved = saved.ok && (at < QUESTIONS.length - 1 || !isComplete(next) || (await finish()));
      setProblem(!moved);
      busy.current = false;
    },
    [answers, store, logger, finish],
  );
  const back = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1));
  }, []);
  return { answers, index, problem, pick, back };
}

/** Reading → card → Meet (SPEC-031). */
function ReadingSteps({
  step,
  name,
  reading,
  advance,
}: {
  readonly step: 'reading' | 'card' | 'meet';
  readonly name: string;
  readonly reading: ReturnType<typeof useReading>;
  readonly advance: (event: FlowEvent) => Promise<boolean>;
}) {
  switch (step) {
    case 'reading':
      return (
        <ReadingScreen
          name={name}
          index={reading.index}
          answers={reading.answers}
          onPick={(q, a) => void reading.pick(q, a)}
          onBack={reading.back}
        />
      );
    case 'card': {
      const card = readCard(reading.answers);
      // The store never resumes here without a complete reading; this guard only satisfies the types.
      if (card === null) return null;
      return <ReadingCardScreen name={name} card={card} onContinue={() => void advance({ type: 'MEET' })} />;
    }
    case 'meet':
      return <MeetScreen name={name} onContinue={() => void advance({ type: 'FINISH' })} />;
  }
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
  useEffect(() => {
    if (flow.step === 'done') onDone();
  }, [flow.step, onDone]);
  const reading = useReading(snapshot.answers, store, () => advance({ type: 'READ' }));
  const problem =
    flow.problem || reading.problem ? <Text tone="problem">{t('errors.UNK-03.body')}</Text> : null;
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
    case 'reading':
    case 'card':
    case 'meet':
      return (
        <>
          <ReadingSteps step={flow.step} name={flow.name} reading={reading} advance={advance} />
          {problem}
        </>
      );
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
