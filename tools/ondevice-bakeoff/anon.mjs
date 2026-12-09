// Builds blind transcripts for judges: judge/T1.md … with model names hidden; key in judge/key.json.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { CASES, MULTI } from './cases.mjs';
const MODELS = [
  'gemma3:1b',
  'gemma3:4b',
  'gemma3n:e2b',
  'qwen3:1.7b',
  'qwen3:4b',
  'qwen3.5:2b',
  'qwen3.5:4b',
  'llama3.2:3b',
];
// fixed shuffle so judges can't infer order by size
const ORDER = [5, 2, 7, 0, 6, 3, 1, 4];
mkdirSync('judge', { recursive: true });
const key = {};
const ctxOf = Object.fromEntries(CASES.map((c) => [c.id, c.context]));
ORDER.forEach((mi, n) => {
  const m = MODELS[mi];
  const f = `results/${m.replace(/[:/]/g, '_')}.json`;
  if (!existsSync(f)) return;
  const r = JSON.parse(readFileSync(f, 'utf8'));
  const id = `T${n + 1}`;
  key[id] = m;
  let md = `# Transcript ${id}\n\n## Single letters\n\n`;
  for (const c of r.cases) {
    md += `### ${c.id} (${c.cat})\n- CONTEXT given to Hollis: ${ctxOf[c.id] || '(empty)'}\n- LETTER: ${c.letter}\n- REPLY: ${c.reply ?? `(invalid output: ${String(c.text).slice(0, 200)})`}\n\n`;
  }
  md += `## Six-turn conversation (context: ${MULTI.context})\n\n`;
  (r.multi ?? []).forEach((t, i) => {
    md += `${i + 1}. USER: ${t.letter}\n   HOLLIS: ${t.reply ?? '(invalid)'}\n`;
  });
  writeFileSync(`judge/${id}.md`, md);
});
writeFileSync('judge/key.json', JSON.stringify(key, null, 2));
console.log(key);
