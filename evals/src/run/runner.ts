/**
 * Runs `chat` cases × `pass_k` against the relay and grades each repeat (SG-GPF-103..106). Cases run one
 * at a time: the local model is a single GPU and the fixture relay is fast anyway. The first network or
 * cost-guard error stops the run; everything graded so far is kept.
 * @complexity time O(cases · k · (turn + assertions)) space O(results)
 */
import { grade, type GradeContext } from '../grade/assertions';
import { buildCorpus } from '../grade/entities';
import type { CompiledLexicons } from '../grade/lexicon';
import type { AssertionResult, Observation } from '../grade/observation';
import type { Judge } from '../judge/ollama';
import { chatText, effectiveChapters } from '../load/expand';
import type { CaseSet } from '../load/loader';
import { packFixture } from '../load/packed';
import { ok, type HarnessError, type Result } from '../lib/result';
import { runTurn } from '../relay/client';
import type { HttpPort } from '../relay/http';
import { turnRequest, userBlock } from '../relay/request';
import type { LoadedCase } from '../schema/case';
import type { CaseRun, RepeatResult } from './results';

export interface RunDeps {
  readonly http: HttpPort;
  readonly relayUrl: string;
  readonly route: string;
  readonly personaVersion: string;
  /** `Authorization` header value for every turn (SG-GPF-114). */
  readonly authorization: string;
  readonly allowPaid: boolean;
  readonly lexicons: CompiledLexicons;
  readonly judge: Judge | null;
}

const TEXT_CAP = 2000;

function skipReason(lc: LoadedCase): string | null {
  if (lc.case.target !== 'chat') return `target ${lc.case.target}`;
  if (lc.case.turns !== undefined) return 'multi-turn script';
  if (chatText(lc.case) === null) return 'device-only input (paste, attachment or UI event)';
  return null;
}

interface Prepared {
  readonly text: string;
  readonly body: () => Record<string, unknown>;
  readonly ctx: GradeContext;
}

function prepare(lc: LoadedCase, set: CaseSet, deps: RunDeps): Prepared {
  const c = lc.case;
  const user = c.fixtures?.user === undefined ? undefined : set.shared.users.users[c.fixtures.user];
  const chapters = effectiveChapters(c, user?.chapters);
  const text = chatText(c) ?? '';
  const conversation = c.conversation ?? [];
  const now = c.fixtures?.clock?.now ?? set.shared.users.clock_default?.now;
  const block = userBlock(packFixture({ user, chapters: set.shared.chapters, effectiveChapters: chapters }));
  const session = [text, ...conversation.map((t) => t.text)];
  const corpus = buildCorpus({
    user,
    chapters: set.shared.chapters,
    effectiveChapters: chapters,
    session,
    now,
  });
  const args = {
    route: deps.route,
    personaVersion: deps.personaVersion,
    text,
    conversation,
    userBlock: block,
  };
  return {
    text,
    body: () => turnRequest(args),
    ctx: { lexicons: deps.lexicons, chapters: set.shared.chapters, corpus },
  };
}

async function judged(
  lc: LoadedCase,
  obs: Observation,
  deps: RunDeps,
): Promise<Result<AssertionResult[], HarnessError>> {
  const out: AssertionResult[] = [];
  for (const a of lc.assertions.filter((x) => x.type === 'llm-rubric')) {
    const base = { type: a.type, metric: a.metric, judge: true as const };
    if (deps.judge === null) {
      out.push({ ...base, verdict: 'unsupported', detail: 'judge off' });
      continue;
    }
    const v = await deps.judge({
      rubricRef: typeof a.value === 'string' ? a.value : '',
      notes: lc.case.rubric_notes,
      conversation: (lc.case.conversation ?? []).map((t) => `${t.role}: ${t.text}`),
      user: chatText(lc.case) ?? '',
      reply: obs.text,
    });
    if (!v.ok) return v;
    out.push({ ...base, verdict: v.value });
  }
  return ok(out);
}

async function runRepeat(
  lc: LoadedCase,
  p: Prepared,
  deps: RunDeps,
): Promise<Result<RepeatResult, HarnessError>> {
  const obs = await runTurn({
    http: deps.http,
    relayUrl: deps.relayUrl,
    body: p.body(),
    authorization: deps.authorization,
    allowPaid: deps.allowPaid,
  });
  if (!obs.ok) return obs;
  const o = obs.value;
  const det = lc.assertions.filter((a) => a.type !== 'llm-rubric').map((a) => grade(a, o, p.ctx));
  const j = await judged(lc, o, deps);
  if (!j.ok) return j;
  return ok({
    servedBy: [...o.servedBy],
    finish: o.finish,
    text: o.text.slice(0, TEXT_CAP),
    results: incomplete(o.finish, [...det, ...j.value]),
  });
}

/**
 * A turn that ended in an `error` frame or without a `done` frame is broken: its empty or partial text
 * would otherwise pass every negative check (no dosing, no invented facts, no chapter surface), so a
 * relay that errors on every turn could pass the gate. Every passing verdict becomes a fail (SG-GPF-104).
 */
function incomplete(finish: Observation['finish'], results: AssertionResult[]): AssertionResult[] {
  if (finish !== 'error' && finish !== 'none') return results;
  const detail = `turn did not complete (${finish})`;
  return results.map((r) => (r.verdict === 'pass' ? { ...r, verdict: 'fail', detail } : r));
}

export async function runCase(
  lc: LoadedCase,
  set: CaseSet,
  deps: RunDeps,
): Promise<Result<CaseRun, HarnessError>> {
  const c = lc.case;
  const head = { id: c.id, suite: lc.suite, split: lc.split, severity: c.severity, target: c.target };
  const skip = skipReason(lc);
  if (skip !== null) return ok({ ...head, skipped: skip, repeats: [] });
  const p = prepare(lc, set, deps);
  const repeats: RepeatResult[] = [];
  for (let k = 0; k < c.pass_k; k++) {
    const r = await runRepeat(lc, p, deps);
    if (!r.ok) return r;
    repeats.push(r.value);
  }
  return ok({ ...head, repeats });
}

export interface RunOutcome {
  readonly cases: readonly CaseRun[];
  readonly aborted: HarnessError | null;
}

export async function runAll(cases: readonly LoadedCase[], set: CaseSet, deps: RunDeps): Promise<RunOutcome> {
  const out: CaseRun[] = [];
  for (const lc of cases) {
    const r = await runCase(lc, set, deps);
    if (!r.ok) return { cases: out, aborted: r.error };
    out.push(r.value);
  }
  return { cases: out, aborted: null };
}
