/**
 * The per-step chain executor (owner W3; 06 §4.5, §5.5; SPEC-004, SPEC-005). Streams one model step as
 * Slowglass SSE frames and walks the fallback chain:
 * - an entry whose circuit breaker is open is skipped, but a step never ends untried because of breakers
 *   (SPEC-004/P4);
 * - before the first token of an attempt, a retryable error retries the same entry once after a jittered
 *   backoff, inside a 3 s step budget and the step deadline (SG-MODEL-030..033);
 * - a fallbackable error moves to the next entry; after the first token the relay keeps what it emitted
 *   and continues on the next entry inside the same response with a signed continuation: a new `meta`
 *   frame names the new model and there is NO `replace` (SG-RELAY-003);
 * - a refusal before any text was sent on a non-sensitive route escalates the step to the sensitive chain
 *   inside the same response, dropping any text the refusing model wrote that was still held (SG-MODEL-039);
 * - if nothing is left: `error{StreamDropped, partialChars, contSig}` after text, the typed error before.
 * The executor never throws: a failed write (client gone) aborts the upstream and ends quietly.
 */
import { isFallbackable, nextAdmitted, retryDelayMs, tripsBreaker } from '@slowglass/core';
import type { ModelRequest, ModelStreamError, SlidingBreaker } from '@slowglass/core';
import { finishRefusal, streamAttempt } from './attempt';
import type { ChainLink } from './chain';
import { newStep, restartScreen, writeAll, type Acc, type Outcome, type Step, type StepRun } from './step';

export type { Escalator, StepIo, StepPolicy, StepRun } from './step';

const CONT_MAX = 4000;

/** Breaker bookkeeping for one attempt's outcome (a cancellation or a gone client is no verdict). */
function record(breaker: SlidingBreaker, out: Outcome, now: number): void {
  if (out.kind === 'failed') {
    if (tripsBreaker(out.error)) breaker.recordFailure(now);
    else if (out.error.kind === 'cancelled') breaker.abandon();
    else breaker.recordSuccess(); // the upstream answered; the request itself was refused
    return;
  }
  if (out.kind === 'gone') breaker.abandon();
  else breaker.recordSuccess();
}

/**
 * The half-open probe slot `Walk.next()` may have claimed for a link. It is freed unless a verdict was
 * recorded: a client gone at `meta`, or a `meta` or provider that throws, would otherwise leave the
 * breaker half-open with its one slot taken, and the model skipped for the isolate's life (SG-MODEL-046).
 */
function probeSlot(breaker: SlidingBreaker) {
  const slot = { held: true };
  return {
    settle: (): void => {
      slot.held = false;
    },
    claim: (): void => {
      slot.held = true;
    },
    release: (): void => {
      if (slot.held) breaker.abandon();
    },
  };
}

interface LinkTry {
  readonly link: ChainLink;
  readonly req: ModelRequest;
  readonly breaker: SlidingBreaker;
  readonly slot: ReturnType<typeof probeSlot>;
}

/** The link's `meta`, then attempts with same-entry retries. @complexity O(attempts · stream) */
async function attempts(s: Step, { link, req, breaker, slot }: LinkTry): Promise<Outcome> {
  const { run, acc } = s;
  const { policy } = run;
  const gone = await writeAll(run, await run.io.meta(link));
  if (gone !== null) return gone;
  for (let attempt = 0; ; attempt++) {
    const before = acc.emitted.length;
    const out = await streamAttempt(s, link, req);
    record(breaker, out, policy.nowMs());
    slot.settle();
    if (out.kind !== 'failed') return out;
    const x = {
      attempt,
      spentMs: acc.retrySpentMs,
      emitted: acc.emitted.length > before,
      random: policy.random,
    };
    const delay = retryDelayMs(out.error, x);
    if (delay === null || out.error.kind !== 'provider') return out;
    // The deadline runs from the start of the step, not of this link (SG-MODEL-033).
    if (policy.nowMs() - s.startedMs + delay > policy.deadlineMs) return out;
    run.log.info('provider.retry', {
      providerId: out.error.providerId,
      modelKey: link.model.modelKey,
      attempt: attempt + 1,
      delayMs: delay,
    });
    acc.retrySpentMs += delay;
    await policy.sleep(delay);
    if (!breaker.allow(policy.nowMs())) return out;
    slot.claim();
  }
}

/** One chain entry; whatever way it ends, a probe slot without a verdict is freed. */
async function tryLink(s: Step, link: ChainLink, req: ModelRequest): Promise<Outcome> {
  const breaker = s.run.policy.breakers.get(link.model.modelKey);
  const slot = probeSlot(breaker);
  return attempts(s, { link, req, breaker, slot }).finally(slot.release);
}

async function withContinuation(run: StepRun, acc: Acc, base: ModelRequest): Promise<ModelRequest> {
  if (acc.emitted === '') return base;
  const partialText = acc.emitted.slice(-CONT_MAX);
  return { ...base, continuation: { partialText, contSig: await run.io.contSig(partialText) } };
}

async function terminalError(run: StepRun, acc: Acc, error: ModelStreamError | null): Promise<void> {
  if (error?.kind === 'cancelled') return;
  const dropped = acc.emitted !== '';
  const base = { type: 'error' as const, kind: error?.kind ?? 'provider', afterFirstToken: dropped };
  if (!dropped) {
    await run.io.write({ ...base, code: error?.code ?? 'Unavailable' });
    return;
  }
  const contSig = await run.io.droppedSig(acc.emitted.slice(-CONT_MAX));
  await run.io.write({ ...base, code: 'StreamDropped', partialChars: acc.emitted.length, contSig });
}

/** The walk over the chain: position, the request for the next entry, and the one refusal escalation. */
class Walk {
  chain: readonly ChainLink[];
  base: ModelRequest;
  req: ModelRequest;
  from = 0;
  triedAny = false;
  escalated = false;
  lastError: ModelStreamError | null = null;
  failedOn: ChainLink | null = null;
  readonly #s: Step;

  constructor(s: Step) {
    this.#s = s;
    this.chain = s.run.chain;
    this.base = s.run.request;
    this.req = s.run.request;
  }

  /** The next admitted entry (breakers checked now), logging the fallback when it follows a failure. */
  next(): ChainLink | null {
    const { policy, log } = this.#s.run;
    const now = policy.nowMs();
    const allow = (i: number): boolean => {
      const l = this.chain[i];
      return l !== undefined && policy.breakers.get(l.model.modelKey).allow(now);
    };
    const i = nextAdmitted(this.chain.length, { from: this.from, triedAny: this.triedAny }, allow);
    const link = i === null ? undefined : this.chain[i];
    if (link === undefined || i === null) return null;
    this.from = i + 1;
    this.triedAny = true;
    const code = this.lastError?.kind === 'provider' ? this.lastError.code : 'Unavailable';
    const from = this.failedOn;
    if (from !== null)
      log.info('provider.fallback', { from: from.model.modelKey, to: link.model.modelKey, code });
    this.failedOn = null;
    return link;
  }

  /**
   * After a refusal before any text was sent: move to the sensitive chain once (SG-MODEL-039). What the
   * refusing model wrote and the screen still held is dropped with its scan state, so the sensitive entry
   * starts clean and none of the refusal is glued onto its reply.
   */
  escalate(): boolean {
    if (this.escalated) return false;
    const esc = this.#s.run.escalator.onRefusal();
    if (esc === null) return false;
    restartScreen(this.#s);
    this.chain = esc.chain;
    this.base = esc.request;
    this.req = esc.request;
    this.from = 0;
    this.triedAny = false;
    this.escalated = true;
    return true;
  }

  /** A fallbackable failure on `link`: the next entry continues from the text already shown. */
  async failed(link: ChainLink, error: ModelStreamError): Promise<boolean> {
    this.lastError = error;
    if (!isFallbackable(error)) return false;
    this.failedOn = link;
    this.req = await withContinuation(this.#s.run, this.#s.acc, this.base);
    return true;
  }
}

/** Runs one step across the chain. @complexity time O(chain · attempts · stream) space O(emitted text) */
export async function runStep(run: StepRun): Promise<void> {
  const s = newStep(run);
  const w = new Walk(s);
  for (let link = w.next(); link !== null; link = w.next()) {
    const out = await tryLink(s, link, w.req);
    if (out.kind === 'finished') return;
    if (out.kind === 'gone') {
      run.abort();
      return;
    }
    if (out.kind === 'refused') {
      if (w.escalate()) continue;
      // Nowhere to escalate: the person still gets the words the model wrote before it refused.
      if ((await finishRefusal(s)).kind === 'gone') run.abort();
      return;
    }
    if (!(await w.failed(link, out.error))) break;
  }
  await terminalError(run, s.acc, w.lastError);
}
