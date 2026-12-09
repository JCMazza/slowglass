/**
 * Which greeting Hollis gives on the home screen, from the phone's local hour. Pure, so tests pin every edge.
 * @complexity time O(1) space O(1)
 */
export type PartOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

/** 05:00–11:59 morning, 12:00–16:59 afternoon, 17:00–21:59 evening, otherwise night. */
export function partOfDay(hour: number): PartOfDay {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

export const GREETING_KEYS = {
  morning: 'home.greeting.morning',
  afternoon: 'home.greeting.afternoon',
  evening: 'home.greeting.evening',
  night: 'home.greeting.night',
} as const satisfies Readonly<Record<PartOfDay, string>>;
