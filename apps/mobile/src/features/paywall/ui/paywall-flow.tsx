/**
 * Paywall before the payoff, then the ask to write (SPEC-033 §6.2): plate → write → `onDone` (home).
 * Everything is local: the preview start and the notice choice go to the encrypted DB, and nothing here
 * touches the network (SG-BILL-007). The actions wait while the DB is still opening, so a tap is never
 * dropped. If the DB cannot open or a write is rejected, the storage code is logged and the person carries
 * on (SG-BILL-006): a preview is generous by design, and the notice choice lives in the phone's Settings.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AsyncResult, StorageCode, StorageError } from '@slowglass/core';
import { useDeps, useSql } from '../../../shared/lib/index';
import { createPaywallStore, type NotifyChoice, type PaywallStore } from '../data/paywall-store';
import { PAYWALL_CONFIG, type PaywallConfig } from '../model/paywall-config';
import { PlateScreen } from './plate-screen';
import { WriteScreen } from './write-screen';

export interface PaywallFlowProps {
  /** Opens home once the write ask is answered. */
  readonly onDone: () => void;
  readonly config?: PaywallConfig;
}

type Step = 'plate' | 'write';

type StoreState =
  | { readonly status: 'opening' }
  | { readonly status: 'ready'; readonly store: PaywallStore }
  | { readonly status: 'failed'; readonly code: StorageCode };

function usePaywallStore(): StoreState {
  const { clock } = useDeps();
  const db = useSql();
  const sql = db.status === 'ready' ? db.sql : null;
  const store = useMemo(() => (sql === null ? null : createPaywallStore(sql, clock)), [sql, clock]);
  if (db.status === 'failed') return db;
  return store === null ? { status: 'opening' } : { status: 'ready', store };
}

function useHollisName(state: StoreState): string {
  const { logger } = useDeps();
  const store = state.status === 'ready' ? state.store : null;
  const [name, setName] = useState('Hollis');
  useEffect(() => {
    if (store === null) return;
    let live = true;
    void store.loadName().then((r) => {
      if (!live) return;
      if (r.ok) setName(r.value);
      else logger.error(r.error);
    });
    return () => {
      live = false;
    };
  }, [store, logger]);
  return name;
}

/** Runs one store write; a missing DB or a rejected write is logged by code and never blocks the person. */
function useStoreWrite(state: StoreState) {
  const { logger } = useDeps();
  return useCallback(
    async (write: (s: PaywallStore) => AsyncResult<undefined, StorageError>) => {
      if (state.status !== 'ready') {
        logger.error({ kind: 'storage', code: state.status === 'failed' ? state.code : 'NotFound' });
        return;
      }
      const r = await write(state.store);
      if (!r.ok) logger.error(r.error);
    },
    [state, logger],
  );
}

export function PaywallFlow({ onDone, config = PAYWALL_CONFIG }: PaywallFlowProps) {
  const { logger, askNotifyPermission } = useDeps();
  const state = usePaywallStore();
  const name = useHollisName(state);
  const write = useStoreWrite(state);
  const [step, setStep] = useState<Step>('plate');
  const [planNoted, setPlanNoted] = useState(false);
  const [working, setWorking] = useState(false);
  const busy = working || state.status === 'opening';

  const startPreview = useCallback(
    async (then: () => void) => {
      setWorking(true);
      await write((s) => s.startPreview());
      setWorking(false);
      then();
    },
    [write],
  );

  const answer = useCallback(
    async (choose: () => NotifyChoice | Promise<NotifyChoice>) => {
      setWorking(true);
      const choice = await choose();
      await write((s) => s.saveNotifyChoice(choice));
      setWorking(false);
      onDone();
    },
    [write, onDone],
  );

  const askPhone = useCallback(async (): Promise<NotifyChoice> => {
    if (askNotifyPermission === undefined) return 'unavailable'; // TODO(O): wire at the composition root
    const r = await askNotifyPermission();
    if (r.ok) return r.value;
    logger.error(r.error);
    return 'unavailable';
  }, [askNotifyPermission, logger]);

  if (step === 'write')
    return (
      <WriteScreen
        name={name}
        busy={busy}
        onYes={() => void answer(askPhone)}
        onNotNow={() => void answer(() => 'not-now')}
      />
    );
  return (
    <PlateScreen
      name={name}
      config={config}
      planNoted={planNoted}
      busy={busy}
      onPreview={() =>
        void startPreview(() => {
          setStep('write');
        })
      }
      onPlan={() =>
        void startPreview(() => {
          setPlanNoted(true);
        })
      }
      onCarryOn={() => {
        setStep('write');
      }}
    />
  );
}
