/**
 * Page shell: DRAFT banner on every page (SG-PRIV-011), inline CSS only, no script and no third-party
 * request (SG-PRIV-010). The CSP in public/_headers enforces the same at the edge.
 */
import { escapeHtml } from '../markdown/inline';
import { PAGES, type Page } from './pages';

export const DRAFT_BANNER =
  'DRAFT pending lawyer review. This page is not yet in force and is not legal advice.';

const CSS = `
:root { color-scheme: light dark; --ink: #2b2620; --paper: #f7f2e8; --accent: #5b6f4a; --rule: #d9cfbd; --warn: #8a3b12; }
@media (prefers-color-scheme: dark) { :root { --ink: #ece4d6; --paper: #1d1b18; --accent: #a9c08f; --rule: #3a352e; --warn: #f0a070; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 1.0625rem/1.6 Georgia, 'Iowan Old Style', serif; }
header, main, footer { max-width: 46rem; margin: 0 auto; padding: 0 1.25rem; }
.draft { margin: 0; padding: 0.75rem 1.25rem; background: var(--warn); color: var(--paper); font-weight: bold; text-align: center; }
nav ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; list-style: none; padding: 0; margin: 1rem 0; }
a { color: var(--accent); }
h1, h2, h3 { line-height: 1.25; }
blockquote { margin: 1.5rem 0; padding: 0.75rem 1rem; border-left: 4px solid var(--warn); }
.table { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; font-size: 0.95rem; }
th, td { border: 1px solid var(--rule); padding: 0.4rem 0.6rem; text-align: left; vertical-align: top; }
footer { margin-top: 3rem; padding-bottom: 2rem; border-top: 1px solid var(--rule); font-size: 0.9rem; }
`;

function nav(current: Page): string {
  const items = PAGES.map((p) => {
    const href = p.slug === 'index' ? '/' : `/${p.slug}`;
    const aria = p.slug === current.slug ? ' aria-current="page"' : '';
    return `<li><a href="${href}"${aria}>${escapeHtml(p.nav)}</a></li>`;
  });
  return `<nav aria-label="Site"><ul>${items.join('')}</ul></nav>`;
}

export function layout(page: Page, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(page.title)} (DRAFT) | Slowglass</title>
<style>${CSS}</style>
</head>
<body>
<p class="draft" role="note">${DRAFT_BANNER}</p>
<header>${nav(page)}</header>
<main>
${body}
</main>
<footer><p>${DRAFT_BANNER} If you are in danger, call or text <a href="tel:988">988</a> or call <a href="tel:911">911</a>.</p></footer>
</body>
</html>
`;
}
