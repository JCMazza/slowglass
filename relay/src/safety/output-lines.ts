/**
 * Authored closing lines for an output-side stop (SPEC-008 SG-SAFE-023..025). DRAFT copy: human review by
 * the founder or staff writer is required (hollis-voice; SPEC-PROCESS §5), and the crisis line by the
 * clinical reviewer. Persona artifacts (W3) become the source once they exist.
 * - crisis: plain register (the house speaks, never Hollis), always naming 988, 741741 and 911 (SG-CRS-001).
 * - dosing: Hollis's prescriber line (persona hard rule 2). No Visit Brief offer: that is GLP-1-chapter
 *   scoped (PLAN A12) and the relay does not know which chapters are on.
 * - other: Hollis ends his thought in one short line.
 */
export type ClosingKind = 'crisis' | 'dosing' | 'other';

export const CLOSING_LINES: Readonly<Record<ClosingKind, string>> = {
  crisis:
    "Slowglass stopped this reply here. If you're struggling right now, call or text 988 or text HOME to 741741. If you might be in danger, call 911.",
  dosing: "That's one for your prescriber.",
  other: "I'll leave that thought there.",
};

/** The closing text appended after what was shown: a paragraph break, then the line. @complexity O(1) */
export function closingText(kind: ClosingKind, shown: string): string {
  const line = CLOSING_LINES[kind];
  return shown.trim() === '' ? line : `\n\n${line}`;
}
