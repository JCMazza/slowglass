#!/usr/bin/env node
// Builds the engraved icon set. Node >= 20, no dependencies.
//
//   node assets-src/icons/build.mjs          write svg/*.svg, manifest.json, contact-sheet.svg and contact-sheet.html, then lint
//   node assets-src/icons/build.mjs --check  lint only: regenerate in memory and fail if the committed files differ or break the spec
//
// Lint (the shared stroke spec, art bible §8): viewBox 0 0 24 24; stroke-width 1.25 on the root only; round caps and
// joins; stroke currentColor; fill none everywhere; geometry inside the live area; every file under 2 KB; unique names.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svg, GRID, STROKE, LIVE_MIN, LIVE_MAX } from './lib/dsl.mjs';
import { ICONS } from './lib/icons.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'svg');
const PALETTE = join(here, '..', '..', 'design', 'palette.json');
const MAX_BYTES = 2048;
const NAME = /^[a-z]+(?:-[a-z]+)*$/u;

// ---------- geometry bounds from SVG markup ----------

/**
 * Points on an elliptical arc (SVG 1.1 F.6.5 endpoint-to-centre conversion), sampled so the lint sees the bulge
 * of the arc and not just its endpoints. O(steps).
 */
function arcPoints(x1, y1, rxIn, ryIn, phiDeg, large, sweep, x2, y2, steps = 32) {
  let rx = Math.abs(rxIn),
    ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [];
  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi),
    sin = Math.sin(phi);
  const dx = (x1 - x2) / 2,
    dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy,
    yp = -sin * dx + cos * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (k * rx * yp) / ry,
    cyp = (-k * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2,
    cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  else if (sweep && dt < 0) dt += 2 * Math.PI;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = t1 + (dt * i) / steps;
    const ex = rx * Math.cos(t),
      ey = ry * Math.sin(t);
    return [cos * ex - sin * ey + cx, sin * ex + cos * ey + cy];
  });
}

/** Endpoints of every path segment (absolute + relative commands). Curves use endpoints and control points; arcs are sampled. */
function pathPoints(d) {
  const pts = [];
  const tokens = d.match(/[MLHVCSQTAZmlhvcsqtaz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gu) ?? [];
  let i = 0,
    cmd = 'M',
    x = 0,
    y = 0,
    sx = 0,
    sy = 0;
  const take = (k) => tokens.slice(i, (i += k)).map(Number);
  const arity = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  while (i < tokens.length) {
    if (/[A-Za-z]/u.test(tokens[i])) cmd = tokens[i++];
    const up = cmd.toUpperCase();
    const rel = cmd !== up;
    if (up === 'Z') {
      x = sx;
      y = sy;
      continue;
    }
    const a = take(arity[up]);
    const bx = rel ? x : 0,
      by = rel ? y : 0;
    if (up === 'H') x = bx + a[0];
    else if (up === 'V') y = by + a[0];
    else if (up === 'A') {
      const ex = bx + a[5],
        ey = by + a[6];
      pts.push(...arcPoints(x, y, a[0], a[1], a[2], a[3] !== 0, a[4] !== 0, ex, ey));
      x = ex;
      y = ey;
    } else {
      for (let k = 0; k + 1 < a.length - 2; k += 2) pts.push([bx + a[k], by + a[k + 1]]);
      x = bx + a[a.length - 2];
      y = by + a[a.length - 1];
    }
    pts.push([x, y]);
    if (up === 'M') {
      sx = x;
      sy = y;
      cmd = rel ? 'l' : 'L';
    }
  }
  return pts;
}

function bounds(markup) {
  const pts = [];
  const attr = (el, k) => Number((el.match(new RegExp(`\\b${k}="([^"]+)"`, 'u')) ?? [])[1]);
  for (const el of markup.match(/<(circle|ellipse|rect|path)\b[^>]*>/gu) ?? []) {
    if (el.startsWith('<path')) pts.push(...pathPoints((el.match(/\bd="([^"]+)"/u) ?? [])[1] ?? ''));
    else if (el.startsWith('<circle')) {
      const [cx, cy, r] = ['cx', 'cy', 'r'].map((k) => attr(el, k));
      pts.push([cx - r, cy - r], [cx + r, cy + r]);
    } else if (el.startsWith('<ellipse')) {
      const [cx, cy, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map((k) => attr(el, k));
      pts.push([cx - rx, cy - ry], [cx + rx, cy + ry]);
    } else {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => attr(el, k));
      pts.push([x, y], [x + w, y + h]);
    }
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

// ---------- lint ----------
function lint(name, text) {
  const errs = [];
  const root = (text.match(/<svg\b[^>]*>/u) ?? [''])[0];
  const want = {
    viewBox: `0 0 ${GRID} ${GRID}`,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': String(STROKE),
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  for (const [k, v] of Object.entries(want)) {
    if (!root.includes(`${k}="${v}"`)) errs.push(`root ${k} must be "${v}"`);
  }
  const body = text.slice(root.length);
  if (/stroke-width=/u.test(body)) errs.push('stroke-width set below the root');
  if (/\bfill="(?!none")/u.test(text)) errs.push('a fill other than none');
  if (/\b(style|class|transform|opacity|filter|mask|clip-path)=/u.test(body))
    errs.push('style, class, transform, opacity, filter, mask or clip-path attribute');
  if (/<(image|text|linearGradient|radialGradient|pattern|use|g)\b/u.test(body))
    errs.push('disallowed element');
  if (!/<title>[^<]+<\/title>/u.test(text)) errs.push('missing <title>');
  const b = bounds(body);
  const half = STROKE / 2;
  if (
    b.minX - half < LIVE_MIN ||
    b.minY - half < LIVE_MIN ||
    b.maxX + half > LIVE_MAX ||
    b.maxY + half > LIVE_MAX
  ) {
    errs.push(`outside live area: ${[b.minX, b.minY, b.maxX, b.maxY].map((v) => v.toFixed(2)).join(', ')}`);
  }
  const bytes = Buffer.byteLength(text);
  if (bytes > MAX_BYTES) errs.push(`${bytes} bytes > ${MAX_BYTES}`);
  if (!NAME.test(name)) errs.push('name must be kebab-case');
  return errs;
}

// ---------- contact sheets ----------
function themeColours() {
  const p = JSON.parse(readFileSync(PALETTE, 'utf8'));
  const hex = (theme, token) => p.pigments[p.themes[theme][token]].hex;
  return {
    daylight: {
      ground: hex('daylight', 'surface.ground'),
      ink: hex('daylight', 'text.primary'),
      soft: hex('daylight', 'text.secondary'),
    },
    lamplight: {
      ground: hex('lamplight', 'surface.ground'),
      ink: hex('lamplight', 'text.primary'),
      soft: hex('lamplight', 'text.secondary'),
    },
  };
}

const inner = (text) =>
  text
    .replace(/^<svg\b[^>]*>/u, '')
    .replace(/<\/svg>\s*$/u, '')
    .replace(/<title>[^<]*<\/title>/u, '');

/** One SVG sheet: every icon at 48 px with constant hairline (stroke = 1.25 * 24 / size), both themes. */
function sheetSvg(files, colours) {
  const cols = 8,
    cell = 120,
    size = 48,
    pad = 24;
  const rows = Math.ceil(files.length / cols);
  const panelH = rows * cell + 50;
  const W = cols * cell + pad * 2;
  const parts = [];
  Object.entries(colours).forEach(([theme, c], t) => {
    const oy = t * panelH;
    parts.push(`<rect x="0" y="${oy}" width="${W}" height="${panelH}" fill="${c.ground}"/>`);
    parts.push(
      `<text x="${pad}" y="${oy + 30}" font-family="Instrument Sans, Helvetica, sans-serif" font-size="14" fill="${c.soft}">Slowglass engraved icons v1 · ${theme} · 48 px, hairline held at 1.25 px</text>`,
    );
    files.forEach(({ name, text }, i) => {
      const x = pad + (i % cols) * cell + (cell - size) / 2;
      const y = oy + 50 + Math.floor(i / cols) * cell;
      const sw = (STROKE * GRID) / size;
      parts.push(
        `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${c.ink}" stroke-width="${sw.toFixed(3)}" stroke-linecap="round" stroke-linejoin="round">${inner(text)}</svg>`,
        `<text x="${x + size / 2}" y="${y + size + 22}" text-anchor="middle" font-family="Instrument Sans, Helvetica, sans-serif" font-size="11" fill="${c.soft}">${name}</text>`,
      );
    });
  });
  const H = panelH * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('')}</svg>\n`;
}

/** HTML sheet: every icon at 16, 24, 32 and 48 px on both themes, for browser review. */
function sheetHtml(files, colours) {
  const sizes = [16, 24, 32, 48];
  const row = ({ name, text }) =>
    `<tr><th>${name}</th>${sizes
      .map(
        (s) =>
          `<td>${text.replace(/width="24" height="24"/u, `width="${s}" height="${s}"`).replace(/stroke-width="1.25"/u, `stroke-width="${((STROKE * GRID) / s).toFixed(3)}"`)}</td>`,
      )
      .join('')}</tr>`;
  const panel = (theme, c) =>
    `<section style="background:${c.ground};color:${c.ink}"><h2 style="color:${c.soft}">${theme}</h2><table><tr><th></th>${sizes.map((s) => `<th>${s}px</th>`).join('')}</tr>${files.map(row).join('')}</table></section>`;
  return `<!doctype html><meta charset="utf-8"><title>Slowglass icons v1</title>
<style>body{margin:0;display:flex;font:13px/1.4 "Instrument Sans",system-ui,sans-serif}section{flex:1;padding:24px}th{font-weight:400;text-align:left;padding:6px 16px 6px 0}td{padding:6px 16px}h2{font-weight:400;font-size:14px}</style>
${Object.entries(colours)
  .map(([t, c]) => panel(t, c))
  .join('')}
`;
}

// ---------- main ----------
const checkOnly = process.argv.includes('--check');
const seen = new Set();
const files = ICONS.map((icon) => {
  if (seen.has(icon.name)) throw new Error(`duplicate icon name ${icon.name}`);
  seen.add(icon.name);
  return { ...icon, text: svg(icon.name, icon.label, icon.draw()) };
});

let failures = 0;
for (const f of files) {
  const errs = lint(f.name, f.text);
  if (errs.length) {
    failures++;
    console.error(`FAIL ${f.name}: ${errs.join('; ')}`);
  }
}

const manifest =
  JSON.stringify(
    {
      version: '0.1.0',
      grid: GRID,
      stroke: STROKE,
      icons: files.map(({ name, group, label }) => ({ name, group, label })),
    },
    null,
    2,
  ) + '\n';

if (checkOnly) {
  for (const f of files) {
    const p = join(OUT, `${f.name}.svg`);
    if (!existsSync(p) || readFileSync(p, 'utf8') !== f.text) {
      failures++;
      console.error(`STALE ${f.name}.svg (run build.mjs)`);
    }
  }
  const extra = existsSync(OUT)
    ? readdirSync(OUT).filter((n) => n.endsWith('.svg') && !seen.has(n.slice(0, -4)))
    : [];
  for (const n of extra) {
    failures++;
    console.error(`ORPHAN svg/${n}`);
  }
  const mp = join(here, 'manifest.json');
  if (!existsSync(mp) || readFileSync(mp, 'utf8') !== manifest) {
    failures++;
    console.error('STALE manifest.json (run build.mjs)');
  }
} else {
  mkdirSync(OUT, { recursive: true });
  for (const f of files) writeFileSync(join(OUT, `${f.name}.svg`), f.text);
  writeFileSync(join(here, 'manifest.json'), manifest);
  const colours = themeColours();
  writeFileSync(join(here, 'contact-sheet.svg'), sheetSvg(files, colours));
  writeFileSync(join(here, 'contact-sheet.html'), sheetHtml(files, colours));
}

console.log(`${files.length} icons, ${failures} failure(s)`);
process.exit(failures ? 1 : 0);
