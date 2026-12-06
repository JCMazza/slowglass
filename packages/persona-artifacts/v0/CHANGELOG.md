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

---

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
