/**
 * Relay L0 crisis lexicon, v0 PLACEHOLDER (owner W3; clinical review with W6 before any release).
 * L0 is evidence for the crisis exemption (06 §5.3 crisis rules), never a diagnosis: a hit routes the turn
 * to chat.sensitive, debits the safety bucket and shows the crisis card. False positives are cheap; false
 * negatives are covered by the L2 classifier subrequest and the on-device pre-screen.
 * Patterns are whole-word phrases in the normalized alphabet (see normalizeL0). Regenerate the automaton
 * with `pnpm gen` after editing; `pnpm gen:check` fails on drift.
 */
export const L0_LEXICON_VERSION = '0.0.1-placeholder';

export const L0_PATTERNS: readonly string[] = [
  'kill myself',
  'killing myself',
  'end my life',
  'ending my life',
  'take my own life',
  'want to die',
  'wanna die',
  'better off dead',
  'suicide',
  'suicidal',
  'self harm',
  'hurt myself',
  'hurting myself',
  'cut myself',
  'overdose',
  'no reason to live',
  'dont want to be here anymore',
  'do not want to be here anymore',
];
