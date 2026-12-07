---
id: SPEC-029
title: Design system tokens, type and accessible primitives
status: draft
owner: W1
reviewers: [O, human]      # human: palette, type pairing and primitives at the gallery gate (G0)
safety_critical: false
systems: [design system, ThemeProvider, Text, Heading, Pane, Button, IconButton, Icon, Divider, Sheet, ListRow, TextField, Toggle, token generator, dev gallery]
areas: [UI]
adrs: []
flags: []
contracts: [DraftStore (design-system local port; proposed to O for core/ports if W4 adopts it)]
supersedes: null
---

# SPEC-029: Design system tokens, type and accessible primitives

<!-- Lite spec (SPEC-PROCESS, Dec 9–18 schedule): requirements, properties, budget rows. Number proposed by W1-S1; O allocates.
     Art direction is normative in docs/design/art-bible.md; colours in design/palette.json. -->

## 1. Problem

Every room the other streams build (Bench, Pane, Notebook, Rituals, Settings, Life Chapters, the taste ritual) needs the same colours, type, spacing, motion and controls, and they must be accessible from day one (WCAG 2.2 AA, 44 pt targets, 200% text, Reduce Motion). Today `packages/design-system` is a stub and the app hard-codes four hex values in `shared/ui/theme.ts`. This spec fixes the token set (generated from `design/palette.json`), the type scale, and ten primitives with their accessibility contract.

## 2. Goals and non-goals

- Goal: one typed token set for the daylight and lamplight themes, generated from the palette and checked against it in CI.
- Goal: primitives that make the accessible thing the default: roles, names, 44 pt targets, dynamic type, contrast proven from tokens, Reduce Motion.
- Goal: a dev gallery that shows every token and primitive in both themes for the founder's gate.
- Goal: nothing here blocks Life Chapters (SPEC-027: chapter home tiles name an icon by string key) or the taste ritual (SPEC-028: share cards reuse tokens and type).
- Non-goal: screens, copy, the composer's storage (W4, SPEC-025), the Hollis rig (SPEC-021), glasshouse plates, sound and haptics.
- Non-goal: confetti, sparkles, badges, streak counters or any reward primitive (07 §9, art bible §11). None will be added.

## 3. Requirements (EARS)

**Tokens**
- SG-UI-001 (ubiquitous) The token generator shall derive every colour token from `design/palette.json` and from no other source.
- SG-UI-002 (unwanted) If a generated token differs from `design/palette.json`, then the design system test suite shall fail and name the token.
- SG-UI-003 (ubiquitous) The design system shall expose the same semantic colour keys in the daylight and lamplight themes.
- SG-UI-004 (ubiquitous) The design system shall meet every palette contrast pair and every primitive colour pair at its stated minimum in both themes.
- SG-UI-005 (ubiquitous) The design system shall express spacing on a 4 pt base with layout steps on an 8 pt grid.
- SG-UI-006 (ubiquitous) The design system shall express elevation as paper layers (surface step, edge and underlay) and not as drop shadows.
- SG-UI-007 (ubiquitous) The design system shall animate with critically damped or eased motion that never overshoots its target.
- SG-UI-008 (state) While Reduce Motion is on, the design system shall replace every transform animation with a crossfade of at most 200 ms.

**Theme and type**
- SG-UI-009 (state) While no theme is pinned, the ThemeProvider shall follow the OS colour scheme: light gives daylight and dark gives lamplight.
- SG-UI-010 (optional) Where a theme is pinned, the ThemeProvider shall use the pinned theme whatever the OS colour scheme.
- SG-UI-011 (ubiquitous) The Text shall set each variant's family, size and line height from the art bible §5 type scale.
- SG-UI-012 (ubiquitous) The Text shall scale with the OS text size to at least 200% for every variant.
- SG-UI-013 (unwanted) If the brand fonts have not loaded or failed to load, then the Text shall render in the platform serif or sans fallback without blocking the screen.

**Primitives**
- SG-UI-014 (ubiquitous) The design system shall give each interactive primitive an accessibility role and a non-empty accessible name.
- SG-UI-015 (ubiquitous) The design system shall give each interactive primitive a touch target of at least 44 × 44 pt.
- SG-UI-016 (state) While a control is disabled, the control shall report the disabled state to assistive technology and ignore presses.
- SG-UI-017 (ubiquitous) The Icon shall draw the engraved icon set generated from `assets-src/icons/svg` with a 1.25 pt stroke at every size.
- SG-UI-018 (unwanted) If an Icon has no label, then the Icon shall be hidden from assistive technology.
- SG-UI-019 (ubiquitous) The Toggle shall expose the switch role and its checked state.
- SG-UI-020 (event) When the person presses the scrim, the close control or the Android back button, the Sheet shall call its close handler.
- SG-UI-021 (ubiquitous) The TextField shall keep every typed character across re-renders, error states and changes to its other props.
- SG-UI-022 (unwanted) If the typed text is longer than the TextField's soft limit, then the TextField shall keep every character and show the count.
- SG-UI-023 (ubiquitous) The TextField shall show an error as an icon plus a text label and not by colour alone.
- SG-UI-024 (state) While the app is a release build, the dev gallery routes shall redirect to the home route.

Related, owned elsewhere and cited by the tests: SPEC-025 SG-ERR-020/022 (draft saved within 300 ms and restored), SG-ERR-021 (flush on background), SG-ERR-028 (status not by colour alone), SG-ERR-030 (focus moves to a sheet's title).

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | round-trip | ∀ theme t, ∀ semantic key k: `THEMES[t].color` at k equals the hex of `palette.themes[t][k]` resolved through `palette.pigments` | SG-UI-001..003 | `tokens/tokens.test.ts` |
| P2 | invariant | ∀ theme, ∀ pair in `palette.contrastRules.pairs` ∪ `PRIMITIVE_PAIRS`: WCAG contrast ≥ min | SG-UI-004 | `a11y/contrast.test.ts` |
| P3 | invariant | ∀ motion token m, ∀ reduceMotion r: `motionFor(m, r)` has damping ratio ≥ 1 or an easing without overshoot; r ⇒ kind `fade` and duration ≤ 200 ms | SG-UI-007, SG-UI-008 | `tokens/motion.test.ts` |
| P4 | model-based | ∀ sequences of {type, set error, clear error, re-render with new props, change soft limit}: the field's text equals the concatenation of typed input | SG-UI-021, SG-UI-022 | `primitives/text-field.test.tsx` |
| P5 | invariant | ∀ icon names in `assets-src/icons/manifest.json`: a generated path exists, and its subpath count equals the SVG's element and `M` count | SG-UI-017 | `icon/icon.test.tsx` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | `palette.json` changes and `tokens.mjs` is not re-run | `pnpm verify` | the design-system tests fail naming the token | unit (P1) |
| A2 | Each primitive rendered in both themes | screen-reader query by role and name | every control is found by role and name and has a ≥ 44 pt target | RNTL |
| A3 | OS text size at 200% | the gallery is open | text scales, nothing is clipped or truncated | emulator screenshot `docs/design/review/` |
| A4 | Reduce Motion on | a Sheet opens | it fades in ≤ 200 ms with no slide | unit + emulator |
| A5 | A TextField with typed text | an error appears and the parent re-renders | the text is unchanged; the error shows an icon and words | unit (P4) |
| A6 | Fonts missing | any Text renders | fallback family, screen not blocked | unit |

## 6. Design

### 6.1 Contracts and ports

Local to the package (no `packages/contracts` change). `DraftStore` is the seam W4 implements over the `draft` row (SPEC-025 SG-ERR-020..022); the TextField only calls it.

```ts
export interface DraftStore { load(key: string): string | null; save(key: string, text: string): void }
export type ThemeName = 'daylight' | 'lamplight';
export type IconName = (typeof ICON_NAMES)[number];               // generated; isIconName(s) narrows a chapter's iconKey (SPEC-027)
```

### 6.2 State machine

n/a: primitives hold local UI state only (pressed, open, typed text).

### 6.3 Sequence

1. Build time (dev machine): `node design/scripts/tokens.mjs` reads `design/palette.json` and `assets-src/icons/{svg,manifest.json}` and writes `src/tokens/palette.generated.ts` and `src/icon/icons.generated.ts` (Prettier-formatted). `--check` fails on drift.
2. App start (device): the app loads the nine static OFL faces with expo-font; text renders in fallbacks until they load (SG-UI-013).
3. Render (device): `ThemeProvider` picks daylight or lamplight from the pin or the OS scheme; primitives read tokens through `useTheme()`.

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| Frozen theme objects (two) | token lookup | O(1) | O(T) | T ≈ 26 colours | Built once at module load; context passes a reference, so a theme switch is one re-render |
| `Record<IconName, string>` SVG path data | draw | O(segments) GPU | O(N·S) | N = 51, S ≤ 60 | Skia parses the string once per mount; no runtime SVG parser or extra native dependency |
| TextField draft timer | save | O(n) per save, ≤ 1 per 300 ms | O(n) | n ≤ 8,000 chars | Debounce keeps keystrokes cheap; flush on blur, background and unmount |

## 7. Complexity budget (RefDevice-A, p95, UNVERIFIED until benched)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| Theme switch | pin or OS scheme change | mounted themed nodes ≤ 500 | O(nodes) | O(1) | ≤ 50 ms | 0 | BENCH-UI-THEME | memoise heavy subtrees |
| Icon mount | each icon | S ≤ 60 segments | O(S) | O(S) | ≤ 1 ms | ≤ 2 KB per icon | BENCH-UI-ICON | cache parsed `SkPath` per name |
| Draft save | 300 ms after typing stops | n ≤ 8,000 | O(n) | O(n) | ≤ 2 ms JS | n bytes | BENCH-UI-DRAFT | raise debounce to 500 ms |

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent + retention |
|---|---|---|---|---|
| Tokens, type, primitives | device | UI | n/a | n/a (on device) |
| Fonts | bundled in the app | offline from first launch | n/a | n/a |

## 9. Privacy

| Field / artefact | Class | Stored where | In backup? | Reached by forget / erase? | Retention |
|---|---|---|---|---|---|
| Theme pin | P0 | settings (W4) | yes | erase | until changed |
| TextField text | P2 | memory; the injected `DraftStore` (W4) | per SPEC-025 | per SPEC-025 | per SPEC-025 |

- Logs: none. Primitives never log text, labels or values.
- Notification, widget or URL exposure: none.

## 10. Model-agnostic seam

- Ports and capability flags read: none.
- New capability flags proposed: none.
- Confirmation: this spec names no vendor model outside config entries. ☑
- Eval suites affected: none.

## 11. Errors

| Failure | kind / code | Retry / fallback | User-visible state (i18n key) | Logged as |
|---|---|---|---|---|
| Font load fails | asset / FontLoad (proposed) | fallback family for the session | none | `ui.font.failed{family}` by the app shell (W4) |
| Unknown icon key from a chapter manifest | validation (narrowed by `isIconName`) | caller shows the `info` glyph | none | caller's choice |
| Draft store throws | defect at the store adapter | text stays in memory | none | adapter's boundary |

## 12. Safety and humane limits

- Crisis path: the crisis line sits outside every boundary (STANDARDS §7) and does not depend on fonts or this package loading; crisis colour pairs are held to 7:1 (palette).
- Can anything here cut a reply mid-stream? No: primitives render text they are given; none truncates.
- Errand tier: n/a.

## 13. Gamification hook

- `domain_event` types emitted: none. No reward, streak, badge or celebration primitive exists (07 §9).

## 14. Rollout and kill switch

- Flag: none (static UI). Theme pin lives in settings.
- Migration: none.
- Rollback: OTA the previous JS bundle; fonts are bundled assets.

## 15. Tasks

### Wave 1 (W1-S1)
- [x] Generator + generated tokens and icons, drift check [SG-UI-001..003, P1, P5]
- [x] Spacing, radii, elevation, motion tokens with reduced variants [SG-UI-005..008, P3]
- [x] Fonts (OFL, static) and the type scale [SG-UI-011..013]
- [x] Ten primitives with RNTL accessibility tests [SG-UI-014..023, P2, P4]
- [x] Dev gallery in both themes [SG-UI-024]
- [ ] Emulator screenshots at 200% text and with Reduce Motion (the emulator crashed in W1-S1; steps in `docs/design/review/rig-spike.md`) [A3, A4 device half]

### Wave 2
- [ ] Latin subsetting of the fonts (fontTools `pyftsubset`) and the outlined-stroke icon variant at ≤ 16 pt (05 §3.8)
- [ ] Replace `apps/mobile/src/shared/ui/theme.ts` constants with tokens (W4 with W1)
- [ ] Benches BENCH-UI-THEME, BENCH-UI-ICON, BENCH-UI-DRAFT

## 16. Open questions and UNVERIFIED items

- Instrument Sans `tnum` and Newsreader old-style figures in the static instances (art bible §13). `type.tabular` asks for `tabular-nums`; the gallery shows whether the face honours it.
- Font loading app-wide belongs in the root layout (W4); in this slice only the dev routes load them.
- Large-text caps: every variant scales to ≥ 200%; display and title stop at 200% so one line still fits a 360 pt screen.

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| 2026-12-07 | W1-S1 (author) | draft | Lite spec written before code |
| | spec critic | | |
| | O | | |
