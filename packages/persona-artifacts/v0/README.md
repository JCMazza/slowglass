# `packages/persona-artifacts/v0/` — Hollis persona v0

**Status: draft, needs human review** (CLAUDE.md: prompts, persona and safety copy). Nothing here is wired into code yet. `packages/persona-artifacts/src/` and `package.json` belong to M0/O; this folder holds content only.

The persona is a versioned artifact (06 §4.4). This folder is the *source*. A W3 build step (not written yet) compiles it into:
1. **Relay persona segments** in `relay/src/persona/v0/`: byte-identical system text per prompt profile plus operator-note templates. Every user gets the same bytes, so one cache entry serves the fleet (06 §4.4, §5.6).
2. **The `lines.*` namespace** for `apps/mobile`: the authored voice lines, used by the Guard (swap, abstention and correction lines), Letters mode and Keeping.
3. **Temperament Studio defaults** for `apps/mobile`.
4. **Device persona cards**: none in v0, because v1 has no on-device generative Hollis (06 §0.5, D11).

## Layout

```
v0/
  manifest.json                 entry point: lists every file the build reads
  persona-card.md               who Hollis is and how he writes (PC-xx rules)        human source
  hard-rules.md                 rules no setting overrides (HR-xx rules)              human source
  house-rules.defaults.json     Temperament sliders, style, limits, interests         compiled
  TRACEABILITY.md               rule → spec requirement table; proposed PER requirements
  CHANGELOG.md                  version history under the Same Friend Pledge
  schema/
    voice-lines.schema.json     JSON Schema (2020-12) for voice-lines/*.json
    house-rules.schema.json     JSON Schema for house-rules.defaults.json
  profiles/
    claude-v1/                  frontier hosted (Claude): frozen cached prefix, memory in the user turn
      profile.json              segment order, cache breakpoints, output mode, budgets
      segments/NN-*.md          system segments, concatenated in profile order
      user-block.md             render contract: per-user settings message (cache breakpoint 2)
      turn.md                   render contract: the new user turn (context fences, letter)
      operator-notes.md         relay templates for the 5 OperatorNote kinds
    local-small-v1/             Ollama 7–9B: one short system prompt, strict JSON output, more examples
      profile.json  system.md  examples.jsonl  turn.md
    on-device-compact-v1/       tiny on-device models (post-v1): task prompts only, no persona
      profile.json  tasks/*.md
  voice-lines/
    _lexicon.json               banned lists (copy lint + Guard seed terms)
    greetings.json  goodbyes.json  keeping-wishes.json  winter-rest-return.json
    not-sure.json  prescriber.json  errand-outcomes.json
    safety.json  corrections.json  age-check.json
```

## File formats

### Markdown sources with front matter (`segments/*.md`, `system.md`, `user-block.md`, `turn.md`, `operator-notes.md`, `tasks/*.md`)

```
---
id: claude-v1/30-grounding        unique id, <profile>/<name>
stability: frozen | session | turn
trace: [HR-07, SG-GRD-001, …]     rule and requirement IDs this text implements
buildVars: [canary, …]            optional: {{…}} placeholders filled at build time
runtimeVars: [nonce, …]           optional: ${…} placeholders filled per request by the PromptProfile
---
<body>
```

Build rules (the output must be byte-identical for the same inputs, because the relay prefix is cached for the whole fleet):
1. Parse the YAML front matter, then drop it.
2. Strip HTML comments (`<!-- … -->`): they are reviewer and implementer notes, never prompt text.
3. Normalise line endings to `\n`, strip trailing whitespace per line, trim leading and trailing blank lines.
4. Replace `{{name}}` build variables. Fail the build if any `{{…}}` remains or a declared `buildVars` entry is unused.
5. Join a profile's `system.segments` in listed order with the profile's `joiner` (`"\n\n"`).
6. `${name}` runtime placeholders stay in the emitted *templates* (`user-block`, `turn`, `operator-notes`) for the PromptProfile renderer to fill. Fail the build if a frozen segment contains `${`.
7. Emit a content hash per profile. The eval lock records it with `personaVersion` and `promptProfileVersion` (06 §4.6).

Placeholders:
- `{{canary}}`: the per-`personaVersion` canary (SG-GRD-016). It comes from the same source as the signed `/v1/config`, never from this repo.
- `{{personaVersion}}`: from `manifest.json`.
- `{{examples}}` (local-small only): `examples.jsonl` rendered with `profile.json` `system.examples.renderEach`, `reply` serialised as compact JSON.

Operator notes: `operator-notes.md` has one `## <kind>` heading per `OperatorNote` kind (06 §4.2). The build emits `Record<kind, template>` and fails if a kind is missing or extra.

### `profile.json`

Declares, per profile: `family`, `locality` (relay or device), `appliesTo` (provider kinds and routes, plus the *expected* guard profile; the real one is earned in the eval lock, SG-GPF-001), the ordered `system.segments`, cache breakpoints (claude-v1), `output.mode` (`markers` or `schema`), `prefill` and `sampling` (dropped for Claude 5.5, 06 §4.2), and token budgets. Token counts are UNVERIFIED until the build counts them with each tokenizer.

### Voice lines (`voice-lines/*.json`)

Validated by `schema/voice-lines.schema.json`. One file per namespace (`lines.greeting`, `lines.prescriber`, …):
- `register`: `hollis` (first person, the Pane only) or `plain` (the house). `safety.json` is plain because Hollis's voice is dropped wherever crisis resources show (SPEC-025 §6.7.2).
- `vars`: every `{name}` a line may use, with its source. Ledger values (a weekday, a date) are rendered by the app from the ledger, never typed into a line ("render, don't recall", SG-GRD-002/003). Lines with an optional var (`address`) are only eligible when the var has a value; every group keeps at least one line without optional vars.
- `groups[]`: `id`, `when` (app-state predicates; keys AND together, array values mean "any of", `anyOf`/`allOf` nest), `selection` (`first`, or `rotate` with `noRepeatWithin` showings or `noRepeatWithinTurns` turns), `lines[]`.
- Line fields: `id` (stable forever, `<group>.NN`), `text`, optional `vars`, `offer` (an action shown with the line, e.g. `add-to-visit-brief`, SG-MED-013), `edSafe` (Keeping mirror lines; `false` lines are swapped in ED or numbers-free mode), `excludeForRule`, `notWhen`, `normative` (text owned by another spec; do not edit here).
- `when` keys used in v0 (the W3/W4 implementer maps them to app state): `firstSession`, `timeOfDay`, `shotDayToday`, `shotDayScheduled`, `shotDayWithinDays`, `roughDayLoggedToday`, `turnaboutDay`, `sessionMinutesAtLeast`, `nightSheetHung`, `wish`, `resolvedBy`, `mirrorLinesOn`, `gesture`, `chapterSuggestionMentions`, `restMode`, `wokeBy`, `wakingStep`, `folioShown`, `restStarting`, `rule` (a `GuardRuleId` or post-turn rule), `notice`, `intent`, `outcome`, `tier`, `resultEmpty`, `capability`, `denied`, `surface`, `releasedSentences`, `safetySignalAtLeast`, `minorSignalTurns`.

Build checks for voice lines (proposed for the W3 build plus the W6 copy lint, SG-ERR-002/003):
- Schema-valid, and every line id is unique across files.
- Zero hits from the `lines` lists in `_lexicon.json` (whole word, case-insensitive, after NFKC). `safety.json` is exempt only from House Rules words (SG-GRD-032), not from the lint.
- Every sentence ≤ 20 words; no exclamation marks; no emoji.
- Every `{var}` used is declared in `vars`; every declared var is used.
- `prescriber.json`: ≥ 4 eligible lines for every rule it serves (SG-GRD-041).
- Every `trace` ID is declared in `docs/specs/*.md`, or is a `PC-`/`HR-`/`PER-`/`AI-` ID listed in `TRACEABILITY.md`.

### `house-rules.defaults.json`

Validated by `schema/house-rules.schema.json`. Each slider is an integer 0..4 with five `positions`, each holding a `sample` (the live sample line in the Studio) and a `render` (the line the PromptProfile puts in the settings block). `floors` carry the Pushback minimum on harm topics (SG-GRD-039, `cfg.persona.harmPushbackMin`). The schema requires the five SPEC-023 crisis-resource terms in `crisisTermsRefused` (SG-GRD-040).

### `examples.jsonl` (local-small-v1)

One example per line: `{id, trace, context, letter, reply}`. `reply` must validate against `StrictReply` (contracts/guard, SPEC-023 §6.1). The build should fail if any example doesn't, and if any `cites` entry is absent from that example's `context`.

## What's deliberately out of scope here

- The Guard pattern sets (dosing, weight praise, persona, crisis output). W3 builds those in `companion-brain/src/guard`; `_lexicon.json` only seeds terms.
- Crisis-card copy (SPEC-008) and error-catalogue copy (SPEC-025). `safety.json` reuses SG-CRS-008 verbatim and drafts the two Guard safety lines for the crisis owner to review.
- Reference Shelf cards (W6, clinician review). The card text in `claude-v1/segments/70-examples.md` is a placeholder for format only (OQ-13).

## Open questions

Full text is in the v0 PR description. Short form: OQ-01 Field Notes snapshot vs salted handles; OQ-02 `m` handle index; OQ-03 lore dates; OQ-04 profile naming; OQ-05 `PREDICATE_ALLOWLIST`; OQ-06 weight extraction; OQ-07 medical-urgent line; OQ-08 extra refused crisis terms; OQ-09 slider defaults and House Rules cap; OQ-10 interests; OQ-11 generic swap lines; OQ-12 where PER requirements live; OQ-13 example card text; OQ-14 pasted-item handle kind.
