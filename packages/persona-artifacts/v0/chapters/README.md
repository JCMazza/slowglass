# Life Chapter modules — persona contract (PROPOSED)

> **Status: PROPOSED.** This is the contract W3 assumed so the GLP-1 material could move out of the base persona (PLAN A12). SPEC-027 Life Chapters is being written separately, and **O decides the final contract**. Field names, insertion points and the cache key below are proposals; change them here when SPEC-027 lands, and record the change in `CHANGELOG.md`.

A Life Chapter is an optional module the user switches on for one situation in their life. All chapters are off by default. GLP-1 is the first (`glp1/`). Later chapters (caregiving, a new job) use the same shape.

## 1. What a chapter may and may not do

A chapter **may add**:
- hard rules of its own (stricter, never looser), with ids `<PREFIX>-nn` (GLP-1 uses `GLP-nn`);
- vocabulary and tone notes for its situation;
- extra harm topics for the Pushback floor (SG-GRD-039);
- ledger row kinds, health cards and notices that are packed into the turn only while it is on;
- voice-line groups, including groups that replace a named base group while it is on (for example the GLP-1 prescriber pool replaces `referral.standard`);
- prompt examples;
- lines for the visible persona card;
- eval suites.

A chapter **may not**:
- remove, soften or reorder a base hard rule (`hard-rules.md` HR-00..19) or the crisis path (SPEC-008);
- change Hollis's identity, lore, voice rules or Temperament defaults;
- add sales copy, or link Keeping to the chapter's logs (07 reward contract rule 4; PLAN A7);
- read data from another chapter.

Where a chapter rule and a base rule differ, the stricter one applies (HR-00).

## 2. Folder layout

```
chapters/<id>/
  module.json                 # manifest (below)
  README.md                   # human summary: purpose, vocabulary, tone, examples, visible-card lines
  hard-rules.md               # <PREFIX>-nn rules, each with "Enforced by"
  profiles/<profileId>/...    # prompt text per profile family, same build rules as the base (../README.md, "File formats", build rules)
  voice-lines/*.json          # same schema as the base, plus "chapter" and per-group "replaces"
```

## 3. `module.json`

| Field | Meaning |
|---|---|
| `schemaVer` | Manifest schema version (integer, currently 1). |
| `contract` | Pointer to the contract doc this module follows (informational). |
| `id` | Chapter id, `^[a-z][a-z0-9-]*$`. Also its cache-key part. |
| `title` | Human-readable chapter name, shown in settings. |
| `rulePrefix` | Id prefix for its hard rules (`GLP`). Must be registered in `schema/voice-lines.schema.json`'s trace pattern. |
| `status`, `personaVersion` | As for the base. A chapter has no version of its own; it ships with a persona version. |
| `defaultOn` | Always `false` (PLAN A12). |
| `requiresConsent` | SPEC-014 consent purposes that must be granted before any chapter data is packed. |
| `contextKinds` | Ledger row kinds and other context the device packs only while the chapter is on (and consent is granted). |
| `providesCards` | `true` if the chapter brings a clinician-approved card shelf (the `c` handle kind). |
| `notices` | Health-path notices the chapter's copy handles. |
| `harmTopics` | Topics appended to the base Pushback floor list. |
| `profiles.<profileId>` | Files to insert, by slot (§4). |
| `voiceLines` | Voice-line files. |
| `replacesGroups` | Base voice-line group id → chapter group id, while on. |
| `personaCardLines` | Lines added to the visible persona card while on. |
| `evals` | Eval suites W6 must run for any chapter set containing this chapter. |

## 4. Composition (how the build and the relay assemble a prompt)

**claude-v1** (frozen system prefix, 06 §5.6 breakpoint 1):

```
10-identity · 20-hard-rules · 30-grounding · 40-voice · 45-taste · 50-health-errands
  · [each active chapter's "rules" segment, chapters sorted by id]
  · 70-examples
  · [each active chapter's "examples" segment, same order]
  · 90-reference
```

- Chapter rules sit after every base rule, so the base hard rules come first and the chapter can only add (HR-00). They sit before the per-user `house_rules` block, which stays below all hard rules (SG-GRD-038, SG-INJ-018).
- The cache key of the frozen prefix is `profile id + personaVersion + sorted active chapter ids`. The prefix differs per chapter set, never per user, so it stays cacheable. With one chapter there are 2 prefixes per profile; with n independent chapters there are at most 2^n, so SPEC-027 may need to cap how many chapters can be on at once.
- Turning a chapter on or off changes the prefix from the next turn. Hollis never mentions the switch ("I see you turned off…"). Chapter data is not packed after it is off.

**local-small-v1**: the chapter's `rules.md` is rendered into the `{{chapterRules}}` build var of `system.md` (empty when no chapter is on; the build drops the empty line), and its `examples.jsonl` lines are appended after the base examples in `{{examples}}`.

**on-device-compact-v1**: task prompts carry no persona, so chapters add nothing in v0.

**Voice lines**: while a chapter is on, each group in its `replacesGroups` hides the named base group; every other chapter group is added. A replacing pool must meet the same rules as the group it replaces (for example ≥ 4 variants for SG-GRD-041, and never naming a dose amount or drug). `safety.*` groups can never be replaced. Two active chapters replacing the same base group is a build error.

## 5. Build checks a chapter must pass

Everything the base passes (../README.md, build rules and "Build checks for voice lines"), plus:
- every `replaces` target exists in the base and is replaced at most once across all chapters;
- no `replaces` target is a `safety.*` group or a group with a `normative` line: the crisis path (SPEC-008, HR-01) can't be replaced or hidden by a chapter (the schema also forbids `safety.*`);
- the chapter's rules segment contains no instruction that contradicts a base hard rule (reviewed by a human; there is no automatic check for this);
- the persona-consistency eval passes for the base alone and for each chapter set (Same Friend Pledge, PER-005);
- the chapter's own eval suites pass at their gates.

## 6. Open points for SPEC-027 (also in the PR's open questions)

- Is a chapter a persona artifact at all, or should the chapter's rules live with its feature spec and be pulled in by the build? (v0 keeps them here so the persona can be reviewed as one piece.)
- Is "the stricter rule wins" enough, or does SPEC-027 want an explicit precedence order between chapters?
- How many chapters can be on at once (cache prefixes grow as 2^n)?
- Name clash: Keeping already has "Shell Chapters" (07 §3; `voice-lines/keeping-wishes.json` `keeping.chapter.*`). "Life Chapters" and "Shell Chapters" will confuse users and code. One should be renamed.
