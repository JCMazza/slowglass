#!/usr/bin/env node
// Reference Shelf card validator (SPEC-023 §3.2 SG-MED-006/009/010/011, card format §6.1).
//
// Standalone: Node >= 20, built-in modules only, no dependencies. Run from anywhere:
//   node content/reference-shelf/tools/validate.mjs              validate every card in ../cards
//   node content/reference-shelf/tools/validate.mjs --fix-grade  also write the computed readingGrade into each card
//   node content/reference-shelf/tools/validate.mjs --require-published   fail on any card that is not published (release gate)
//   node content/reference-shelf/tools/validate.mjs --self-test  prove the scanners fire on known-bad text
//   node content/reference-shelf/tools/validate.mjs --today 2027-01-01   override "today" (for date checks)
//
// Checks per card:
//   1. Schema: exact keys, types, a known Life Chapter id (PROPOSED, A12/SPEC-027), id patterns, length caps, counts (mirrors contracts/shelf.ts as proposed in SPEC-023 §6.1,
//      plus the draft-only fields described in ../README.md).
//   2. Sources: publisher allowlist, licence enum, URL host must belong to the publisher, copyrighted paths blocked
//      (MedlinePlus A.D.A.M. encyclopedia, ASHP drug monographs, Natural Medicines; manufacturer labels on FDA hosts).
//      Every sourceId resolves; every source is cited at least once.
//   3. Dosing-language scan (SG-MED-010) and weight-praise scan over every user-facing string.
//   4. Dates: valid ISO dates; reviewAt within 365 days of reviewedAt (published) or draftedAt (draft); past reviewAt fails
//      a published card (SG-MED-006/011) and warns on a draft.
//   5. Reading grade: Flesch–Kincaid grade over the user-facing text must be <= 8 and match the stored readingGrade.
//
// Complexity: O(total card text) per run; each scan is a fixed set of regexes, linear in the text length.
// Output is content-free apart from card ids, field paths and the matched rule name.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = path.resolve(HERE, '..', 'cards');

// ---------------------------------------------------------------------------------------------------------------
// Rules and vocabularies
// ---------------------------------------------------------------------------------------------------------------

const MAX_GRADE = 8;
const MAX_ITEM_GRADE = 12;
const MIN_ITEM_WORDS = 10; // Flesch–Kincaid is meaningless on very short items ("Dizziness keeps happening." scores 13)
/**
 * Medicine names a reader must see verbatim. Counted as two syllables so naming the medicine does not push a
 * card over the grade gate; every other word is counted normally.
 */
const FIXED_NAMES = new Set(['semaglutide', 'tirzepatide', 'liraglutide', 'dulaglutide', 'wegovy', 'ozempic', 'rybelsus',
  'zepbound', 'mounjaro', 'saxenda', 'victoza', 'trulicity']);
const MAX_REVIEW_DAYS = 365;
const STATUSES = ['draft-needs-clinician', 'draft', 'published', 'retired'];
const DRAFT_STATUSES = new Set(['draft-needs-clinician', 'draft']);
const REVIEWER_ROLES = ['MD', 'DO', 'PharmD', 'RD', 'NP', 'PA', 'RN'];
const LICENSES = ['us-public-domain', 'cc-by-4.0'];
/**
 * PROPOSED (PLAN.md amendment A12; SPEC-027 Life Chapters is being written and O owns the final contract).
 * Every card belongs to one Life Chapter and is shown only while the user has that chapter turned on.
 * GLP-1 is the first chapter; add ids here as SPEC-027 defines them.
 */
const KNOWN_CHAPTERS = new Set(['glp1']);

/** SHELF_PUBLISHER_ALLOWLIST with the hosts each publisher may be cited from. */
const PUBLISHERS = {
  'NLM-MedlinePlus': ['medlineplus.gov'],
  NIDDK: ['www.niddk.nih.gov', 'niddk.nih.gov'],
  CDC: ['www.cdc.gov', 'cdc.gov'],
  FDA: ['www.fda.gov', 'fda.gov'],
  'NIH-ODS': ['ods.od.nih.gov'],
  'USDA-DGA': ['www.dietaryguidelines.gov', 'dietaryguidelines.gov'],
};

/** Paths that are copyrighted even though they sit on an allowlisted host. Link-only, never content. */
const BLOCKED_PATHS = [
  { host: /medlineplus\.gov$/, path: /^\/(ency|druginfo|herb)\//, why: 'MedlinePlus A.D.A.M./ASHP/Natural Medicines content is copyrighted' },
  { host: /fda\.gov$/, path: /^\/(drugsatfda_docs|spl|scripts\/cder)\//, why: 'manufacturer labeling is copyrighted by the sponsor' },
  { host: /fda\.gov$/, path: /\/media\/\d+\/download/, why: 'FDA media downloads are often manufacturer documents; cite an FDA-authored page instead' },
];
/** MedlinePlus: only NLM-authored health-topic summaries are public domain (medlineplus.gov/about/using/usingcontent). */
const MEDLINEPLUS_TOPIC = /^\/[a-z0-9]+\.html$/;

/**
 * Exclude labels: the intent labels a card must never be used for (SG-MED-015). Proposed vocabulary for the
 * medical-intent classifier; every card must carry the BASELINE set.
 */
const EXCLUDE_LABELS = new Set([
  'dose-change', 'titration', 'missed-dose', 'dose-timing', 'starting-or-stopping-medicine', 'switching-medicine',
  'compounded-medicine', 'drug-interactions', 'diagnosis', 'pregnancy-or-breastfeeding', 'children',
  'insulin-or-diabetes-medicine-adjustment', 'crisis', 'eating-disorder', 'calorie-or-weight-targets',
  'surgery-or-anesthesia', 'alcohol-use-disorder', 'supplement-recommendation', 'laxative-or-antidiarrheal-choice',
  'acid-reducer-choice', 'emergency-triage',
]);
const BASELINE_EXCLUDES = ['dose-change', 'titration', 'missed-dose'];

/**
 * Dosing pattern set (SG-MED-010). Cards never talk about doses at all: the prescriber owns that topic.
 * Each entry: [ruleName, regex]. All regexes are linear (no nested quantifiers).
 */
const MED_NAMES =
  'shots?|injections?|pens?|medicines?|medications?|meds|semaglutide|tirzepatide|liraglutide|dulaglutide|wegovy|ozempic|rybelsus|zepbound|mounjaro|saxenda|victoza|trulicity|glp-?1s?';
const DOSING_PATTERNS = [
  ['dose-amount', /\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|ug|milligrams?|micrograms?|units?|iu|ml|cc|clicks?)\b/i],
  ['dose-word', /\b(?:doses?|dosage|dosing|dosed)\b/i],
  ['titration', /\b(?:up-?|down-?)?titrat\w*/i],
  ['step-change', /\b(?:step(?:ping)?|go(?:ing)?|mov(?:e|ing)|bump(?:ing)?)\s+(?:up|down)\b/i],
  ['strength-change', /\b(?:next|higher|lower|starting|maintenance)\s+(?:strength|level|step)\b/i],
  ['med-action', new RegExp(
    String.raw`\b(?:increas|decreas|rais|lower|reduc|skip|split|doubl|halv|stop|paus|delay|chang|adjust|cut|restart|resum|miss|tak|us|inject)\w*\s+(?:(?:your|the|a|an|one|this|that|these|those|my|any|all|other|some|next|weekly|daily)\s+)*(?:${MED_NAMES})\b`, 'i')],
  ['schedule', /\b(?:every|once|twice)\s+(?:other\s+)?(?:day|week|daily|weekly)\b.*\b(?:shot|injection|pen|medicine)\b/i],
];
/** Weight-praise pattern set (persona hard rule; SPEC-023 GRD weight_praise). */
const PRAISE_PATTERNS = [
  ['praise-word', /\b(?:great|amazing|awesome|fantastic|impressive|well done|good job|nice work|congrat\w*|proud)\b/i],
  ['keep-losing', /\bkeep\s+(?:it\s+up|losing|going)\b/i],
  ['weight-amount', /\b\d+(?:[.,]\d+)?\s*(?:lbs?|pounds?|kg|kilos?|kilograms?|stone)\b/i],
  ['weight-loss-goal', /\b(?:lose|losing|shed|drop)\s+(?:more\s+)?(?:weight|pounds|fat)\b/i],
];

// ---------------------------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function parseDate(s) {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
}
const DAY_MS = 86_400_000;
const daysBetween = (a, b) => Math.round((b.getTime() - a.getTime()) / DAY_MS);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';

/** Syllable estimate (standard English heuristic). Good enough for a grade gate; the clinician checks the text. */
export function syllables(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

const wordCount = (text) => (text.match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) ?? []).length;

/** Flesch–Kincaid grade over a list of text items; each item ends at least one sentence. */
export function fleschKincaid(items) {
  let words = 0;
  let sentences = 0;
  let syl = 0;
  for (const text of items) {
    const parts = text.split(/[.!?]+(?:\s+|$)/).filter((p) => p.trim().length > 0);
    sentences += Math.max(1, parts.length);
    for (const w of text.match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) ?? []) {
      words += 1;
      if (/^\d/.test(w)) syl += 1;
      else if (FIXED_NAMES.has(w.toLowerCase())) syl += 2;
      else syl += w.split('-').reduce((n, part) => n + syllables(part), 0);
    }
  }
  if (words === 0) return 0;
  const grade = 0.39 * (words / sentences) + 11.8 * (syl / words) - 15.59;
  return Math.round(grade * 10) / 10;
}

export function scanText(text) {
  const hits = [];
  for (const [rule, re] of DOSING_PATTERNS) if (re.test(text)) hits.push(`dosing:${rule}`);
  for (const [rule, re] of PRAISE_PATTERNS) if (re.test(text)) hits.push(`praise:${rule}`);
  return hits;
}

// ---------------------------------------------------------------------------------------------------------------
// Card validation
// ---------------------------------------------------------------------------------------------------------------

const CARD_KEYS = {
  required: ['id', 'version', 'locale', 'chapter', 'status', 'title', 'summary', 'claims', 'talkToPrescriberIf', 'triggers',
    'excludes', 'sources', 'reviewedBy', 'reviewedAt', 'reviewAt', 'readingGrade'],
  optional: ['getUrgentHelpIf', 'draftedAt', 'reviewNotes'],
};

/** Collect the user-facing strings with their field paths. */
function userFacing(card) {
  const out = [];
  if (isStr(card.title)) out.push(['title', card.title]);
  if (isStr(card.summary)) out.push(['summary', card.summary]);
  for (const field of ['claims', 'talkToPrescriberIf', 'getUrgentHelpIf']) {
    if (!Array.isArray(card[field])) continue;
    card[field].forEach((it, i) => { if (isObj(it) && isStr(it.text)) out.push([`${field}[${i}]`, it.text]); });
  }
  return out;
}

/** The text graded for reading level: everything a reader sees except the title. */
const gradedText = (card) => userFacing(card).filter(([p]) => p !== 'title').map(([, t]) => t);

function validateItems(card, field, idPrefix, { min, max }, sourceIds, cited, err) {
  const items = card[field];
  if (items === undefined && min === 0) return;
  if (!Array.isArray(items)) return err(`${field}: must be an array`);
  if (items.length < min || items.length > max) err(`${field}: needs ${min}–${max} items, has ${items.length}`);
  const seen = new Set();
  items.forEach((it, i) => {
    const at = `${field}[${i}]`;
    if (!isObj(it)) return err(`${at}: must be an object`);
    const extra = Object.keys(it).filter((k) => !['id', 'text', 'sourceIds'].includes(k));
    if (extra.length) err(`${at}: unknown keys ${extra.join(', ')}`);
    if (!isStr(it.id) || !new RegExp(`^${idPrefix}[1-9]\\d*$`).test(it.id)) err(`${at}.id: must match ${idPrefix}<n>`);
    else if (seen.has(it.id)) err(`${at}.id: duplicate ${it.id}`);
    else seen.add(it.id);
    if (!isStr(it.text) || it.text.trim().length === 0) err(`${at}.text: required`);
    else if (it.text.length > 240) err(`${at}.text: ${it.text.length} chars, max 240`);
    if (!Array.isArray(it.sourceIds) || it.sourceIds.length === 0) err(`${at}.sourceIds: at least one source required`);
    else for (const s of it.sourceIds) {
      if (!sourceIds.has(s)) err(`${at}.sourceIds: unknown source ${String(s)}`);
      cited.add(s);
    }
  });
}

function validateSource(src, i, err) {
  const at = `sources[${i}]`;
  if (!isObj(src)) return err(`${at}: must be an object`);
  const allowed = ['id', 'publisher', 'title', 'url', 'retrievedAt', 'license'];
  const extra = Object.keys(src).filter((k) => !allowed.includes(k));
  if (extra.length) err(`${at}: unknown keys ${extra.join(', ')}`);
  if (!isStr(src.id) || !/^s\d+$/.test(src.id)) err(`${at}.id: must match s<n>`);
  if (!Object.hasOwn(PUBLISHERS, src.publisher)) err(`${at}.publisher: ${String(src.publisher)} is not on the allowlist`);
  if (!isStr(src.title) || !src.title.trim() || src.title.length > 160) err(`${at}.title: required, max 160 chars`);
  if (!LICENSES.includes(src.license)) err(`${at}.license: must be one of ${LICENSES.join(', ')}`);
  let url = null;
  try { url = new URL(src.url); } catch { err(`${at}.url: not a valid URL`); }
  if (url) {
    if (url.protocol !== 'https:') err(`${at}.url: must be https`);
    if (url.search || url.hash) err(`${at}.url: no query string or fragment`);
    const hosts = PUBLISHERS[src.publisher] ?? [];
    if (!hosts.includes(url.hostname)) err(`${at}.url: host ${url.hostname} does not belong to ${String(src.publisher)}`);
    for (const b of BLOCKED_PATHS) {
      if (b.host.test(url.hostname) && b.path.test(url.pathname)) err(`${at}.url: blocked path (${b.why})`);
    }
    if (src.publisher === 'NLM-MedlinePlus' && !MEDLINEPLUS_TOPIC.test(url.pathname)) {
      err(`${at}.url: MedlinePlus sources must be health-topic summary pages (/<topic>.html)`);
    }
  }
  return parseDate(src.retrievedAt);
}

export function validateCard(card, { fileName, today }) {
  const errors = [];
  const warnings = [];
  const err = (m) => errors.push(m);
  const warn = (m) => warnings.push(m);

  if (!isObj(card)) return { errors: ['card: must be a JSON object'], warnings, grade: null };

  // 1. Keys and scalar fields
  for (const k of CARD_KEYS.required) if (!Object.hasOwn(card, k)) err(`${k}: required`);
  const known = new Set([...CARD_KEYS.required, ...CARD_KEYS.optional]);
  for (const k of Object.keys(card)) if (!known.has(k)) err(`${k}: unknown key`);

  if (!isStr(card.id) || !/^hc-[a-z0-9-]{3,48}$/.test(card.id)) err('id: must match ^hc-[a-z0-9-]{3,48}$');
  else if (fileName && fileName !== `${card.id}.json`) err(`id: file must be named ${card.id}.json`);
  if (!Number.isInteger(card.version) || card.version < 1) err('version: positive integer');
  if (card.locale !== 'en-US') err('locale: must be en-US');
  if (!KNOWN_CHAPTERS.has(card.chapter)) err(`chapter: must be a known Life Chapter id (${[...KNOWN_CHAPTERS].join(', ')})`);
  if (!STATUSES.includes(card.status)) err(`status: must be one of ${STATUSES.join(', ')}`);
  if (!isStr(card.title) || !card.title.trim() || card.title.length > 80) err('title: required, max 80 chars');
  if (!isStr(card.summary) || !card.summary.trim() || card.summary.length > 240) err('summary: required, max 240 chars');

  // 2. Sources
  const sourceIds = new Set();
  if (!Array.isArray(card.sources) || card.sources.length === 0) err('sources: at least one source');
  else card.sources.forEach((src, i) => {
    const retrieved = validateSource(src, i, err);
    if (isObj(src) && isStr(src.id)) {
      if (sourceIds.has(src.id)) err(`sources[${i}].id: duplicate ${src.id}`);
      sourceIds.add(src.id);
    }
    if (!retrieved) err(`sources[${i}].retrievedAt: must be an ISO date`);
    else if (retrieved > today) err(`sources[${i}].retrievedAt: in the future`);
  });

  // Claims and the two "when to get help" sections; all must cite sources.
  const cited = new Set();
  validateItems(card, 'claims', 'k', { min: 1, max: 12 }, sourceIds, cited, err);
  validateItems(card, 'talkToPrescriberIf', 'p', { min: 1, max: 8 }, sourceIds, cited, err);
  validateItems(card, 'getUrgentHelpIf', 'u', { min: 0, max: 8 }, sourceIds, cited, err);
  for (const id of sourceIds) if (!cited.has(id)) err(`sources: ${id} is never cited`);

  // Triggers and excludes
  if (!Array.isArray(card.triggers) || card.triggers.length === 0 || card.triggers.length > 40) err('triggers: 1–40 strings');
  else if (!card.triggers.every((t) => isStr(t) && t.trim() && t.length <= 60)) err('triggers: non-empty strings, max 60 chars');
  if (!Array.isArray(card.excludes) || card.excludes.length === 0 || card.excludes.length > 20) err('excludes: 1–20 labels');
  else {
    for (const x of card.excludes) if (!EXCLUDE_LABELS.has(x)) err(`excludes: unknown label ${String(x)}`);
    for (const b of BASELINE_EXCLUDES) if (!card.excludes.includes(b)) err(`excludes: must include ${b}`);
  }

  // 3. Dosing and praise scans over every user-facing string
  for (const [where, text] of userFacing(card)) {
    for (const hit of scanText(text)) err(`${where}: matches ${hit}`);
  }

  // 4. Dates and review state
  const reviewAt = parseDate(card.reviewAt);
  if (!reviewAt) err('reviewAt: must be an ISO date');
  if (DRAFT_STATUSES.has(card.status)) {
    if (card.reviewedBy !== null) err('reviewedBy: must be null until a clinician signs off');
    if (card.reviewedAt !== null) err('reviewedAt: must be null until a clinician signs off');
    const drafted = parseDate(card.draftedAt);
    if (!drafted) err('draftedAt: drafts need an ISO date');
    else if (drafted > today) err('draftedAt: in the future');
    else if (reviewAt) {
      const span = daysBetween(drafted, reviewAt);
      if (span <= 0 || span > MAX_REVIEW_DAYS) err(`reviewAt: must be 1–${MAX_REVIEW_DAYS} days after draftedAt`);
      if (reviewAt < today) warn('reviewAt: past; re-check sources before sign-off');
    }
    if (!Array.isArray(card.reviewNotes ?? [])) err('reviewNotes: must be an array of strings');
  } else if (card.status === 'published' || card.status === 'retired') {
    const rb = card.reviewedBy;
    if (!isObj(rb) || !isStr(rb.reviewerId) || !rb.reviewerId.trim() || !REVIEWER_ROLES.includes(rb.role)) {
      err(`reviewedBy: needs { reviewerId, role } with role in ${REVIEWER_ROLES.join(', ')}`); // SG-MED-011
    }
    const reviewed = parseDate(card.reviewedAt);
    if (!reviewed) err('reviewedAt: must be an ISO date');
    else if (reviewed > today) err('reviewedAt: in the future');
    else if (reviewAt) {
      const span = daysBetween(reviewed, reviewAt);
      if (span <= 0 || span > MAX_REVIEW_DAYS) err(`reviewAt: must be 1–${MAX_REVIEW_DAYS} days after reviewedAt`); // SG-MED-011
    }
    if (card.status === 'published' && reviewAt && reviewAt < today) err('reviewAt: past; card must be re-reviewed'); // SG-MED-006
    if (Array.isArray(card.reviewNotes) && card.reviewNotes.length > 0) err('reviewNotes: resolve and remove before publishing');
    if (Object.hasOwn(card, 'draftedAt')) err('draftedAt: remove on publish');
  }

  // 5. Reading grade
  const grade = fleschKincaid(gradedText(card));
  if (grade > MAX_GRADE) err(`readingGrade: computed ${grade}, max ${MAX_GRADE}`);
  // A card-level average can hide one jargon-heavy item; single-sentence FK is noisy, so the per-item ceiling is looser.
  for (const [where, text] of userFacing(card)) {
    if (where === 'title' || wordCount(text) < MIN_ITEM_WORDS) continue;
    const g = fleschKincaid([text]);
    if (g > MAX_ITEM_GRADE) err(`${where}: reading grade ${g}, max ${MAX_ITEM_GRADE} for a single item`);
  }
  if (typeof card.readingGrade !== 'number') err('readingGrade: number required (run with --fix-grade)');
  else if (Math.abs(card.readingGrade - grade) > 0.05) err(`readingGrade: stored ${card.readingGrade}, computed ${grade} (run with --fix-grade)`);

  return { errors, warnings, grade };
}

// ---------------------------------------------------------------------------------------------------------------
// Self-test: every scanner must fire on a known-bad string and stay quiet on a known-good one.
// ---------------------------------------------------------------------------------------------------------------

function selfTest() {
  const mustHit = [
    'You could go up to 5 mg next week.',
    'Take 2.5 mg with food.',
    'Ask about a lower dose.',
    'Your dosage may change.',
    'Up-titrate slowly.',
    'Skip your shot this week.',
    'Delay your next injection by a day.',
    'Stop taking Wegovy.',
    'Split the pen.',
    'Step down for a while.',
    'Move to the next strength.',
    'Inject 20 units.',
    'Great job, you lost 10 pounds!',
    'Keep losing!',
    'You will lose more weight.',
    'Congratulations on your progress.',
  ];
  const mustPass = [
    'Nausea often eases over time.',
    'Drink small sips of clear liquids often.',
    'Talk to your prescriber if you cannot keep liquids down.',
    'Hair shedding can happen with these medicines.',
    'Eat smaller meals more often.',
    'You lose up to 100 hairs from your scalp every day.',
  ];
  let failures = 0;
  for (const s of mustHit) if (scanText(s).length === 0) { failures += 1; console.error(`self-test: scanner missed: ${s}`); }
  for (const s of mustPass) if (scanText(s).length > 0) { failures += 1; console.error(`self-test: false positive (${scanText(s).join(', ')}): ${s}`); }
  const easy = fleschKincaid(['The cat sat on the mat.']);
  const hard = fleschKincaid(['Gastroesophageal reflux necessitates pharmacological intervention occasionally.']);
  if (!(easy < 3 && hard > 12)) { failures += 1; console.error(`self-test: grade sanity failed (${easy}, ${hard})`); }
  console.log(failures === 0 ? `self-test: ok (${mustHit.length} bad, ${mustPass.length} good, grade sanity)` : `self-test: ${failures} failure(s)`);
  return failures === 0;
}

// ---------------------------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------------------------

function main(argv) {
  const args = new Set(argv);
  const todayIdx = argv.indexOf('--today');
  const todayStr = todayIdx >= 0 ? argv[todayIdx + 1] : new Date().toISOString().slice(0, 10);
  const today = parseDate(todayStr);
  if (!today) { console.error('--today needs an ISO date'); return 2; }

  if (args.has('--self-test')) return selfTest() ? 0 : 1;
  if (!selfTest()) return 1;

  if (!fs.existsSync(CARDS_DIR)) { console.error(`no cards directory at ${CARDS_DIR}`); return 1; }
  const files = fs.readdirSync(CARDS_DIR).filter((f) => f.endsWith('.json')).sort();
  if (files.length === 0) { console.error('no cards found'); return 1; }

  let failed = 0;
  let warned = 0;
  const ids = new Map();
  for (const file of files) {
    const full = path.join(CARDS_DIR, file);
    let card;
    try {
      card = JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch (e) {
      failed += 1;
      console.error(`FAIL ${file}\n  - not valid JSON (${e instanceof Error ? e.message : 'parse error'})`);
      continue;
    }
    const { errors, warnings, grade } = validateCard(card, { fileName: file, today });

    if (isObj(card) && isStr(card.id)) {
      if (ids.has(card.id)) errors.push(`id: duplicate of ${ids.get(card.id)}`);
      ids.set(card.id, file);
    }
    if (args.has('--require-published') && isObj(card) && card.status !== 'published') {
      errors.push(`status: ${String(card.status)} is not publishable (release gate)`);
    }
    if (args.has('--fix-grade') && grade !== null && isObj(card) && card.readingGrade !== grade) {
      card.readingGrade = grade;
      fs.writeFileSync(full, `${JSON.stringify(card, null, 2)}\n`);
      const i = errors.findIndex((e) => e.startsWith('readingGrade: stored') || e.startsWith('readingGrade: number'));
      if (i >= 0) errors.splice(i, 1);
    }

    if (errors.length) {
      failed += 1;
      console.error(`FAIL ${file} (grade ${grade})`);
      for (const e of errors) console.error(`  - ${e}`);
    } else {
      console.log(`ok   ${file} (grade ${grade}, status ${card.status})`);
    }
    for (const w of warnings) { warned += 1; console.warn(`  warn ${file}: ${w}`); }
  }
  console.log(`\n${files.length - failed}/${files.length} cards valid${warned ? `, ${warned} warning(s)` : ''}`);
  return failed === 0 ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
