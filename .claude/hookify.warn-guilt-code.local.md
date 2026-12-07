---
name: warn-guilt-code
enabled: true
event: file
action: warn
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/]|banned|lexicon|deny-?list|block-?list|copy-?lint|hard-?rules|[\\/]guard[\\/])).*(?:^|[\\/])(?:apps|packages)[\\/].*\.[cm]?[jt]sx?$
  - field: content
    operator: regex_match
    pattern: (?<!rain)(?<!rain )(?<!rain-)(?<!rain_)(?-i:(?:\b|(?<=[a-z])(?=[A-Z])))streaks?(?-i:(?:\b|(?=[A-Z_0-9])))(?!\s*(?:trails?|sprites?|atlas|shaders?|uvs?|textures?|masks?)\b)|\bmiss(?:ed|ing)?\s+you\b|\bdon(?:'|\u2019)?t\s+lose\s+(?:your|his|hollis|the\s+streak|progress|rings?)\b
---

**Check: streak or guilt language in code.**

This edit mentions a streak (identifier or string), "miss(ed) you" or "don't lose your/progress/rings". Slowglass has no consecutive counts and no guilt copy (reward contract, `docs/research/07-gamification-keeping.md`). Rings are laid by the calendar; absence becomes Winter Rest.

- If this is a streak, an "in a row" count or a re-engagement nudge: remove it and re-check with the `slowglass-gentle-play` skill.
- If it is user-visible text inline in TSX: move it to the i18n namespace and run it through `hollis-voice`.
- If it is a harmless code comment (for example "don't lose your typed text" in outbox code) or a visual term such as a rain streak: carry on.
