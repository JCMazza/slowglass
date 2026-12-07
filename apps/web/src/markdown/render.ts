/**
 * A closed Markdown subset for the legal pages (SPEC-029 SG-PRIV-010, 013): headings (#, ##, ###),
 * paragraphs, `-` and `1.` lists with two-space continuation lines, `>` quotes, `|` tables, `---` rules,
 * `<!-- comments -->` (dropped) and `<!-- block:name -->` (replaced with trusted, pre-rendered HTML).
 * Anything else (raw HTML, images, code fences, indented code, nested lists, unresolved `{{placeholders}}`)
 * is an error, so a page never renders something nobody reviewed.
 * @complexity time O(n) in the source length; space O(n)
 */
import { renderInline } from './inline';

export interface RenderProblem {
  readonly line: number;
  readonly reason: string;
}
export type RenderResult =
  | { readonly ok: true; readonly html: string }
  | { readonly ok: false; readonly problems: readonly RenderProblem[] };

type Kind = 'p' | 'ul' | 'ol' | 'quote' | 'table';

const UNSUPPORTED: readonly (readonly [RegExp, string])[] = [
  [/\{\{|\}\}/u, 'unresolved placeholder'],
  [/^\s*(```|~~~)/u, 'code fences are not supported'],
  [/^ {4}\S|^\t/u, 'indented code is not supported'],
  [/^\s*</u, 'raw HTML is not supported'],
  [/!\[/u, 'images are not supported'],
  [/^ {2,}[-*] |^ {2,}\d+\. /u, 'nested lists are not supported'],
];

const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/gu, '')
    .replace(/&[a-z#0-9]+;/gu, '')
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-|-$/gu, '');

const cells = (row: string): string[] =>
  row
    .trim()
    .replace(/^\||\|$/gu, '')
    .split(/(?<!\\)\|/u)
    .map((c) => c.trim().replaceAll('\\|', '|'));

/** Line-by-line block parser; one instance per page. */
class Renderer {
  readonly out: string[] = [];
  readonly problems: RenderProblem[] = [];
  private kind: Kind | null = null;
  private lines: string[] = [];
  private lineNo = 0;

  private readonly blocks: Readonly<Record<string, string>>;

  constructor(blocks: Readonly<Record<string, string>>) {
    this.blocks = blocks;
  }

  feed(raw: string): void {
    this.lineNo++;
    const text = raw.trimEnd();
    if (this.comment(text)) return;
    const bad = UNSUPPORTED.find(([re]) => re.test(text));
    if (bad !== undefined) this.problem(bad[1]);
    else if (text === '') this.flush();
    else if (!this.heading(text) && !this.rule(text)) this.body(text);
  }

  flush(): void {
    const kind = this.kind;
    const lines = this.lines;
    this.kind = null;
    this.lines = [];
    if (kind === null) return;
    const items = (): string => lines.map((l) => `<li>${this.inline(l)}</li>`).join('');
    const html: Record<Kind, () => string> = {
      p: () => `<p>${this.inline(lines.join(' '))}</p>`,
      quote: () => `<blockquote><p>${this.inline(lines.join(' '))}</p></blockquote>`,
      ul: () => `<ul>${items()}</ul>`,
      ol: () => `<ol>${items()}</ol>`,
      table: () => this.table(lines),
    };
    this.out.push(html[kind]());
  }

  private problem(reason: string): void {
    this.problems.push({ line: this.lineNo, reason });
  }

  private inline(text: string): string {
    const found: string[] = [];
    const html = renderInline(text, found);
    for (const reason of found) this.problem(reason);
    return html;
  }

  private table(rows: readonly string[]): string {
    const [head, sep, ...body] = rows;
    if (head === undefined || sep === undefined || !/^\|?\s*:?-{3,}/u.test(sep)) {
      this.problem('table needs a header and a --- separator row');
      return '';
    }
    const th = cells(head).map((c) => `<th scope="col">${this.inline(c)}</th>`);
    const trs = body.map(
      (r) =>
        `<tr>${cells(r)
          .map((c) => `<td>${this.inline(c)}</td>`)
          .join('')}</tr>`,
    );
    return `<div class="table"><table><thead><tr>${th.join('')}</tr></thead><tbody>${trs.join('')}</tbody></table></div>`;
  }

  private add(kind: Kind, text: string): void {
    if (this.kind !== kind) {
      this.flush();
      this.kind = kind;
    }
    this.lines.push(text);
  }

  private comment(line: string): boolean {
    const m = /^<!--\s*(block:([a-z-]+)\s*)?(.*?)-->\s*$/u.exec(line);
    if (m === null) return false;
    this.flush();
    const name = m[2];
    if (name === undefined) return true;
    const block = this.blocks[name];
    if (block === undefined) this.problem(`unknown block ${name}`);
    else this.out.push(block);
    return true;
  }

  private heading(line: string): boolean {
    const m = /^(#{1,3}) (.+)$/u.exec(line);
    if (m === null) return false;
    this.flush();
    const level = String(m[1]?.length ?? 1);
    const text = this.inline(m[2] ?? '');
    this.out.push(`<h${level} id="${slug(text)}">${text}</h${level}>`);
    return true;
  }

  private rule(line: string): boolean {
    if (!/^-{3,}$/u.test(line)) return false;
    this.flush();
    this.out.push('<hr>');
    return true;
  }

  private body(text: string): void {
    const item = /^(-|\d+\.) (.*)$/u.exec(text);
    const listOpen = this.kind === 'ul' || this.kind === 'ol';
    if (item !== null) this.add(item[1] === '-' ? 'ul' : 'ol', item[2] ?? '');
    else if (listOpen && /^ {2}\S/u.test(text)) this.continueItem(text.trim());
    else if (text.startsWith('>')) this.add('quote', text.replace(/^>\s?/u, ''));
    else if (text.startsWith('|')) this.add('table', text);
    else this.add('p', text.trim());
  }

  private continueItem(text: string): void {
    const last = this.lines.length - 1;
    this.lines[last] = `${this.lines[last] ?? ''} ${text}`;
  }
}

/** Render a page body. `blocks` holds trusted HTML for `<!-- block:name -->` lines. */
export function renderMarkdown(src: string, blocks: Readonly<Record<string, string>> = {}): RenderResult {
  const r = new Renderer(blocks);
  for (const raw of src.replace(/\r\n?/gu, '\n').split('\n')) r.feed(raw);
  r.flush();
  return r.problems.length === 0 ? { ok: true, html: r.out.join('\n') } : { ok: false, problems: r.problems };
}
