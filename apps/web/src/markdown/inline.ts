/**
 * Inline Markdown subset: **strong**, *em*, `code` and [text](url). The source is HTML-escaped first, so no
 * markup from the source survives (SPEC-029/P4); links must use https, mailto, tel, sms or a site-relative
 * path (SG-PRIV-014).
 * @complexity time O(n) per line of n characters; space O(n)
 */

export function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const unescape = (s: string): string =>
  s
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');

/** SG-PRIV-014: https, mailto, tel, sms, a site-relative path or an in-page anchor. */
export function linkAllowed(href: string): boolean {
  if (/^\/(?!\/)/u.test(href) || /^#[\w-]+$/u.test(href)) return true;
  return /^(?:https:\/\/[^\s/]+|mailto:[^\s]+@[^\s]+|tel:\+?[\d-]+|sms:\+?[\d-]+)/u.test(href);
}

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/gu;

/** Render one line of inline Markdown, collecting bad links into `problems`. */
export function renderInline(text: string, problems: string[]): string {
  const escaped = escapeHtml(text);
  const linked = escaped.replace(LINK, (_m, label: string, href: string) => {
    const raw = unescape(href);
    if (!linkAllowed(raw)) {
      problems.push(`link scheme not allowed: ${raw}`);
      return label;
    }
    return `<a href="${escapeHtml(raw)}">${label}</a>`;
  });
  return linked
    .replace(/`([^`]+)`/gu, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/gu, '<strong>$1</strong>')
    .replace(/(?<![\w*])\*([^*\s][^*]*)\*(?![\w*])/gu, '<em>$1</em>');
}
