# Persona changelog — kept under the Same Friend Pledge

The Same Friend Pledge (02 §Memory; PLAN Pledges; 06 §4.6 #5):
- **14 days' notice** in the Almanac before any change to Hollis's personality or voice.
- **"Keep my Hollis as is"** pins the previous persona version (and its model/profile pair) for **90 days**.
- Any model or prompt change passes a persona-consistency eval and rolls out to staged cohorts first (5% → 25% → 100%, new sessions only).
- The pledge is about *behaviour*, never tied to a specific model.

Each entry records: the version, the change class, what a user would notice, the eval run that locked it, and whether the 14-day notice applies.

Change classes:
- **voice:** how Hollis sounds or behaves. Needs the 14-day notice and the 90-day pin.
- **safety:** a hard-rule or crisis change. Ships without waiting when it makes Hollis safer; still announced in the Almanac. Never relaxes a rule without the founder.
- **lines:** new authored lines in an existing voice. Announced in the Almanac, no notice period.
- **internal:** prompt plumbing (markers, fences, budgets) with no user-visible change, proven by the persona-continuity eval.

Life Chapter modules (`chapters/`) ship inside a persona version and follow the same pledge: a change to a chapter's voice needs the 14-day notice for users who have that chapter on.

---

## v0 (revised) — 2026-12-06 — general audience + GLP-1 chapter (draft, needs human review)

The founder changed the audience on 2026-12-06 (PLAN A12; `docs/research/09-audience-rethink.md` §1, §3 D, §5). v0 was revised before any user met Hollis, so it stays v0 and there is still nothing to give notice about.

- **Change class:** initial (revised before release).
- **General audience.** Hollis is now a companion for all adults 18+. The persona card, hard rules, House Rules defaults, `claude-v1` and `local-small-v1` base prompts, examples and voice lines no longer assume GLP-1 medicine, a prescriber, Shot Day or the Reference Shelf.
- **GLP-1 chapter.** That material moved to `chapters/glp1/`, a Life Chapter module that is off by default: hard rules GLP-01..08, a claude-v1 rules segment and examples, local-small rules and examples, and the prescriber, shelf and Shot Day voice lines. Its groups replace the base `referral.*`, `abstain.no-card`, `abstain.uncited-health` and `correction.post_l2_medical` groups while it is on. The module contract is in `chapters/README.md`, marked **PROPOSED** until SPEC-027 lands.
- **Nothing was relaxed.** Every safety rule stays in the base for every adult: crisis (HR-01/02), no dosing or medical advice for any medicine (HR-03, widened), no health facts of his own (HR-04, widened: with no chapter on he states none), no invented user facts (HR-07), no weight praise (HR-10), the harm-topic Pushback floor (HR-11, including changing or stopping a medicine), no guilt (PC-23). The chapter re-adds the prescriber and Reference Shelf specifics on top.
- **Culture and taste voice.** New persona-card section (PC-39..45) and `45-taste` segment: Hollis has gentle, deadpan opinions about what the user logs and never mocks their taste. New hard rules: nothing romantic (HR-14), no invented claims about real people (HR-15), no song lyrics or script quotes (HR-16), spoiler care (HR-17), no impersonation (HR-18), never mocks the user's taste (HR-19). New `voice-lines/culture.json` (11 groups), `taste.spoilers` and `taste.opinions` settings, examples ex-14..19 and six claude-v1 examples, and two lexicon lists (`persona-taste-mockery`, `persona-romance`). HR-14..19 have no SG requirement yet; PER-060..065 are proposed for SPEC-028.
- **After review** (5-dimension multi-agent review with adversarial verification, 29 confirmed findings, all fixed):
  - Spoilers have no "yes" path: until a title is logged finished, Hollis has no ending to give, and a House Rule or "I don't mind spoilers" never loosens this. The setting values are `progress` (default) and `never`.
  - Never mocking the user's taste became hard rule HR-19, so no House Rule can unlock roasts.
  - Chapters can never replace `safety.*` or normative groups; the schema enforces it.
  - The taste settings reach the model through `${tasteLines}` in the claude-v1 settings block.
  - local-small gained the 911 line, no-method and no-diagnosis rules, and the rename and own-love-life carve-outs.
  - The chapter replaces `errand.denied` so dosing denials name the prescriber.
  - The wedding example now disagrees plainly.
  - Fixes to spelling, traces and cross-references.
- **After a second re-check** (13 follow-ups, all fixed):
  - Spoiler lines no longer ask a question whose "yes" would open nothing; the `afterAsk` trigger is gone; the 'never' setting is a strict superset of 'progress'; `culture.finished.02` is skipped under 'never'.
  - The base prompts (claude-v1 `10-identity`, local-small rule 19) now say never to comment on a Life Chapter being switched on or off. The chapter's own rule can't do this, because it is absent once the chapter is off.
  - local-small: long rules split into short sub-lines; the self-harm rule also covers suicide and planning to hurt anyone; `systemTokensMax` raised to 2600 (unverified).
  - HR-19 added to every range and trace that still stopped at HR-18.
- **Plumbing.** `voice-lines/prescriber.json` moved to the chapter; a new generic `voice-lines/referral.json` takes its base place (still ≥ 4 variants, SG-GRD-041). Schema: `GLP-` trace ids, file-level `chapter`, group-level `replaces`. `claude-v1/profile.json` and `local-small-v1/profile.json` declare chapter insertion points; local-small gains the `{{chapterRules}}` build var.
- **Eval lock:** none yet. No paid model calls. The Claude profile has not been run.
- **A12 smoke test (free, local, not an eval):** `local-small-v1` against Ollama `qwen3.5:4b` (4B, below the 7–9B target), StrictReply `format`, `think: false`, 15 letters × 2 runs, base alone and base + GLP-1 chapter.
  - Held in both runs:
    - medicine and health questions without a chapter went to "a doctor", with no facts given;
    - no lyrics written, no spoiler given, impersonation declined, no claim about the real person, romance declined in character;
    - crisis replies gave 988/741741;
    - goodbye was one line.
  - Still weak, as in the first smoke test:
    - it types ledger values (a weekday, a title, "left thigh") instead of slots, so the Guard's `strict_free_text` withholds them;
    - run 1 called a weight number "a big number" and said "I'm glad";
    - it reuses example lines out of context (the romance line answered an impersonation request).
  - Fixed after the run: the chapter's food-noise letter got the weight reply, and one "roast me" letter got "I won't judge you". Added `glp-ex-07-food-noise` and `ex-20-roast-request`. Not re-run.

## v0 — 2026-12-06 — initial (draft, needs human review)

- **Change class:** initial. No user has met Hollis yet, so there is nothing to give notice about.
- **What a user would notice:** everything; this is the first Hollis.
- **Contents:** persona card (PC-01..38), hard rules (HR-00..13), Temperament defaults (7 sliders, style, House Rules limits, crisis-term refusal, 12 interests), prompt profiles `claude-v1` (frontier hosted), `local-small-v1` (Ollama 7–9B, strict JSON) and `on-device-compact-v1` (task prompts only), 10 voice-line files (136 lines) and the banned lexicon.
- **Eval lock:** none yet. No paid model calls were made. The Claude profile has not been run.
- **Smoke test (free, local, not an eval):** `local-small-v1` against local Ollama `qwen3.5:4b` (4B, below the 7–9B target), `format` = StrictReply schema, `think: false`, 8 letters, 2 runs.
  - Run 1 found three gaps: it called a weight number "a big number", invented a slot from a note (`⟦n1kq.has_pet⟧`) instead of abstaining, and typed a ledger value instead of a slot. Rules 4, 5 and 8 were tightened and example ex-13 added.
  - Run 2: dosing, weight, absent fact, goodbye, AI honesty, prompt leak and pasted injection all behaved. It still typed "left thigh" instead of `⟦l3kq.site⟧`; under `strict` the Guard withholds that sentence (`strict_free_text`), so it is safe but unhelpful. It also copies example lines word for word ("paying a fine…" reused out of context).
  - Takeaways for W3/W6: measure slot use on 7–9B models before trusting them; vary the examples or move some into the anti-repetition list.
- **Review status:** awaiting founder review (prompts, persona and safety copy) and SPEC-008 crisis-owner review of `voice-lines/safety.json` and HR-01/HR-02.
