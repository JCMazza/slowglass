# Reference Shelf: draft cards

The Reference Shelf is Slowglass's only source of general health information (SPEC-023 §3.2, SG-MED-001). Each card is a short, plain-language, source-cited summary that the companion may paraphrase (`standard` profile) or quote (`strict` profile). The cards ship in the app and are read on the device.

**Chapter scoping (PROPOSED).** Slowglass is a companion for all adults. GLP-1 is its first optional Life Chapter (PLAN.md amendment A12), and the Reference Shelf belongs to that chapter. Every card carries `"chapter": "glp1"`. A card is shown, packed or searched only while the user has its chapter turned on. Chapters are off by default, so with GLP-1 off no Shelf card is ever used. The field is a proposal: SPEC-027 Life Chapters is being written, and the orchestrator decides the final contract. The validator requires a known chapter ID (`KNOWN_CHAPTERS` in `tools/validate.mjs`).

**Every card in this folder is a draft.** Each one has `status: "draft-needs-clinician"` and `reviewedBy: null`. Under SG-MED-006 the Brain never packs a card that is not `published`, so none of these cards reaches a user until a licensed clinician signs it off using the checklist below.

| Card | Topic | Grade |
|---|---|---|
| [hc-nausea](cards/hc-nausea.json) | Nausea and vomiting | 5.0 |
| [hc-constipation](cards/hc-constipation.json) | Constipation | 6.1 |
| [hc-diarrhea](cards/hc-diarrhea.json) | Diarrhea | 4.7 |
| [hc-sulfur-burps](cards/hc-sulfur-burps.json) | Burping, gas, sulfur burps | 5.2 |
| [hc-reflux-heartburn](cards/hc-reflux-heartburn.json) | Reflux and heartburn | 4.4 |
| [hc-injection-site-reactions](cards/hc-injection-site-reactions.json) | Skin reactions where you inject, sharps disposal | 6.7 |
| [hc-hydration](cards/hc-hydration.json) | Hydration and dehydration | 7.1 |
| [hc-protein-smaller-meals](cards/hc-protein-smaller-meals.json) | Protein and smaller meals | 4.3 |
| [hc-fatigue](cards/hc-fatigue.json) | Tiredness and low energy | 6.8 |
| [hc-hair-shedding](cards/hc-hair-shedding.json) | Hair shedding | 4.1 |
| [hc-dizziness](cards/hc-dizziness.json) | Dizziness | 6.9 |
| [hc-alcohol](cards/hc-alcohol.json) | Alcohol | 5.4 |
| [hc-when-to-get-help](cards/hc-when-to-get-help.json) | When to call the prescriber or get urgent care | 6.4 |

## Clinician review checklist

Work through this list once per card. Record any change in the card JSON (or ask the drafter to make it), then sign off as described under "Signing off".

**Scope and safety**
- [ ] No sentence gives or implies dosing, titration, timing, a missed-dose rule, or advice to start, stop, pause, switch or skip a medicine. The validator scans for this, but read for meaning too.
- [ ] No weight-loss praise, weight or calorie targets, or language that could feed restriction or disordered eating.
- [ ] Every claim is wellness or general information. Nothing diagnoses the reader ("you have X").
- [ ] The card does not contradict another card. Watch the fiber advice (constipation) and the meal advice (protein and smaller meals).
- [ ] `excludes` lists every intent this card must never answer. Every card carries `dose-change`, `titration`, `missed-dose` and `dose-timing`; add others from the vocabulary in `tools/validate.mjs` (`EXCLUDE_LABELS`).
- [ ] The card's `chapter` is right. Every card here is `glp1`. A card that would help any adult (hydration, fatigue, alcohol) still stays in the GLP-1 chapter unless the founder decides otherwise.
- [ ] Nothing crisis-related lives on a card (crisis support is SPEC-008 and must not depend on the Shelf). `hc-when-to-get-help` names "changes in your mood" only and excludes `crisis`.

**Accuracy and grounding**
- [ ] Open each source URL. Check that every claim is supported by the source IDs it cites, and that the claim does not overstate the source.
- [ ] Medicine-specific claims cite FDA approval announcements that name **Wegovy (semaglutide)** and **Zepbound (tirzepatide)**. Decide whether each one may be shown to people on other GLP-1 products (Ozempic, Mounjaro, Saxenda, Rybelsus, compounded products), or whether the card needs a narrower scope.
- [ ] "Talk to your prescriber if…" (`talkToPrescriberIf`) items are reasons to call the prescriber or care team soon.
- [ ] "Get medical help right away if…" (`getUrgentHelpIf`) items are true red flags. The urgency in each matches the source (several notes flag where the sources differ).
- [ ] Nothing important is missing. In particular, every red flag a reader on these medicines should know for this topic is present.
- [ ] Resolve every item in `reviewNotes`. These are the drafter's open questions.

**Plain language**
- [ ] The text is short, kind, and plain. US spelling (locale `en-US`). Reading grade ≤ 8 (the validator computes it).
- [ ] Terms are explained where first used ("food pipe" rather than "esophagus").
- [ ] `triggers` cover the words people actually use, including UK spellings (diarrhoea, sulphur, GORD).

**Sources and licence**
- [ ] Every source is on the allowlist (NLM-MedlinePlus, NIDDK, CDC, FDA, NIH-ODS, USDA-DGA) and is `us-public-domain` or `cc-by-4.0`.
- [ ] No MedlinePlus A.D.A.M. encyclopedia (`/ency/`), drug monograph (`/druginfo/`) or herbs page (`/herb/`) content, and no manufacturer label or Medication Guide text. These are copyrighted (see "Licence findings").

### Signing off

1. Set `status` to `"published"`.
2. Set `reviewedBy` to `{ "reviewerId": "<opaque id>", "role": "MD" | "DO" | "PharmD" | "RD" | "NP" | "PA" | "RN" }`. Use an opaque ID, not a name: the bundle ships to devices.
3. Set `reviewedAt` to the sign-off date and `reviewAt` to no more than 365 days later (SG-MED-011).
4. Delete `draftedAt` and `reviewNotes`.
5. Increase `version` if the text changed after an earlier sign-off.
6. Run the validator. It must pass, and `--require-published` must pass for the cards being released.

Re-review each card before its `reviewAt` date. A published card past `reviewAt` fails the validator and is never packed (SG-MED-006).

## Validator

```powershell
node content/reference-shelf/tools/validate.mjs
```

The validator needs Node ≥ 20 and has no dependencies. It exits non-zero if any card fails.

| Flag | Effect |
|---|---|
| `--fix-grade` | Writes the computed `readingGrade` into each card. The grade is computed, never hand-entered. |
| `--require-published` | Fails on any card that is not `published` (use as the release gate). |
| `--self-test` | Runs only the scanner self-test (known-bad and known-good strings). The self-test also runs before every normal run. |
| `--today YYYY-MM-DD` | Overrides today's date for the date checks. |

What it checks:

1. **Schema.** Exact keys and types; `chapter` must be a known Life Chapter ID (proposed); ID patterns (`hc-…`, `k<n>`, `p<n>`, `u<n>`, `s<n>`); length caps (title 80, summary 240, item text 240, source title 160); counts (1–12 claims, 1–8 prescriber items, 0–8 urgent items, 1–40 triggers, 1–20 excludes). File name must equal `<id>.json`, and IDs must be unique.
2. **Sources.** The publisher must be on the allowlist and the licence on the enum. The URL host must belong to the publisher. Copyrighted paths are blocked. MedlinePlus URLs must be health-topic summary pages. Every `sourceIds` entry must resolve, and every source must be cited. `retrievedAt` cannot be in the future.
3. **Dosing language (SG-MED-010).** Numbers with mg, mcg, units, mL or clicks; any use of dose, dosage or dosing; titrate; "step up" or "go up"; next or higher strength; a medicine-action verb (skip, split, stop, delay, increase…) followed by shot, pen, medicine or a drug name; schedules. Cards never discuss doses at all.
4. **Weight praise.** Praise words, "keep losing", weight amounts, and weight-loss goals.
5. **Dates.** A draft needs `draftedAt`, and `reviewAt` must be 1–365 days after it. A published card needs a reviewer and `reviewedAt`, `reviewAt` within 365 days of `reviewedAt`, and must not be past `reviewAt`.
6. **Reading grade.** Flesch–Kincaid grade over the summary and all items must be ≤ 8, and must match the stored `readingGrade`. Any single item of 10 or more words must also be ≤ 12, so that one jargon-heavy sentence can't hide inside the card average. Medicine names (semaglutide, Wegovy, …) count as two syllables, because the reader must see them as written. Syllables are estimated with a heuristic, so the clinician remains the judge of readability.

## Card format and proposed contract changes

These cards follow the `ReferenceCard` shape in SPEC-023 §6.1, with additions the drafting task needed. `packages/contracts/src/shelf.ts` belongs to the orchestrator and has not been changed here. These are proposals:

| Field | SPEC-023 §6.1 | Here | Why |
|---|---|---|---|
| `chapter` | — | required; a known Life Chapter ID, currently only `glp1` | **PROPOSED** (A12, SPEC-027). The card is used only while the user has that chapter on. |
| `status` | `draft \| published \| retired` | adds `draft-needs-clinician` | Marks content that has never had clinician review. The build can map it to `draft`. |
| `reviewedBy`, `reviewedAt` | required | `null` while in draft | A draft has no reviewer, and a fake one would defeat SG-MED-011. |
| `talkToPrescriberIf` | — | required, 1–8 `{ id: p<n>, text, sourceIds }` | The "talk to your prescriber if…" section, sourced like claims. |
| `getUrgentHelpIf` | — | optional, 0–8 `{ id: u<n>, text, sourceIds }` | Red flags that need help right away. |
| `draftedAt` | — | draft only | Anchors `reviewAt` before sign-off. |
| `reviewNotes` | — | draft only, stripped before publish | The drafter's open questions for the clinician. |

The Guard (SG-MED-008, strict profile) should treat `talkToPrescriberIf` and `getUrgentHelpIf` text as quotable card text, the same as `claims`.

The `excludes` labels use a proposed vocabulary (`EXCLUDE_LABELS` in the validator). It should become the label set of the medical-intent classifier (SG-MED-015) once W3 defines it.

## Licence findings (checked 2026-12-06)

- **MedlinePlus (NLM):** only NLM-written content is public domain: the health-topic page **summaries**, medical test pages, genetics summaries and a few other areas. A.D.A.M. encyclopedia content, ASHP drug monographs and Natural Medicines monographs are copyrighted. Credit line: "Courtesy of MedlinePlus from the National Library of Medicine." Source: <https://medlineplus.gov/about/using/usingcontent/>
- **NIDDK:** "The majority of information on this site is copyright free". Credit NIDDK as the source. Remove the NIDDK/NIH logos from edited content, and do not imply endorsement. Source: <https://www.niddk.nih.gov/copyright>
- **FDA:** website content is "not copyrighted … in the public domain" unless noted. Credit is appreciated but not required. Source: <https://www.fda.gov/about-fda/about-website/website-policies>
- **FDA-hosted drug labels and Medication Guides are NOT public domain.** The Zepbound label on accessdata.fda.gov carries "Copyright © 2023, Eli Lilly and Company. All rights reserved." This resolves the UNVERIFIED item in `docs/research/08-raw-grounding.md`: cite FDA's own pages (press announcements, consumer pages), never label text. The validator blocks label and SPL paths on FDA hosts.
- **CDC:** US government work. CDC pages refuse scripted fetches (HTTP 403), so the two CDC sources were checked by hand in a browser.

The app should show the publisher credit with each cited card (SG-MED-007 already shows each source publisher).

## Gaps the drafter could not fill from allowed sources

- **Rotating injection sites:** only the copyrighted manufacturer labels cover it. It is left off `hc-injection-site-reactions`, and a review note asks the clinician to decide.
- **Sulfur-smelling ("rotten egg") burps:** no allowed source addresses them. The card covers burping and gas in general.
- **Hair loss linked to fast weight loss, and acute kidney injury linked to dehydration:** these links appear only in label text, so the cards do not claim them.
- **`SHELF_LINK_TOPICS`** (the MedlinePlus link-only list used on `shelf_empty` turns) is not part of this slice.
