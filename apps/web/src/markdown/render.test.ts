import { fc, test as prop } from '@fast-check/vitest';
import { describe, expect, test } from 'vitest';
import { linkAllowed } from './inline';
import { renderMarkdown } from './render';

const html = (src: string, blocks: Record<string, string> = {}): string => {
  const r = renderMarkdown(src, blocks);
  if (!r.ok) throw new Error(r.problems.map((p) => p.reason).join('; '));
  return r.html;
};
const problems = (src: string): string[] => {
  const r = renderMarkdown(src);
  return r.ok ? [] : r.problems.map((p) => p.reason);
};

describe('markdown subset', () => {
  prop.prop([fc.string({ unit: 'binary', maxLength: 400 })])(
    'SG-PRIV-010 SPEC-029/P4 rendered HTML holds no <script and no unescaped < from the source',
    (s) => {
      const r = renderMarkdown(s);
      if (!r.ok) return;
      expect(r.html.toLowerCase()).not.toContain('<script');
      const tags = r.html.match(/<\/?[a-z][a-z0-9]*/gu) ?? [];
      const allowed =
        /^<\/?(p|h[123]|ul|ol|li|blockquote|hr|strong|em|code|a|div|table|thead|tbody|tr|th|td)$/u;
      expect(tags.filter((t) => !allowed.test(t))).toEqual([]);
    },
  );

  test('SG-PRIV-010 headings, lists, quotes, tables and inline marks render', () => {
    const out = html(
      '# Title\n\nA **bold** and *soft* `code` [link](https://example.org).\n\n- one\n  more\n- two\n\n1. first\n\n> quote\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n---',
    );
    expect(out).toContain('<h1 id="title">Title</h1>');
    expect(out).toContain('<strong>bold</strong> and <em>soft</em> <code>code</code>');
    expect(out).toContain('<a href="https://example.org">link</a>');
    expect(out).toContain('<ul><li>one more</li><li>two</li></ul>');
    expect(out).toContain('<ol><li>first</li></ol>');
    expect(out).toContain('<blockquote><p>quote</p></blockquote>');
    expect(out).toContain('<th scope="col">A</th>');
    expect(out).toContain('<td>2</td>');
    expect(out).toContain('<hr>');
  });

  test('SG-PRIV-013 placeholders, raw HTML, images, code fences and nested lists fail', () => {
    expect(problems('Hello {{legalName}}')).toEqual(['unresolved placeholder']);
    expect(problems('<script>alert(1)</script>')).toEqual(['raw HTML is not supported']);
    expect(problems('![x](https://example.org/a.png)')).toEqual(['images are not supported']);
    expect(problems('```\ncode\n```')).toEqual([
      'code fences are not supported',
      'code fences are not supported',
    ]);
    expect(problems('- a\n  - b')).toEqual(['nested lists are not supported']);
    expect(problems('<!-- block:nope -->')).toEqual(['unknown block nope']);
  });

  test('SG-PRIV-013 inline HTML in text is escaped, comments are dropped, blocks are inserted', () => {
    expect(html('a <b onclick=x> c')).toBe('<p>a &lt;b onclick=x&gt; c</p>');
    expect(html('<!-- a note for counsel -->\ntext')).toBe('<p>text</p>');
    expect(html('<!-- block:t -->', { t: '<table></table>' })).toBe('<table></table>');
  });

  test('SG-PRIV-014 only https, mailto, tel, sms and site-relative links are allowed', () => {
    for (const ok of ['https://a.org/x', 'mailto:a@b.org', 'tel:988', 'sms:741741', '/privacy', '#top']) {
      expect(linkAllowed(ok), ok).toBe(true);
    }
    for (const bad of [
      'http://a.org',
      'javascript:alert(1)',
      '//evil.org',
      'data:text/html,x',
      'privacy.html',
    ]) {
      expect(linkAllowed(bad), bad).toBe(false);
    }
    expect(problems('[x](javascript:alert(1))')).toEqual(['link scheme not allowed: javascript:alert(1']);
  });
});
