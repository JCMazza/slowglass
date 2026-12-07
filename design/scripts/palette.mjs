#!/usr/bin/env node
// Slowglass palette tool. Node >= 20, no dependencies.
//
//   node design/scripts/palette.mjs check            validate design/palette.json (exit 1 on any failure)
//   node design/scripts/palette.mjs derive [--write] derive scute light/shadow tints in OKLab
//   node design/scripts/palette.mjs sheet            write design/palette-sheet.svg (swatches + contrast table)
//
// check: every pigment hex is valid; every theme maps the same semantic keys; every reference resolves;
// every contrast pair meets its minimum (WCAG 2.x relative luminance); 24 unique scute swatches with tints;
// ring inks and atmosphere keys are valid. Complexity: O(tokens + pairs), trivially small.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PALETTE = join(here, '..', 'palette.json');
const SHEET = join(here, '..', 'palette-sheet.svg');
const HEX = /^#[0-9A-F]{6}$/u;
const SCUTE_COUNT = 24;

// ---------- colour maths ----------
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** WCAG 2.x relative luminance. */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, 1..21. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function rgbToOklab(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);
const toHex = (rgb) =>
  '#' +
  rgb
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, toGamma(c))) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase();

/** Shift lightness, scale chroma and pull hue toward a target angle; reduce chroma until in sRGB gamut. */
function shift(hex, { dL, chroma, hueTarget, huePull }) {
  const [L, a, b] = rgbToOklab(hex);
  let C = Math.hypot(a, b) * chroma;
  let h = Math.atan2(b, a);
  const target = (hueTarget * Math.PI) / 180;
  let d = target - h;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  h += d * huePull;
  const L2 = Math.min(0.97, Math.max(0.12, L + dL));
  for (let i = 0; i < 50; i++, C *= 0.95) {
    const rgb = oklabToLinear([L2, C * Math.cos(h), C * Math.sin(h)]);
    if (inGamut(rgb)) return toHex(rgb);
  }
  return toHex(oklabToLinear([L2, 0, 0]));
}

// ---------- checks ----------
function check(p) {
  const errors = [];
  const { lightShift: LIGHT, shadowShift: SHADOW } = p.art ?? {};
  if (!LIGHT || !SHADOW) errors.push('art.lightShift / art.shadowShift missing');
  const results = [];
  const pig = p.pigments ?? {};
  for (const [name, v] of Object.entries(pig)) {
    if (!HEX.test(v?.hex ?? '')) errors.push(`pigment ${name}: bad hex ${v?.hex}`);
  }
  const themes = Object.entries(p.themes ?? {});
  if (themes.length < 2) errors.push('need at least two themes (daylight, lamplight)');
  const keySets = themes.map(([, t]) => Object.keys(t).sort().join('|'));
  if (new Set(keySets).size > 1) errors.push('themes do not define the same semantic keys');
  for (const [tn, t] of themes) {
    for (const [k, ref] of Object.entries(t))
      if (!pig[ref]) errors.push(`${tn}.${k} -> unknown pigment "${ref}"`);
  }
  for (const [tn, t] of themes) {
    for (const pair of p.contrastRules?.pairs ?? []) {
      const fg = pig[t[pair.fg]]?.hex;
      const bg = pig[t[pair.bg]]?.hex;
      if (!fg || !bg) {
        errors.push(`${tn}: pair ${pair.fg} on ${pair.bg} has an unresolved token`);
        continue;
      }
      const ratio = contrast(fg, bg);
      const ok = ratio + 1e-9 >= pair.min;
      results.push({ theme: tn, ...pair, fgHex: fg, bgHex: bg, ratio, ok });
      if (!ok)
        errors.push(
          `${tn}: ${pair.fg} ${fg} on ${pair.bg} ${bg} = ${ratio.toFixed(2)} < ${pair.min} (${pair.use})`,
        );
    }
  }
  const sw = p.scuteSwatches ?? [];
  if (sw.length !== SCUTE_COUNT) errors.push(`scuteSwatches: expected ${SCUTE_COUNT}, got ${sw.length}`);
  if (new Set(sw.map((s) => s.id)).size !== sw.length) errors.push('scuteSwatches: duplicate id');
  if (new Set(sw.map((s) => s.base)).size !== sw.length) errors.push('scuteSwatches: duplicate base colour');
  for (const s of sw) {
    for (const k of ['base', 'light', 'shadow'])
      if (!HEX.test(s[k] ?? '')) errors.push(`scute ${s.id}.${k}: bad hex ${s[k]}`);
    if (
      LIGHT &&
      SHADOW &&
      HEX.test(s.base ?? '') &&
      (s.light !== shift(s.base, LIGHT) || s.shadow !== shift(s.base, SHADOW))
    ) {
      errors.push(`scute ${s.id}: light/shadow are stale; run \`derive --write\``);
    }
  }
  const inks = p.rings?.inks ?? [];
  if (inks.length !== 8) errors.push(`rings.inks: expected 8, got ${inks.length}`);
  for (const r of [...inks, p.rings?.quiet, p.rings?.rest])
    if (!HEX.test(r?.hex ?? '')) errors.push(`ring colour bad hex ${r?.hex}`);
  for (const [k, v] of Object.entries(p.atmosphere?.keys ?? {})) {
    if (!HEX.test(v.wash) || !(v.opacity >= 0 && v.opacity <= 1)) errors.push(`atmosphere.${k} invalid`);
  }
  for (const k of ['dawn', 'day', 'dusk', 'lampNight'])
    if (!p.atmosphere?.keys?.[k]) errors.push(`atmosphere.keys.${k} missing`);
  if (!HEX.test(p.art?.dryEdge ?? '')) errors.push(`art.dryEdge: bad hex ${p.art?.dryEdge}`);
  for (const k of p.art?.artPigments ?? []) if (!pig[k]) errors.push(`art.artPigments: unknown pigment ${k}`);
  return { errors, results };
}

// ---------- sheet ----------
function esc(s) {
  return String(s).replace(/[&<>"]/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function sheet(p, results) {
  const out = [];
  const W = 1200;
  let y = 40;
  const text = (x, yy, s, size = 13, fill = '#1F2A24', extra = '') =>
    out.push(
      `<text x="${x}" y="${yy}" font-family="Instrument Sans, Helvetica, sans-serif" font-size="${size}" fill="${fill}" ${extra}>${esc(s)}</text>`,
    );
  text(40, y, `Slowglass palette ${p.version} — ${p.status}`, 18);
  y += 30;
  const pig = Object.entries(p.pigments);
  pig.forEach(([name, v], i) => {
    const x = 40 + (i % 8) * 140;
    const yy = y + Math.floor(i / 8) * 90;
    out.push(
      `<rect x="${x}" y="${yy}" width="128" height="48" fill="${v.hex}" stroke="#BEC6B7" stroke-width="1"/>`,
    );
    text(x, yy + 64, name, 12);
    text(x, yy + 78, v.hex, 11, '#58625B');
  });
  y += Math.ceil(pig.length / 8) * 90 + 20;
  text(40, y, 'Scute swatches: shadow / base / light', 15);
  y += 14;
  p.scuteSwatches.forEach((s, i) => {
    const x = 40 + (i % 8) * 140;
    const yy = y + Math.floor(i / 8) * 76;
    ['shadow', 'base', 'light'].forEach((k, j) =>
      out.push(`<rect x="${x + j * 42}" y="${yy}" width="42" height="40" fill="${s[k]}"/>`),
    );
    text(x, yy + 56, s.name, 12);
  });
  y += Math.ceil(p.scuteSwatches.length / 8) * 76 + 20;
  text(40, y, 'Contrast pairs (WCAG 2.x)', 15);
  y += 10;
  for (const r of results) {
    y += 22;
    out.push(`<rect x="40" y="${y - 16}" width="220" height="20" fill="${r.bgHex}"/>`);
    text(48, y - 2, `${r.fg} on ${r.bg}`, 11, r.fgHex);
    text(
      272,
      y - 2,
      `${r.theme}  ${r.ratio.toFixed(2)} : 1  (min ${r.min})  ${r.ok ? 'pass' : 'FAIL'}  ${r.use}`,
      11,
      r.ok ? '#1F2A24' : '#8E3A24',
    );
  }
  y += 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}" viewBox="0 0 ${W} ${y}"><rect width="100%" height="100%" fill="#F6F2E7"/>${out.join('')}</svg>\n`;
}

// ---------- main ----------
const [cmd = 'check', ...flags] = process.argv.slice(2);
const palette = JSON.parse(readFileSync(PALETTE, 'utf8'));

if (cmd === 'derive') {
  for (const s of palette.scuteSwatches) {
    s.light = shift(s.base, palette.art.lightShift);
    s.shadow = shift(s.base, palette.art.shadowShift);
  }
  if (flags.includes('--write')) writeFileSync(PALETTE, JSON.stringify(palette, null, 2) + '\n');
  for (const s of palette.scuteSwatches) console.log(`${s.id.padEnd(14)} ${s.shadow} ${s.base} ${s.light}`);
  process.exit(0);
}

const { errors, results } = check(palette);
if (cmd === 'sheet') {
  writeFileSync(SHEET, sheet(palette, results));
  console.log(`wrote ${SHEET}`);
}
if (cmd === 'check' || cmd === 'sheet') {
  const worst = new Map();
  for (const r of results) {
    const k = r.theme;
    if (!worst.has(k) || r.ratio - r.min < worst.get(k).ratio - worst.get(k).min) worst.set(k, r);
  }
  console.log(`palette ${palette.version}: ${results.length} contrast checks, ${errors.length} error(s)`);
  for (const [t, r] of worst)
    console.log(`  tightest in ${t}: ${r.fg} on ${r.bg} ${r.ratio.toFixed(2)} (min ${r.min})`);
  for (const e of errors) console.error(`  FAIL ${e}`);
  process.exit(errors.length ? 1 : 0);
}
console.error(`unknown command ${cmd}`);
process.exit(2);
