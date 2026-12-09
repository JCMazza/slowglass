/**
 * en-US copy catalogue (SPEC-030 SG-ONBOARD-006). Every user-visible string in the W4 screens lives here;
 * components read it through `t()`. Error entries use the SPEC-025 §6.7.7 keys `errors.<ID>.title|body|…`
 * (checked against core's ERROR_COPY_KEYS in i18n.test.ts). Placeholders are `{name}` only. Plain, kind
 * language; the `errors` and `status` namespaces are linted against the §6.7.4 word list in tests.
 * Owner: W4. Counsel and human copy review are pending for consent, age and crisis strings.
 */
export const EN_US = {
  // ---- Crisis (SG-CRS-001, SG-CRS-008; plain register, never truncated) ----
  'crisis.entry': 'Need someone now? Call or text 988',
  'crisis.entryHint': 'Shows crisis lines you can call or text',
  'crisis.title': 'If you need someone now',
  'crisis.body': 'These lines are free, open all day and night, and work without this app.',
  'crisis.call988': 'Call 988',
  'crisis.text988': 'Text 988',
  'crisis.text741741': 'Text HOME to 741741',
  'crisis.call911': 'Call 911',
  'crisis.call911Hint': 'For an emergency where someone is in danger right now',
  'crisis.close': 'Close crisis lines',
  'crisis.degradedLine': "If you're struggling right now, call or text 988 or text HOME to 741741.",

  // ---- The Door (SG-ONBOARD-002/003) ----
  'door.wordmark': 'Slowglass',
  'door.tagline': 'A slower kind of company.',
  'door.plateTitle': 'Plain talk',
  'door.isAi': 'Hollis is an AI, not a person.',
  'door.free': 'Free to keep: Hollis, everything he remembers, and {letters} letters a week.',
  'door.memberLabel': 'Membership',
  'door.monthly': '{price} a month',
  'door.yearly': 'or {price} a year',
  'door.cancel': 'Cancel in two taps, any time.',
  'door.enter': 'Come in',

  // ---- Age gate (SG-AGE-002..005; neutral, no hint of which answer passes) ----
  'age.checking': 'One moment.',
  'age.title': 'When were you born?',
  'age.yearLabel': 'Year',
  'age.yearProblem': 'Enter a four-digit year, like 1984.',
  'age.next': 'Next',
  'age.monthTitle': 'And the month?',
  'age.month.1': 'January',
  'age.month.2': 'February',
  'age.month.3': 'March',
  'age.month.4': 'April',
  'age.month.5': 'May',
  'age.month.6': 'June',
  'age.month.7': 'July',
  'age.month.8': 'August',
  'age.month.9': 'September',
  'age.month.10': 'October',
  'age.month.11': 'November',
  'age.month.12': 'December',
  'age.closedTitle': 'The Glasshouse is closed to under-18s',
  'age.closedBody':
    "Slowglass is made for adults, so it can't open for you yet. Nothing you typed was kept. If you need to talk to someone today, the lines below are free.",
  'age.recheck': 'Check my age again',
  'age.recheckHint': "Asks your phone's age setting again",
  'age.recheckNone': "Your phone's age setting didn't confirm it. If this is a mistake, you can email us.",
  'age.appeal': 'Email us about a mistake',
  'age.appealSubject': 'Age check',

  // ---- "Hollis is an AI" (SG-AID-004; plain register) ----
  'disclosure.title': 'Hollis is an AI',
  'disclosure.body1': 'Hollis is a computer program, not a person. He is not a doctor or a therapist.',
  'disclosure.body2': 'Companion chatbots may not be right for some young people.',
  'disclosure.tally':
    'If Hollis ever shows you crisis lines, the app sends a count, with no words and no ID, because California asks us to report how often.',
  'disclosure.updates':
    'Slowglass checks for small app updates through Expo, which sees a random update code for this install, never your words.',
  'disclosure.ack': 'I understand',

  // ---- Thinking service consent (SG-CNS-002/004/006; SPEC-014 §6.5 template; counsel to review) ----
  'consent.title': 'To answer you, Hollis does his thinking with {legalName}.',
  'consent.body1':
    'When you write to him, your letter and the notes he needs to reply go to {legalName} through our relay, which keeps nothing.',
  'consent.body2':
    '{legalName} works for us as a service provider. It may not train on your words, and it deletes them within {days} days, or longer only if a letter is flagged for a safety review or the law requires it.',
  'consent.body3': 'Your letters may mention your health or feelings.',
  'consent.grant': 'Let Hollis think with {shortName}',
  'consent.decline': 'Keep everything on this phone',
  'consent.withdraw': 'You can change this any time in Settings, under Privacy.',
  'consent.saveProblem': "That choice wasn't saved. Nothing was changed. Try again in a moment.",

  // ---- Naming and the Sitting ----
  'naming.title': 'What would you like to call him?',
  'naming.label': 'His name',
  'naming.hint': 'Up to 24 letters. You can change it later.',
  'naming.confirm': "That's his name",
  // ---- The reading (SPEC-031; DRAFT copy for the founder or staff writer, hollis-voice §6) ----
  'reading.intro':
    '{name} would like to know you a little. Pick whatever fits. Your answers stay on this phone.',
  'reading.progress': 'Your shell, filling in as you answer',
  'reading.back': 'Back',
  'reading.morning.q': "First thing in the morning, you're…",
  'reading.morning.early': 'Up early, looking about',
  'reading.morning.slow': 'Slow to warm up',
  'reading.morning.kettle': 'Putting the kettle on',
  'reading.morning.water': 'Watering something',
  'reading.afternoon.q': 'A free afternoon. Where are you?',
  'reading.afternoon.walk': 'Out walking somewhere',
  'reading.afternoon.blanket': 'Under a blanket with a book',
  'reading.afternoon.people': 'Somewhere with people',
  'reading.afternoon.mend': 'Mending something',
  'reading.sideways.q': 'A day goes sideways. You…',
  'reading.sideways.list': 'Make a list',
  'reading.sideways.talk': 'Talk it through with someone',
  'reading.sideways.quiet': 'Go quiet for a while',
  'reading.sideways.outside': 'Go outside',
  'reading.weather.q': 'Pick a weather.',
  'reading.weather.fog': 'Fog',
  'reading.weather.cold': 'Bright and cold',
  'reading.weather.rain': 'Warm rain',
  'reading.weather.storm': 'A storm, seen from indoors',
  'reading.more.q': 'What would you like more of?',
  'reading.more.quiet': 'Quiet',
  'reading.more.company': 'Company',
  'reading.more.room': 'Room to roam',
  'reading.more.finished': 'Things finished',
  'reading.letters.q': 'And his letters. How should they read?',
  'reading.letters.short': 'Short and plain',
  'reading.letters.long': 'Long, with detail',
  'reading.letters.smile': 'Something to smile at',
  'reading.letters.nudge': 'A nudge, when it helps',

  // ---- The reading card (SPEC-031 SG-ONBOARD-014; DRAFT copy, Hollis's voice) ----
  'card.eyebrow': 'A reading, by {name}',
  'card.lamp.title': 'A lamp-lighter',
  'card.lamp.remark': "I'll keep a lamp lit.",
  'card.fern.title': 'A fern-keeper',
  'card.fern.remark': 'Ferns go about things the same way.',
  'card.heron.title': 'A heron',
  'card.heron.remark': 'The heron would approve.',
  'card.kettle.title': 'A kettle-on',
  'card.kettle.remark': "I'll put mine on as well.",
  'card.also.lamp': 'With a bit of lamp-lighter in you.',
  'card.also.fern': 'With a bit of fern-keeper in you.',
  'card.also.heron': 'With a bit of heron in you.',
  'card.also.kettle': 'With a bit of kettle-on in you.',
  'card.note.morning.early': 'Up early, looking about.',
  'card.note.morning.slow': 'Slow to warm up in the mornings.',
  'card.note.morning.kettle': 'The kettle goes on first.',
  'card.note.morning.water': 'Something gets watered first thing.',
  'card.note.afternoon.walk': 'A free afternoon finds you out walking.',
  'card.note.afternoon.blanket': 'A free afternoon finds you under a blanket, reading.',
  'card.note.afternoon.people': 'A free afternoon finds you among people.',
  'card.note.afternoon.mend': 'A free afternoon finds you mending something.',
  'card.note.sideways.list': 'When a day goes sideways, you make a list.',
  'card.note.sideways.talk': 'When a day goes sideways, you talk it through.',
  'card.note.sideways.quiet': 'When a day goes sideways, you go quiet for a while.',
  'card.note.sideways.outside': 'When a day goes sideways, you go outside.',
  'card.note.weather.fog': 'Your weather is fog.',
  'card.note.weather.cold': 'Your weather is bright and cold.',
  'card.note.weather.rain': 'Your weather is warm rain.',
  'card.note.weather.storm': 'Your weather is a storm, seen from indoors.',
  'card.note.more.quiet': "You'd like more quiet.",
  'card.note.more.company': "You'd like more company.",
  'card.note.more.room': "You'd like more room to roam.",
  'card.note.more.finished': "You'd like more things finished.",
  'card.letters.short': 'Letters: short and plain.',
  'card.letters.long': 'Letters: long, with detail.',
  'card.letters.smile': 'Letters: something to smile at.',
  'card.letters.nudge': 'Letters: a nudge, when it helps.',
  'card.shell': 'A shell coloured by your answers',
  'card.kept': 'Kept on this phone. Nothing here was sent anywhere.',
  'card.continue': 'Meet {name}',

  // ---- Meet Hollis (SPEC-031 SG-ONBOARD-016; DRAFT copy) ----
  'meet.title': 'Meet {name}',
  'meet.ai': 'AI',
  'meet.aiLabel': '{name} is an AI',
  'meet.about': 'An old tortoise who keeps a glasshouse and writes everything down.',
  'meet.hello': "Hello. I've read your answers. I'll write when there's something worth saying.",
  'meet.continue': 'Carry on',
  'hollis.figure.idle': '{name} the tortoise, resting',
  'hollis.figure.wave': '{name} the tortoise, waving hello',
  'hollis.figure.happy': '{name} the tortoise, looking pleased',

  // ---- The Pane (SG-CHAT-001/005; SG-AID-001) ----
  'pane.aiMark': 'AI',
  'pane.aiLabel': '{name}, an AI companion',
  'pane.offRecord': 'Off the record',
  'pane.offRecordBody':
    "Off the record arrives in a later build. When it does, {name} won't remember those letters, but they still go to {recipient} to be answered.",
  'pane.composerLabel': 'Your letter to {name}',
  'pane.send': 'Send',
  'pane.youWrote': 'You',
  'pane.empty': 'No letters yet. Write whenever you like.',
  'pane.count': '{count} of {limit}',
  'pane.tryAgain': 'Try again',
  'pane.ref': 'Details for support: {ref}',
  'pane.notebookClosed': "Slowglass can't open your notebook right now.",

  // ---- Status labels (SPEC-025 §6.7.6) ----
  'status.sending': 'Sending',
  'status.inThePost': 'In the post',
  'status.sent': 'Sent',
  'status.writing': '{name} is writing',
  'status.replied': '{name} replied.',

  // ---- Notebook (SG-MEM-001..003) ----
  'notebook.title': 'Notebook',
  'notebook.subtitle': 'What {name} has written down. Read only for now.',
  'notebook.empty': 'Nothing written down yet. Notes appear here as you and {name} talk.',
  'notebook.pencil': 'In pencil',
  'notebook.ink': 'In ink',
  'notebook.from.typed': 'from something you wrote',
  'notebook.from.pasted': 'from something you pasted',
  'notebook.from.ocr': 'from a photo',
  'notebook.from.tool': 'from an errand',
  'notebook.detail': '{ink} · {from} · {date}',

  // ---- Authored lines (dev fixture only; the real corpus lands with SPEC-023) ----
  'lines.fixtureReply':
    "Your letter came through. This is a practice reply written on the phone, so {name}'s real thinking isn't connected yet. Write again whenever you like.",

  // ---- Error catalogue (SPEC-025 §6.7.7; only the entries this slice can show) ----
  'errors.NET-01.title': 'Not connected',
  'errors.NET-01.body':
    "This phone isn't connected to the internet. Your letters are saved and will go when you're back online with Slowglass open.",
  'errors.NET-01.flavour': "The post isn't running today.",
  'errors.NET-02.title': 'Wi-Fi connected, but no internet',
  'errors.NET-02.body':
    'This Wi-Fi may want you to sign in on a web page first, as in many cafés. Your letters are saved and will go once it lets them through.',
  'errors.CNS-02.body':
    'Something about how replies work has changed. Take a look before {name} writes back. Your letters are saved.',
  'errors.CHAT-01.body': "Saved on this phone. It will go when you're back online with Slowglass open.",
  'errors.CHAT-05.body':
    "This letter didn't reach {name}. It's saved here, and the problem is on our side, not yours.",
  'errors.CHAT-06.body':
    'This letter is too long to send in one go. Split it into two and both will be saved.',
  'errors.CHAT-07.body':
    "{name} can't read this until the phone is back online. If you need someone now, call or text 988.",
  'errors.SRV-01.title': "{name} can't reply right now",
  'errors.SRV-01.fallback':
    "{name} can't be reached at the moment. Your letter is saved and will go when he can.",
  'errors.SRV-01.flavour': 'The post office has shut for a bit.',
  'errors.SRV-02.title': 'Replies are slow to come right now',
  'errors.SRV-02.body':
    'The service {name} uses to write is very busy. Your letter is saved and will go as soon as it can.',
  'errors.SRV-02.flavour': "There's a queue at the post office.",
  'errors.STO-01.title': 'This phone is out of space',
  'errors.STO-01.body':
    "Slowglass can't save new entries until some space is freed. Everything already saved is safe.",
  'errors.STO-04.title': "Your notebook update didn't finish",
  'errors.STO-04.body':
    "We're sorry. The update stopped before changing anything, so your entries are as they were.",
  'errors.UNK-01.title': 'This screen stopped working',
  'errors.UNK-01.body': "We're sorry. Your entries are saved. Reloading usually fixes it.",
  'errors.UNK-01.flavour': "The glass has fogged. Let's wipe it.",
  'errors.UNK-03.body': "That didn't work. Try again in a moment.",
} as const satisfies Readonly<Record<string, string>>;

export type CopyKey = keyof typeof EN_US;
