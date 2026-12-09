/**
 * Public API of the `onboarding` feature (owner W4; SPEC-030, SPEC-014 screens). Other code imports only this
 * file.
 */
export { OnboardingFlow, type OnboardingFlowProps } from './ui/onboarding-flow';
export { useOnboardingStatus, type OnboardingStatus } from './ui/use-onboarding-status';
export { ONBOARDING_CONFIG, OnboardingConfig } from './model/onboarding-config';
export { currentNotices } from './model/notice';
export { HollisFigure, type HollisFigureProps, type HollisPose } from './ui/hollis-figure';
