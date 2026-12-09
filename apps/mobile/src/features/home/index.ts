/** Public API of the `home` feature (owner W4). Other code imports only this file. */
export const FEATURE = 'home' as const;
export { HomeScreen, type HomeScreenProps } from './ui/home-screen';
export { useStageActive } from './ui/use-stage-active';
export { GREETING_KEYS, partOfDay, type PartOfDay } from './model/greeting';
