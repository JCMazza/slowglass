/**
 * Copy for the editable Notebook (SPEC-035). DRAFT for the staff writer (hollis-voice). Section labels,
 * controls, confirmations and screen-reader hints are the house's plain register; the empty state and the
 * after-Forget line are Hollis's own (first person, deadpan, short). No exclamation marks, no counts.
 * Kept here rather than in shared/i18n/en-us.ts so parallel slices don't collide on the catalogue; moves
 * into the catalogue when the slices merge. `{name}` is Hollis's name (the person may rename him).
 */
const NOTEBOOK_COPY = {
  subtitle: 'What {name} has written down. Yours to change.',
  empty: 'Blank pages so far. Anything I write down shows up here.',

  pressedTitle: 'Pressed',
  pressedCaption: 'Pressed notes sit at the top.',
  notesTitle: 'Notes',
  struckTitle: 'Crossed out',
  struckCaption: "{name} won't use these.",
  readingTitle: 'From your reading',
  readingCaption: 'Your answers from the first day. Kept on this phone.',

  pressedMark: 'Pressed',
  amend: 'Amend',
  amendHint: 'Change what this note says.',
  press: 'Press',
  pressHint: 'Moves this note to the top.',
  unpress: 'Unpress',
  unpressHint: 'Puts this note back with the others.',
  strike: 'Strike',
  strikeHint: "Crosses it out. {name} won't use it.",
  forget: 'Forget',
  forgetHint: 'Takes it out of the notebook for good.',

  amendLabel: 'What it should say',
  amendFieldHint: "Saved in ink. {name} won't change it.",
  amendSave: 'Save in ink',
  amendCancel: 'Leave it',
  amendEmpty: 'Write something, or strike the note instead.',
  amendLong: 'That runs past the page. Keep it under 200 characters.',

  strikeAsk: "Cross this out? {name} won't use it.",
  strikeYes: 'Strike it',
  forgetAsk: 'Forget this note? It leaves this phone for good.',
  forgetYes: 'Forget it',
  keep: 'Keep it',

  forgotten: 'Gone. Torn out of the notebook.',
  struck: "Crossed out. I'll leave it be.",
  writeProblem: "The notebook didn't take that change. Nothing moved. Have another go in a moment.",
  gone: 'That note has already gone from the notebook.',
  pressedLabel: 'Pressed.',
  struckLabel: 'Crossed out.',
} as const;

export type NotebookCopyKey = keyof typeof NOTEBOOK_COPY;

/** The line for `key` with `{var}` filled in. O(len). */
export function nb(key: NotebookCopyKey, vars: Readonly<Record<string, string>> = {}): string {
  return NOTEBOOK_COPY[key].replace(/\{(\w+)\}/g, (m, v: string) => vars[v] ?? m);
}

/**
 * Notebook lines for the onboarding reading answers (SPEC-031 stores answer ids only in `setting['reading']`).
 * Phrased like Hollis's field notes: short, third person, no subject. Unknown ids have no line.
 */
export const READING_LINES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  morning: {
    early: 'Up early in the morning, looking about.',
    slow: 'Slow to warm up in the morning.',
    kettle: 'Puts the kettle on first thing.',
    water: 'Waters something first thing.',
  },
  afternoon: {
    walk: 'Spends a free afternoon out walking.',
    blanket: 'Spends a free afternoon under a blanket with a book.',
    people: 'Spends a free afternoon somewhere with people.',
    mend: 'Spends a free afternoon mending something.',
  },
  sideways: {
    list: 'When a day goes sideways, makes a list.',
    talk: 'When a day goes sideways, talks it through.',
    quiet: 'When a day goes sideways, goes quiet for a while.',
    outside: 'When a day goes sideways, goes outside.',
  },
  weather: {
    fog: 'Weather of choice: fog.',
    cold: 'Weather of choice: bright and cold.',
    rain: 'Weather of choice: warm rain.',
    storm: 'Weather of choice: a storm, seen from indoors.',
  },
  more: {
    quiet: 'Would like more quiet.',
    company: 'Would like more company.',
    room: 'Would like more room to roam.',
    finished: 'Would like more things finished.',
  },
  letters: {
    short: 'Likes letters short and plain.',
    long: 'Likes letters long, with detail.',
    smile: 'Likes letters with something to smile at.',
    nudge: 'Likes a nudge in a letter, when it helps.',
  },
};

/** Question order on the card, matching the reading. */
export const READING_ORDER = ['morning', 'afternoon', 'sideways', 'weather', 'more', 'letters'] as const;
