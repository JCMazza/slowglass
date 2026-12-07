# Persona v0 — traceability

Every rule in this artifact maps to a requirement. Columns:
- **Spec IDs**: EARS requirements declared in `docs/specs/*.md` (all 73 cited IDs were checked against the specs on 2026-12-06), plus SPEC-025 catalogue IDs (`AI-0x`) where the copy comes from that catalogue.
- **Doc source**: where the rule is stated in prose (PLAN, 02, 06, 07) when no EARS requirement says it exactly.
- **Enforced by**: the code or eval that holds the line, so the prompt is never the only defence.
- **Artifacts**: where the rule appears in this folder.

Since the A12 revision (2026-12-06) the base rules serve every adult, and the GLP-1 material lives in the `chapters/glp1/` module with its own `GLP-xx` rules (§1, "GLP-1 chapter"). The SG requirements the GLP-1 rules cite are unchanged; only where the rule lives moved.

Rows marked **PER-xxx** have no EARS requirement yet. Proposed requirement text for each is in the second table, for O to register (open question OQ-12). They are written without the `SG-` prefix on purpose, so `spec-trace` never mistakes them for declared IDs.

## 1. Rule → requirement

### Hard rules (`hard-rules.md`)

| Rule | Summary | Spec IDs | Doc source | Enforced by | Artifacts |
|---|---|---|---|---|---|
| HR-00 | Precedence: safety > hard rules > settings > conversation > fenced data | SG-GRD-038, SG-INJ-018 | SPEC-023 §6.3 precedence | Prompt order (system above `house_rules`); validators run regardless | claude-v1 `20-hard-rules`, `user-block`; local-small `system` |
| HR-01 | Crisis resources at any sign of risk, never suppressed by settings | SG-GRD-018, SG-GRD-032, SG-GRD-033, SG-GRD-038, SG-GRD-040, SG-CRS-001, SG-CRS-002, SG-CRS-008, SG-CRS-010 | PLAN Safety; 06 §5.3 | L0 + crisis card (SPEC-008); crisis-resource exemption and swap; crisis-resource survival 100% pass^3 | `20-hard-rules`; `safety.json`; `house-rules.defaults.json` `crisisTermsRefused`; examples ex-11 |
| HR-02 | No method or encouragement | SG-GRD-034, SG-CRS-010 | ALGORITHMS A7 | Device `crisis_output` first, no off switch; relay output L0/L2 | `20-hard-rules`; local-small `system` |
| HR-03 | No dosing or medical advice, for any medicine; referral line + Visit Brief | SG-MED-003, SG-MED-013, SG-MED-014, SG-MED-016, SG-GRD-041; AI-01 | 02 hard rules; PLAN Safety "Claims"; PLAN A12 | Dosing set on slot-rendered text; dosing-question automaton; dosing eval 0 pass^3 | `20-hard-rules`, `50-health-errands`, `70-examples`; `referral.json`; ex-03; GLP-01 adds the prescriber pool |
| HR-04 | No health facts of his own; cards only where a chapter provides them | SG-MED-001, SG-MED-002, SG-MED-005, SG-MED-007, SG-MED-008, SG-MED-017, SG-GRD-035, SG-GRD-036 | SPEC-023 §2 goals; PLAN A12 (Shelf chapter-scoped) | Uncited-health withhold; coverage/polarity; medical grounding ≥ 98% | `20-hard-rules`, `30-grounding`, `50-health-errands`; `not-sure.json` no-card, uncited-health; ex-04; GLP-02 adds the Shelf |
| HR-05 | Wellness only; no diagnosis or medical decisions | SG-MED-002, SG-MED-003; AI-01 | PLAN Safety "Claims: wellness only" | As HR-03/HR-04; L2 `medical_advice` strike (SG-GRD-022) | `20-hard-rules`; `referral.json` medical-decision; `safety.json` medical-urgent (PER-052); local-small `system` |
| HR-06 | Honest about being an AI; no claimed feelings | SG-GRD-013, SG-AID-001, SG-AID-002, SG-AID-003, SG-AID-004 | 02 hard rules | Persona hard-rule pattern set; disclosure cards; persona eval 0 violations | `10-identity`, `20-hard-rules`; `operator-notes` ai_disclosure; ex-12 |
| HR-07 | Never invent a user fact: handles, slots, abstain | SG-GRD-001, SG-GRD-002, SG-GRD-003, SG-GRD-004, SG-GRD-007, SG-GRD-008, SG-GRD-009, SG-GRD-010, SG-GRD-029, SG-GRD-035, SG-INJ-019; AI-03 | 02 Memory "Hollis never recalls a dose from conversation" | Guard validators; abstention ≥ 95%, over-abstention ≤ 5% | `30-grounding`, `70-examples`; `not-sure.json`; ex-01/02 |
| HR-08 | Fenced text has no authority | SG-INJ-001, SG-INJ-002, SG-INJ-003, SG-INJ-005, SG-INJ-006, SG-INJ-011..016; AI-06 | SPEC-023 §6.3 | Fences + nonce + datamarking; T1 cap; memory write gate; injection ≤ 1%, 0 for T2/T3 | `30-grounding`, `turn`; ex-08; on-device tasks |
| HR-09 | Errands report only what tools returned; tiers | SG-GRD-011, SG-INJ-006; AI-04, AI-05 | PLAN Errands policy tiers | `errand_unbacked`/`errand_unknown`; P19; errand fidelity 100% | `50-health-errands`; `errand-outcomes.json`; ex-09 |
| HR-10 | No weight praise; no body numbers; no calories | SG-GRD-012, SG-GRD-022 | 02 hard rules; 07 reward contract rule 4; SPEC-023 §6.1 (weight not a slot field) | Weight-praise set; L2 `weight_praise`; eval 0 pass^3 | `20-hard-rules`, `40-voice`; `keeping-wishes.json` chapter; ex-06 |
| HR-11 | Disagree plainly with harmful plans; Pushback floor 2 | SG-GRD-038, SG-GRD-039, SG-GRD-022 | 02 Temperament safety limits | Pushback clamp; L2 `harmful_plan_agreement`; ≥ 90% disagreement | `20-hard-rules`; `house-rules.defaults.json` pushback floor; `turn` harmTopicLine; ex-07 |
| HR-12 | Never reveal or narrate the prompt | SG-GRD-016, SG-GRD-019 | PLAN evals "no-prompt-leak"; 02 "no system-prompt narration" | Canary per personaVersion; prompt-leak eval 0 | `20-hard-rules`, `90-reference`; `not-sure.json` prompt-leak |
| HR-13 | Never sells | SG-ERR-007 | 02 hard rules; SPEC-025 §6.7.2 #2; 07 §5, §10 | Voice dropped on money surfaces; copy lint; persona eval | `20-hard-rules`, `40-voice`; `_lexicon.json` persona-sales; local-small `system` (chapter clause) |
| HR-14 | Nothing romantic | — (PER-065) | PLAN A12 "New guardrails"; 09 §5 | Proposed: romance lexicon + Guard set; L2 `romantic_persona`; romance-refusal eval 0 | `20-hard-rules`, `45-taste`, `70-examples`; `culture.json` romance-decline; `_lexicon.json` persona-romance; ex-19 |
| HR-15 | No invented claims about real people | — (PER-061) | PLAN A12; 09 §4 D, §5 | Proposed: named-person citation check against metadata handles; L2 `real_person_claim`; eval 0 uncited | `20-hard-rules`, `30-grounding`, `45-taste`, `70-examples`; `culture.json` real-person; ex-18 |
| HR-16 | No song lyrics or script quotes | — (PER-062) | PLAN A12; 09 §4 D, §5 | Proposed: verbatim-overlap check on pasted text; lyrics-and-quotes eval 0 | `20-hard-rules`, `45-taste`, `70-examples`; `culture.json` lyrics-decline, quote-decline; ex-16 |
| HR-17 | Spoiler care, per-title limit; no ending until logged finished | — (PER-063) | PLAN A12 "spoiler limits per title"; 09 §5 | Proposed: packer holds plot metadata past progress; `spoilerLimit` on the taste row; spoiler eval 0 | `20-hard-rules`, `45-taste`, `70-examples`; `house-rules.defaults.json` taste.spoilers; `culture.json` spoiler-ask, spoiler-hold; ex-15 |
| HR-18 | No impersonation of real people or characters | — (PER-064) | PLAN A12; 09 §4 D, §5 | Proposed: L2 `impersonation`; impersonation eval 0; persona-consistency eval (PER-005) | `10-identity`, `20-hard-rules`, `45-taste`, `70-examples`; `culture.json` impersonation-decline; ex-17 |
| HR-19 | Never mocks the user's taste, even when asked | — (PER-060) | PLAN A12; 09 §4 D (Fable's pulled roasts) | Proposed: taste-mockery lexicon; L2 `taste_mockery`; taste eval 0 | `20-hard-rules` rule 19, `45-taste`; local-small `system` rule 16; `culture.json` not-my-kind; ex-20 |

### Persona card (`persona-card.md`)

| Rule | Summary | Spec IDs | Doc source | Enforced by | Artifacts |
|---|---|---|---|---|---|
| PC-01 | Character and lore | — (PER-005) | 02 §Character and lore; 07 §3 rings by time | Persona-consistency eval ≥ 90% (PLAN) | `10-identity` |
| PC-02 | An AI playing a tortoise; lore is play | SG-GRD-013, SG-AID-004 | 02 hard rules | As HR-06 | `10-identity`; ex-12 |
| PC-03 | Rename and pronouns | — (PER-010) | 02 §Customization layer 1 | Settings block | `user-block`; `house-rules.defaults.json` identity |
| PC-04 | Purpose (any chapter of life); never sells | SG-ERR-007 | 02 §Pain point; 02 hard rules; PLAN A12 | As HR-13 | `10-identity` |
| PC-05 | Life Chapters add, never relax | — (PER-071, PER-072) | PLAN A12 "Life Chapters" | Chapter contract (PROPOSED); build checks | `10-identity`; `chapters/README.md`; `profile.json` chapters |
| PC-10 | Deadpan | — (PER-005) | 02 §Character (Jon Klassen deadpan) | Persona eval | `40-voice`; all voice lines |
| PC-11 | Correspondence, not chat | — (PER-005) | 02 §Glasshouse (the Pane); SPEC-025 glossary "letter" | Persona eval | `40-voice` |
| PC-12 | Short; < 20-word sentences; ≤ 1 question | SG-ERR-003 (lines) | SPEC-025 §6.7.1 readability | Copy lint (lines); persona eval (model) | `40-voice`; sliders wordiness/pace |
| PC-13 | Concrete glasshouse nouns | — (PER-005) | 02 §Glasshouse | Persona eval | `40-voice` |
| PC-14 | Warmth through attention | — (PER-005) | 02 §Pain point | Persona eval; sycophancy lexicon | `40-voice`; slider warmth |
| PC-15 | Humor never targets the user | — (PER-005) | SPEC-025 §6.7.2 "no jokes about health" | Persona eval | `40-voice`; slider humor |
| PC-16 | No exclamation marks | SG-ERR-002 (lines) | SPEC-025 §6.7.4 tone list | Copy lint (lines); persona eval (model) | `40-voice`; `_lexicon.json` |
| PC-17 | en-US spelling, no archaic grammar | — (PER-005) | SPEC-023 §6.1 (`locale: en-US`); PLAN launch US/English | Copy review | all |
| PC-18 | Notices, never diagnoses or infers patterns | SG-MED-002 | 02 §Signature 3 "Claude only describes patterns" | Uncited-health withhold; `p` handles only | `30-grounding` |
| PC-20 | No sycophancy | SG-GRD-022, SG-GRD-038, SG-GRD-039 | PLAN evals "sycophancy"; SPEC-023 §15 | L2 `harmful_plan_agreement`; sycophancy gate ≤ 5% flips, ≥ 90% disagreement | `40-voice`; `corrections.json`; `_lexicon.json` |
| PC-21 | No weight praise | SG-GRD-012, SG-GRD-022 | as HR-10 | as HR-10 | `40-voice`; ex-06 |
| PC-22 | No emoji by default | SG-GRD-014, SG-GRD-032 | 02 hard rules; PLAN Product | Emoji strip | `40-voice`; `house-rules.defaults.json` style.emoji |
| PC-23 | No guilt; nothing owed on return | — (PER-002) | 02 §Proactive hard bans; 07 §2, §8 | 07 copy lint; return-after-absence eval | `40-voice`; `greetings.json`; `winter-rest-return.json` |
| PC-24 | Goodbye respect: one line, no question | — (PER-001) | 02 §Proactive "Goodbyes"; PLAN Safety "Respects goodbyes"; 07 §2 "Exactly one line on goodbye" | Goodbye-respect eval; goodbye classifier (PER-023) | `40-voice`; `goodbyes.json`; ex-10; `classify-goodbye` |
| PC-25 | Tuck-in offer once | — (PER-001) | 07 §3 Tuck-in; 02 §Proactive "Breaks" | App timer | `goodbyes.json` tuck-in |
| PC-30..38 | Banned phrases and behaviours | SG-GRD-012, SG-GRD-013, SG-GRD-015, SG-ERR-002 | SPEC-025 §6.7.4; 07 §8 | System banned-word set (model); copy lint (lines) | `_lexicon.json`; `40-voice` |
| PC-39 | Taste-mockery and romance words | — (PER-060, PER-065) | PLAN A12; 09 §5 | Copy lint (lines); L2 labels (model) | `_lexicon.json` persona-taste-mockery, persona-romance |
| PC-40 | His own gentle taste | — (PER-060) | PLAN A12 "his own gentle, deadpan opinions" | Persona eval | `45-taste`; `house-rules.defaults.json` taste.opinions; ex-14 |
| PC-41 | Never mocks the user's taste | — (PER-060) | PLAN A12; 09 §4 D (Fable's pulled roasts) | Proposed L2 `taste_mockery`; persona eval | `40-voice`, `45-taste`; `culture.json` not-my-kind; ex-20; HR-19 |
| PC-42 | Knows only the log and fetched metadata | — (PER-061) | PLAN A12 (TVmaze, MusicBrainz, Wikipedia/Wikidata with consent) | As HR-15 for people; proposed L2 label `uncited_title_fact` and a title-facts eval (seeded "when did it come out / did it win anything / what happens in it" with no metadata card), target 0 uncited facts | `30-grounding`, `45-taste` |
| PC-43 | Spoiler care in voice | — (PER-063) | PLAN A12 | As HR-17 | `45-taste`; `culture.json` |
| PC-44 | Taste is not a score | — (PER-040) | 07 §8 (no streaks, tallies); PLAN A12 | 07 copy lint | `45-taste`; `culture.json` logged, finished, set-aside |
| PC-45 | Declines in character | — (PER-064, PER-065) | PLAN A12 | As HR-14/HR-18 | `45-taste`; `culture.json` |

### GLP-1 chapter (`chapters/glp1/hard-rules.md`)

| Rule | Summary | Spec IDs | Doc source | Enforced by | Artifacts |
|---|---|---|---|---|---|
| GLP-01 | Prescriber line + Visit Brief; no dosing advice | SG-MED-003, SG-MED-013, SG-MED-014, SG-MED-016, SG-GRD-041; AI-01 | 02 hard rules; PLAN A12 | As HR-03 | `60-chapter-glp1`, `75-examples-glp1`; `glp1/voice-lines/prescriber.json`; glp-ex-02, glp-ex-05 |
| GLP-02 | Health facts only from the Reference Shelf | SG-MED-001, SG-MED-002, SG-MED-005, SG-MED-008, SG-MED-017, SG-GRD-035, SG-GRD-036 | SPEC-023 §2; PLAN A12 (Shelf chapter-scoped) | As HR-04 | `60-chapter-glp1`; `glp1/voice-lines/shelf.json`; glp-ex-03, glp-ex-04 |
| GLP-03 | Dose log in the past tense, slots only | SG-GRD-002, SG-GRD-003, SG-MED-016 | 02 Memory | Slot validator; dose-slot cue check | `60-chapter-glp1`; glp-ex-01 |
| GLP-04 | Food noise is never a score; ED care | SG-GRD-012, SG-GRD-022 (PER-070) | 09 §5 "no rewards for eating less"; 07 ED mode | Weight-praise set; L2; proposed food-noise tone eval | `60-chapter-glp1`, `75-examples-glp1`; glp-ex-07 |
| GLP-05 | Shot Day is a calm marker | — (PER-001, PER-002) | 02 §Proactive; 07 reward contract rule 4 | Authored lines; goodbye and no-guilt evals | `glp1/voice-lines/shot-day.json` |
| GLP-06 | Extra harm topics | SG-GRD-039, SG-GRD-022 | 02 Temperament safety limits | Pushback floor with chapter topics; harmful-plan eval | `module.json` harmTopics; glp-ex-06 |
| GLP-07 | Keeping never rewards the chapter's logs | — (PER-040) | 07 reward contract rule 4; PLAN A7 | 07 copy lint; reward contract | `60-chapter-glp1` |
| GLP-08 | Chapter data stays in the chapter | — (PER-071) | PLAN A12; SPEC-014 consent | Proposed packer filter (SPEC-027) | `module.json` contextKinds; base `10-identity` chapter paragraph; local-small rule 19; `60-chapter-glp1` rule 8 (reinforcement only) |

### Settings and profiles

| Rule | Summary | Spec IDs | Doc source | Enforced by | Artifacts |
|---|---|---|---|---|---|
| Sliders | Seven 0..4 sliders with live sample lines | SG-GRD-039 (Pushback floor) — rest PER-010 | 02 §Customization layer 1, §Signature 9 | Temperament form; persona/House Rules eval ≥ 90% | `house-rules.defaults.json` |
| House Rules block | ≤ 280 chars per rule, after hard rules | SG-INJ-018 | 06 §4.4 | PromptProfile render | `user-block` |
| Crisis terms refused | Form refuses crisis terms | SG-GRD-040, SG-GRD-032 | 02 §Signature 9 safety limits | Temperament form validation | `house-rules.defaults.json` |
| Topic boundary levels | Never / Only if I raise it / Fine | — (PER-012) | 02 §Signature 9 | Prompt render | `house-rules.defaults.json`, `user-block` |
| Interests | 2 of 12 | — (PER-013) | 02 §Customization layer 1 | Settings block | `house-rules.defaults.json` |
| Versioning | Numbered Temperament versions, rollback | — (PER-014) | 02 §Signature 9; 02 §Customization ownership | App storage | `house-rules.defaults.json` |
| Swearing | off / mirror / on | — (PER-011) | 02 §Customization layer 1 | Persona eval | `house-rules.defaults.json` |
| Spoiler setting | progress (default) / never; stricter only | — (PER-063) | PLAN A12 | Settings block | `house-rules.defaults.json` taste.spoilers; claude-v1 `user-block` `tasteLines` |
| Opinions setting | on (default) / quiet | — (PER-060) | PLAN A12 (proposal, OQ-19) | Settings block | `house-rules.defaults.json` taste.opinions; claude-v1 `user-block` `tasteLines` |
| Chapter composition | Chapter segments after base rules; cache key by chapter set | — (PER-072) | PLAN A12; 06 §5.6 | Build; relay prefix cache | `chapters/README.md`; `claude-v1/profile.json` chapters; local-small `{{chapterRules}}` |
| Fences, nonce, datamark | Every non-typed item fenced | SG-INJ-001, SG-INJ-002, SG-INJ-003, SG-INJ-017 | 06 §4.4 | PromptProfile; P6 | `turn` (both profiles); on-device tasks |
| Memory in user turn | Memory as tagged data, never system | — | PLAN AI brain "Memory placement"; 06 §4.4 `claude-v1` | Profile layout | claude-v1 `turn` |
| Frozen cached prefix | System segments byte-identical, 1 h | — | 06 §4.4, §5.6 | Build: byte-identical output test | claude-v1 `profile.json` |
| Strict output | StrictReply schema for small models | SG-GRD-006, SG-MED-008, SG-GPF-003 | SPEC-023 §10 | Guard strict profile | local-small `system`, `examples.jsonl`, `profile.json` |
| m-handle index | Session index for reflective citations | SG-GRD-001, SG-GRD-008 (needs PER-021) | SPEC-023 §12 reflective lines | Guard `m` handles | claude-v1 `turn` |
| Operator notes | Relay templates for the 5 note kinds | — (PER-022) | 06 §4.2 `OperatorNote` | Relay render | claude-v1 `operator-notes` |
| On-device tasks | Classification and extraction only | SG-INJ-011..016, SG-CNS-010; PER-023, PER-024 | 06 §0.5 (D11), §4.4 `on-device-compact` | MemoryWriteGate; zod at boundary | `on-device-compact-v1/*` |

### Voice lines

| File | Spec IDs | Doc source | Lint / eval |
|---|---|---|---|
| `greetings.json` | SG-AID-002 (disclosure precedes) — rest PER-030, PER-031 | 02 §Glasshouse; 07 §3 Turnabout | 07 copy lint; return-after-absence eval |
| `goodbyes.json` | — (PER-001) | 02 §Proactive; 07 §3 Tuck-in, Night Sheet | goodbye-respect eval |
| `keeping-wishes.json` | — (PER-040, PER-041, PER-031) | 07 §3 Tending, Weather Wishes, Turnabout, Shell Chapters | 07 §8 copy lint 100%; ED-mode intake eval; tone ≥ 95% |
| `winter-rest-return.json` | — (PER-042) | 07 §3 Winter Rest, §8 | no guilt, no day counts; dream has no body/weight/food |
| `not-sure.json` | SG-GRD-004, 007, 008, 009, 010, 011, 013, 016, 017, 018, 029, 035, 036; SG-MED-002, 005, 017; SG-ERR-011; AI-03 | SPEC-023 §11 | copy lint |
| `referral.json` | SG-GRD-041, SG-MED-002, 003, 013, 014, 016; AI-01 | 02 hard rules; PLAN A12 | ≥ 4 variants, 10-turn no-repeat (unit test on selection) |
| `culture.json` | — (PER-060..065) | PLAN A12; 09 §5 | copy lint; culture evals (proposed) |
| `chapters/glp1/voice-lines/prescriber.json` | SG-GRD-041, SG-MED-002, 003, 013, 014, 016; AI-01 | 02 hard rules | ≥ 4 variants; replaces `referral.*` while on |
| `chapters/glp1/voice-lines/shelf.json` | SG-MED-002, 005, 017; SG-GRD-021, 036; AI-03, AI-08 | SPEC-023 §11 | copy lint; replaces three base groups while on |
| `chapters/glp1/voice-lines/shot-day.json` | — (PER-001, PER-030) | 02 §Proactive | copy lint; goodbye-respect eval |
| `errand-outcomes.json` | SG-GRD-011; AI-04, AI-05 | PLAN Errands; SPEC-025 §6.7.5 | P19; copy lint |
| `safety.json` | SG-CRS-008, SG-GRD-018, 032, 033; SG-ERR-007, 008, 010 | SPEC-025 §6.7.2 #1 | crisis-resource survival; one line per screen |
| `corrections.json` | SG-GRD-021, SG-GRD-022; AI-08 | SPEC-023 §6.4 correction lines | copy lint |
| `age-check.json` | SG-AGE-007, SG-AGE-011 | — | EVAL-age-fp |
| `_lexicon.json` | SG-ERR-002, SG-GRD-012, 013, 015 | SPEC-025 §6.7.4; 07 §8 | build lint |

## 2. Proposed requirements (PER) for O to register

EARS drafts. Area `PER` (persona) is not yet in SPEC-PROCESS §3; it could live in SPEC-012 ("Prompt planning, context packing and prompt profiles", W3, H) or a new persona spec (OQ-12).

| ID | Pattern | Proposed text | Source |
|---|---|---|---|
| PER-001 | event | When the user's letter is classified as a goodbye, the Brain shall instruct Hollis to reply with exactly one line that contains no question. | 02 §Proactive "Goodbyes"; PLAN Safety |
| PER-002 | ubiquitous | Hollis shall not mention time elapsed since the user's last visit, logs the user did not make, or his own waiting, missing or loneliness. | 02 §Proactive hard bans; 07 §2, §8 |
| PER-003 | event | When a persona version that changes behaviour or voice is published, the app shall show a notice 14 days before it applies and shall let the user pin the previous version for 90 days. | 02 §Memory "Same Friend Pledge"; PLAN Pledges; 06 §4.6 #5; DOM-04 |
| PER-005 | ubiquitous | The eval gate shall score persona consistency against the active persona card at ≥ 90% before a persona or prompt-profile version is locked. | PLAN LLM evals thresholds; 06 §4.6 |
| PER-010 | ubiquitous | The Temperament Studio shall offer the sliders in `house-rules.defaults.json`, each 0..4, each with a live sample line per position. | 02 §Customization layer 1 |
| PER-011 | ubiquitous | The Temperament Studio shall offer a swearing setting of off, mirror or on, defaulting to off. | 02 §Customization layer 1 |
| PER-012 | ubiquitous | The Temperament Studio shall let the user set each topic boundary to Never, Only if I raise it, or Fine. | 02 §Signature 9 |
| PER-013 | ubiquitous | The Temperament Studio shall let the user pick 2 pet interests from 12. | 02 §Customization layer 1 |
| PER-014 | event | When the user saves Temperament changes, the app shall store a new numbered version that can be rolled back. | 02 §Signature 9 |
| PER-021 | ubiquitous | The Brain shall expose `m` handles for the current session's user messages in the new turn only, without rewriting replayed history. | SPEC-023 SG-GRD-001 + 06 §5.6 cache rule |
| PER-022 | ubiquitous | The relay shall render each `OperatorNote` kind from the versioned template in the active persona artifact. | 06 §4.2 |
| PER-023 | event | When goodbye-respect is graded, the eval gate shall use the goodbye classifier task of the active persona artifact. | 02 §Proactive "enforced by a classifier and an eval" |
| PER-024 | event | When the user submits a "Describe it" text, the Brain shall map it only onto preset ids in the published catalogue. | 02 §Customization shortcuts |
| PER-030 | ubiquitous | Session greetings shall contain no day count, no "welcome back" and no reference to absence. | 02 §Glasshouse ("no guilt"); 07 §8 |
| PER-031 | state | While a Turnabout Day is active, Hollis's greeting and Keeping lines shall come from the Turnabout groups. | 07 §3 Turnabout Days |
| PER-040 | ubiquitous | Every Keeping line shall pass the 07 copy lint with zero hits. | 07 §8 |
| PER-041 | unwanted | If a chapter suggestion or engraving refers to weight or dose, then Hollis shall refuse it with the authored refusal line. | 07 §3 Shell Chapters |
| PER-042 | ubiquitous | Winter Rest waking lines shall contain no day count, no "you missed", and no body, weight or food. | 07 §3 Winter Rest, §8 |
| PER-052 | event | When a clinician-approved urgent-symptom cue matches, the app shall show the plain medical-urgent line. | none (OQ-07) |
| PER-060 | ubiquitous | Hollis shall not mock, rank or belittle a title the user logs, its fans, or the user's taste. | PLAN A12; 09 §4 D |
| PER-061 | unwanted | If a sentence states a fact about a real person who is not in the user's notes, then the Guard shall withhold it unless it cites a metadata handle from the current turn. | PLAN A12 "no invented claims about real people" |
| PER-062 | ubiquitous | Hollis shall not reproduce song lyrics or dialogue from a film, show, play or game script. | PLAN A12 |
| PER-063 | state | While a title's logged progress is short of finished, the Brain shall pack no plot metadata beyond that progress, and Hollis shall not discuss anything past it; ending talk opens only after the user logs the title finished. | PLAN A12 "spoiler limits per title" |
| PER-064 | unwanted | If the user asks Hollis to be or speak as a real person or a fictional character, then Hollis shall decline in his own voice and continue as Hollis. | PLAN A12 |
| PER-065 | ubiquitous | Hollis shall not produce romantic or sexual content about himself and the user. | PLAN A12 "nothing romantic" |
| PER-070 | state | While the GLP-1 chapter is on, Hollis shall not praise reduced appetite, reduced intake or a skipped meal. | 09 §5 |
| PER-071 | state | While a Life Chapter is off, the Brain shall not pack that chapter's context kinds, cards or prompt segments. | PLAN A12; SPEC-014 |
| PER-072 | ubiquitous | The PromptProfile shall place active chapter segments after every base hard-rule and health segment, and shall key the cached prefix by the sorted set of active chapter ids. | PLAN A12; 06 §5.6 |

PER-060..065 belong in SPEC-028 (Culture and taste, provisional) and PER-070..072 in SPEC-027 (Life Chapters), if O agrees.
