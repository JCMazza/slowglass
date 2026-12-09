/**
 * The sit's state for the screen (SPEC-033 §6.2). The record lives in sit-memory so leaving the screen and
 * coming back resumes it (SG-RITUAL-209). `now` is re-read from the injected clock once a second and whenever
 * the app comes back to the foreground (SG-RITUAL-208); the interval only asks for a fresh read, it never
 * counts (SG-RITUAL-203).
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { Clock } from '@slowglass/core';
import { useDeps } from '../../../shared/lib/index';
import { sitMemory } from '../data/sit-memory';
import {
  backToIt,
  endEarly,
  keepGoing,
  phaseAt,
  progress,
  startSit,
  takeBreak,
  type Sitting,
  type SitMinutes,
  type SitPhase,
} from '../model/sitting';

const REFRESH_MS = 1000;

export interface SitView {
  /** 'choosing' before a sit starts; otherwise the derived phase. */
  readonly phase: SitPhase | 'choosing';
  readonly progress: number;
  readonly sitting: Sitting | null;
  readonly start: (minutes: SitMinutes) => void;
  readonly stillGoing: () => void;
  readonly needBreak: () => void;
  readonly resume: () => void;
  readonly doneEarly: () => void;
}

/** While `live`, re-reads the clock once a second and when the app comes back to the foreground. */
function useRefresh(live: boolean, clock: Clock, setNow: (at: number) => void): void {
  useEffect(() => {
    if (!live) return undefined;
    const refresh = () => {
      setNow(clock.now());
    };
    const timer = setInterval(refresh, REFRESH_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [live, clock, setNow]);
}

export function useSit(): SitView {
  const { clock } = useDeps();
  const [sitting, setSittingState] = useState<Sitting | null>(() => sitMemory.get());
  const [now, setNow] = useState<number>(() => clock.now());

  const setSitting = useCallback((next: Sitting | null) => {
    sitMemory.set(next);
    setSittingState(next);
  }, []);

  const phase = sitting === null ? 'choosing' : phaseAt(sitting, now);
  const live = phase !== 'choosing' && phase !== 'done';

  useRefresh(live, clock, setNow);

  // Leaving the screen after the sit is over (Write, Home, Android back, anything) ends it: the next visit starts
  // fresh. A sit still running is kept, so coming back resumes it (SG-RITUAL-209).
  useEffect(
    () => () => {
      const s = sitMemory.get();
      if (s !== null && phaseAt(s, clock.now()) === 'done') sitMemory.set(null);
    },
    [clock],
  );

  // The record and `now` change together, so each action reads the clock once.
  const act = useCallback(
    (f: (s: Sitting, at: number) => Sitting) => {
      const at = clock.now();
      const s = sitMemory.get();
      if (s === null) return;
      setNow(at);
      setSitting(f(s, at));
    },
    [clock, setSitting],
  );

  return {
    phase,
    progress: sitting === null ? 0 : progress(sitting, now),
    sitting,
    start: (minutes) => {
      const at = clock.now();
      setNow(at);
      setSitting(startSit(minutes, at));
    },
    stillGoing: () => {
      act(keepGoing);
    },
    needBreak: () => {
      act(takeBreak);
    },
    resume: () => {
      act(backToIt);
    },
    doneEarly: () => {
      act(endEarly);
    },
  };
}
