# Engraved icon set (v1)

Code-generated line icons. Nothing here is hand-edited: change `lib/icons.mjs`, then rebuild.

```sh
node assets-src/icons/build.mjs          # writes svg/*.svg, manifest.json, contact-sheet.svg, contact-sheet.html
node assets-src/icons/build.mjs --check  # lint + "committed files are fresh" (for CI)
vips copy assets-src/icons/contact-sheet.svg assets-src/icons/contact-sheet.png   # optional PNG for review (libvips/librsvg)
```

Node 20+, no dependencies. The art direction is in `docs/design/art-bible.md` §8.

## Shared stroke spec

| Rule | Value |
|---|---|
| Grid | `viewBox="0 0 24 24"` |
| Stroke | `1.25`, set once on the root; never on an element |
| Caps and joins | round |
| Colour | `stroke="currentColor"`, `fill="none"` everywhere |
| Live area | 1–23 on both axes, stroke included |
| Shading | engraver's hatching only (`hatch()`), same 1.25 stroke, spacing ≥ 1.9 |
| Banned | fills, gradients, opacity, transforms, `<g>`, `<use>`, text, sparkles, glows, faces, scales or bodies |
| Size | < 2 KB per file |

`build.mjs` enforces every row except the subject-matter bans, which the contact-sheet review covers.

## Rendering in the app

- Use `react-native-svg` with the SVG source (or the generated component set W1 adds in `packages/design-system`).
- Hold the hairline: `strokeWidth = 1.25 * 24 / size`. At 16 px and below, the design-system wrapper switches to outlined strokes (05 §3.8); that conversion is a later build step, not in v1 of this generator.
- Colour comes from a semantic token (`text.primary`, `text.secondary`, `accent.primary`), never a literal.

## The set

51 icons in six groups (`manifest.json` has the labels used as accessible names):

- **rooms:** bench, pane, cabinet, potting-shed, week-dial, almanac
- **notes:** amend, strike, press, forget, receipt, search, off-record
- **letters:** send, letter, postcard, report
- **rituals:** ring, pot, crate, appointment, visit-brief, table-talk, site-rotation
- **keeping:** shell, lamp, mist, watering-can, fern, straw-box, keepsake, sun, moon, rough-day
- **system:** close, back, forward, add, check, more, undo, export, share, drawer, lock, bell, crisis-help, info, eye, eye-off, text-size

## Review

The icons are a gate G3 asset batch: the founder approves `contact-sheet.png` (both themes, 48 px) and the HTML sheet
(16/24/32/48 px). A changed icon needs a new approval.

## Note for the orchestrator

`05-asset-pipeline.md` placed the generator at `tools/icons/build.py` (Python + shapely). It lives here instead, as
dependency-free Node, because W1 owns `assets-src/**` and not `tools/icons/**`, and because CI already has Node.
Wire `node assets-src/icons/build.mjs --check` into `pnpm verify` when convenient.
