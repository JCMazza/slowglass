/**
 * Error-copy catalogue IDs (SPEC-025 §6.7.7). Each ID has i18n keys `errors.<ID>.title|body|fallback|flavour`;
 * the words live in the W4 catalogue, in plain, kind language with no codes or jargon.
 */
export const CATALOGUE_IDS = [
  'NET-01',
  'NET-02',
  'NET-03',
  'NET-04',
  'CHAT-01',
  'CHAT-02',
  'CHAT-03',
  'CHAT-04',
  'CHAT-05',
  'CHAT-06',
  'CHAT-07',
  'CHAT-08',
  'SRV-01',
  'SRV-01b',
  'SRV-02',
  'SRV-03',
  'SRV-04',
  'SRV-05',
  'ATT-01',
  'ATT-02',
  'ATT-03',
  'AI-01',
  'AI-02',
  'AI-03',
  'AI-04',
  'AI-05',
  'AI-06',
  'AI-07',
  'AI-08',
  'STO-01',
  'STO-02',
  'STO-03',
  'STO-04',
  'STO-05',
  'STO-06',
  'STO-07',
  'STO-08',
  'BAK-01',
  'BAK-02',
  'BAK-03',
  'BAK-04',
  'BAK-05',
  'BAK-06',
  'BAK-07',
  'BAK-08',
  'CNS-01',
  'CNS-02',
  'CNS-03',
  'PRM-01',
  'PRM-02',
  'PRM-03',
  'PRM-04',
  'LIM-01',
  'LIM-02',
  'LIM-03',
  'LIM-04',
  'PAY-01',
  'PAY-02',
  'PAY-03',
  'PAY-04',
  'PAY-05',
  'PAY-06',
  'PAY-07',
  'PAY-08',
  'PAY-09',
  'DOM-01',
  'DOM-02',
  'DOM-03',
  'DOM-04',
  'DOM-05',
  'FEAT-01',
  'FEAT-02',
  'LNK-01',
  'ERS-01',
  'EXP-01',
  'UNK-01',
  'UNK-02',
  'UNK-03',
] as const;
export type CatalogueId = (typeof CATALOGUE_IDS)[number];
/** No copy at all: silent fallback, retry or counters only. */
export type CopyDecision = CatalogueId | 'SILENT';

/** P plain · T tinted · H Hollis's voice (§6.7.2). */
export type Register = 'plain' | 'tinted' | 'hollis';
export type Surface =
  'silent' | 'inline' | 'banner' | 'transcript-card' | 'sheet' | 'alert' | 'screen' | 'snackbar';

/** i18n keys of one catalogue entry; which of them exist per ID is W4's catalogue. */
export function catalogueKeys(id: CatalogueId) {
  return {
    title: `errors.${id}.title`,
    body: `errors.${id}.body`,
    fallback: `errors.${id}.fallback`,
    flavour: `errors.${id}.flavour`,
  } as const;
}

/** Every i18n key the catalogue may use; the W4 copy catalogue is checked against this list in CI. */
export const ERROR_COPY_KEYS: readonly string[] = Object.freeze(
  CATALOGUE_IDS.flatMap((id) => Object.values(catalogueKeys(id))),
);
