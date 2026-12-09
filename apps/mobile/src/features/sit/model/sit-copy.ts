/**
 * Copy for the Sit screen (SPEC-033). DRAFT for the staff writer (hollis-voice). Lines Hollis says are short,
 * deadpan and concrete; controls and screen-reader labels are plain. No exclamation marks, no counts, no
 * time left. Kept here rather than in shared/i18n/en-us.ts so parallel slices don't collide on the catalogue;
 * moves into the catalogue when the slices merge. `{name}` is Hollis's name (the person may rename him).
 */
import type { RingStage, SitMinutes } from './sitting';

const SIT_COPY = {
  entry: 'Sit with {name}',
  entryHint: '{name} keeps you company while you work',

  chooseTitle: 'Sit a while',
  chooseLine: "Bring your work. I'll bring my book.",
  taskLabel: 'What are you working on? (optional)',
  taskHint: 'Kept if you step away.',
  lengthLabel: 'How long?',
  start: 'Sit down',

  sittingLine: "I'm here. Turning pages slowly.",
  sittingTask: 'Working on: {task}',
  doneEarly: 'Done early',

  checkInLine: 'Halfway. The lamp is still lit. How is it going?',
  stillGoing: 'Still going',
  needBreak: 'Need a break',
  stillGoingReply: "Good. I'll keep reading.",

  restingLine: "Stretch. Some water. I'll keep your place.",
  backToIt: 'Back to it',

  doneTitle: 'There.',
  doneLine: 'Sat and done. The ferns noticed, in their way.',
  doneEarlyLine: 'Done early. Fine by me. The tea is still warm.',
  writeTo: 'Write to {name} about it',
  home: 'Back home',

  ringLabel: 'Time together',
} as const;

export type SitCopyKey = keyof typeof SIT_COPY;

const RING_WORDS: Readonly<Record<RingStage, string>> = {
  begun: 'just begun',
  early: 'a little way in',
  half: 'about halfway',
  late: 'most of the way',
  nearly: 'nearly there',
};

export function sitCopy(key: SitCopyKey, vars?: Readonly<Record<string, string>>): string {
  const raw: string = SIT_COPY[key];
  if (vars === undefined) return raw;
  return raw.replace(/\{(\w+)\}/g, (whole, k: string) => vars[k] ?? whole);
}

export function ringWords(stage: RingStage): string {
  return `${SIT_COPY.ringLabel}, ${RING_WORDS[stage]}`;
}

export function lengthLabel(minutes: SitMinutes): string {
  return `${String(minutes)} minutes`;
}
