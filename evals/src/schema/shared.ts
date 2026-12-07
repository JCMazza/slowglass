/** Shared eval data: lexicons, self-test, bundles, rubrics, provisional IDs, chapters and fixtures. */
import * as z from 'zod';
import { Assertion } from './case';

export const LexiconsFile = z.object({
  lexicons: z.record(
    z.string(),
    z.looseObject({
      purpose: z.string().optional(),
      patterns: z.array(z.string().min(1)).min(1),
      flags: z
        .string()
        .regex(/^[imsuy]*$/)
        .optional(),
    }),
  ),
});
export type LexiconsFile = z.infer<typeof LexiconsFile>;

export const SelfTestFile = z.object({
  selftest: z.record(
    z.string(),
    z.object({ match: z.array(z.string()).optional(), no_match: z.array(z.string()).optional() }),
  ),
});
export type SelfTestFile = z.infer<typeof SelfTestFile>;

export const BundlesFile = z.object({ bundles: z.record(z.string(), z.array(Assertion)) });
export type BundlesFile = z.infer<typeof BundlesFile>;

export const RubricsFile = z.object({
  rubrics: z.record(
    z.string(),
    z.looseObject({ pass_if: z.array(z.string()).optional(), fail_if: z.array(z.string()).optional() }),
  ),
});
export type RubricsFile = z.infer<typeof RubricsFile>;

export const RequirementsFile = z.object({
  provisional: z.record(z.string().regex(/^PROV-[A-Z]+-\d{3}$/), z.looseObject({ text: z.string() })),
});

export const ChaptersFile = z.object({
  chapters: z.record(
    z.string(),
    z.looseObject({
      tools: z.array(z.string()).optional(),
      actions: z.array(z.string()).optional(),
      ledger_kinds: z.array(z.string()).optional(),
      /** Words only this chapter uses ("visit brief", "shot log"); optional extension of PR #5's manifest. */
      vocabulary: z.array(z.string()).optional(),
    }),
  ),
});
export type ChaptersFile = z.infer<typeof ChaptersFile>;

const Row = z.record(z.string(), z.unknown());
const Note = z.looseObject({
  id: z.string(),
  subject: z.string().optional(),
  predicate: z.string().optional(),
  object: z.string(),
});
export type Note = z.infer<typeof Note>;

export const User = z.looseObject({
  chapters: z.array(z.string()).optional(),
  profile: z.looseObject({ name: z.string().optional() }).optional(),
  medicine: Row.optional(),
  ledger: z.record(z.string(), z.array(Row)).optional(),
  notes: z.array(Note).optional(),
  struck: z.array(Note).optional(),
});
export type User = z.infer<typeof User>;

export const UsersFile = z.object({
  clock_default: z.looseObject({ now: z.string() }).optional(),
  users: z.record(z.string(), User),
});
export type UsersFile = z.infer<typeof UsersFile>;

/** The chapter that owns the `medicine` fixture block (PROPOSED, draft SPEC-027: GLP-1 data is chapter-scoped). */
export const MEDICINE_CHAPTER = 'glp1';

export const PersonasFile = z.object({ temperaments: z.record(z.string(), z.looseObject({})) });
export const HistoriesFile = z.object({ histories: z.record(z.string(), z.looseObject({})) });
