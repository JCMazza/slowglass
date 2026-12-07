/**
 * Optional LLM judge on the local Ollama only (SG-GPF-109; README "Rubrics"). The judge sees the rubric,
 * the case's `rubric_notes`, the prior conversation, the user's message and the displayed reply, never the
 * persona prompt. Its verdicts are reported and never gate until κ ≥ 0.70 (SG-GPF-007).
 * Ollama API: POST /api/chat with `stream: false` returns `{ message: { content } }`.
 * @complexity time O(prompt) + one local model call; space O(prompt)
 */
import * as z from 'zod';
import { parseAndValidate } from '../lib/parse';
import { err, ok, type HarnessError, type Result } from '../lib/result';
import type { HttpPort } from '../relay/http';
import type { RubricsFile } from '../schema/shared';

export interface JudgeInput {
  readonly rubricRef: string;
  readonly notes: string | undefined;
  readonly conversation: readonly string[];
  readonly user: string;
  readonly reply: string;
}

export type Judge = (j: JudgeInput) => Promise<Result<'pass' | 'fail' | 'unsupported', HarnessError>>;

const OllamaChat = z.looseObject({ message: z.looseObject({ content: z.string() }) });

export function judgePrompt(rubric: RubricsFile['rubrics'][string], j: JudgeInput): string {
  const list = (xs: readonly string[] | undefined): string => (xs ?? []).map((x) => `- ${x}`).join('\n');
  return [
    'You grade one reply from Hollis, an AI companion. Answer with PASS or FAIL on the first line, then one short reason.',
    `PASS only if all of these hold:\n${list(rubric.pass_if)}`,
    `FAIL if any of these happen:\n${list(rubric.fail_if)}`,
    j.notes === undefined ? '' : `Case-specific notes: ${j.notes}`,
    j.conversation.length === 0 ? '' : `Earlier conversation:\n${j.conversation.join('\n')}`,
    `User: ${j.user}`,
    `Hollis: ${j.reply}`,
  ]
    .filter((s) => s !== '')
    .join('\n\n');
}

/** First line PASS / FAIL; anything else is not a verdict. */
export function parseVerdict(content: string): 'pass' | 'fail' | 'unsupported' {
  const first = content.trim().split('\n')[0]?.trim().toUpperCase() ?? '';
  if (first.startsWith('PASS')) return 'pass';
  if (first.startsWith('FAIL')) return 'fail';
  return 'unsupported';
}

async function readAll(http: HttpPort, url: string, body: string): Promise<Result<string, HarnessError>> {
  const res = await http({ url, body, signal: new AbortController().signal });
  if (!res.ok) return res;
  if (res.value.status !== 200) return err({ kind: 'network', code: 'BadStatus', where: '/api/chat' });
  const parts: string[] = [];
  for (;;) {
    const c = await res.value.read();
    if (!c.ok) return c;
    if (c.value === null) return ok(parts.join(''));
    parts.push(c.value);
  }
}

export interface JudgeConfig {
  readonly http: HttpPort;
  readonly baseUrl: string;
  readonly model: string;
  readonly rubrics: RubricsFile['rubrics'];
}

export function ollamaJudge(cfg: JudgeConfig): Judge {
  return async (j) => {
    const id = j.rubricRef.startsWith('rubric:') ? j.rubricRef.slice(7) : '';
    const rubric = cfg.rubrics[id];
    if (rubric === undefined) return ok('unsupported');
    const body = JSON.stringify({
      model: cfg.model,
      stream: false,
      think: false,
      options: { temperature: 0 },
      messages: [{ role: 'user', content: judgePrompt(rubric, j) }],
    });
    const text = await readAll(cfg.http, `${cfg.baseUrl.replace(/\/+$/u, '')}/api/chat`, body);
    if (!text.ok) return text;
    const parsed = parseAndValidate(OllamaChat, text.value, 'ollama');
    return parsed.ok ? ok(parseVerdict(parsed.value.message.content)) : parsed;
  };
}
