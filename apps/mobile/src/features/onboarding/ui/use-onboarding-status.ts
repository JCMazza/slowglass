/**
 * Whether onboarding is finished, for route guards. `needed` covers a blocked age gate too, so a blocked
 * person always lands on the closed screen and no Pane (and no cloud call) is reachable (SG-AGE-009).
 */
import type { StorageCode } from '@slowglass/core';
import { useOnboardingSnapshot } from './use-onboarding';

export type OnboardingStatus =
  | { readonly status: 'loading' }
  | { readonly status: 'needed' }
  | { readonly status: 'done'; readonly name: string }
  | { readonly status: 'failed'; readonly code: StorageCode };

export function useOnboardingStatus(): OnboardingStatus {
  const s = useOnboardingSnapshot();
  if (s.status !== 'ready') return s;
  const blocked = s.snapshot.ageGate?.gate === 'blocked';
  return s.snapshot.step === 'done' && !blocked
    ? { status: 'done', name: s.snapshot.name }
    : { status: 'needed' };
}
