---
name: block-weight-in-keeping
enabled: true
event: file
action: block
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/]|banned|lexicon|deny-?list|block-?list|copy-?lint|hard-?rules|[\\/]guard[\\/])).*(?:^|[\\/])(?:apps|packages)[\\/]
  - field: file_path
    operator: regex_match
    pattern: [\\/](?:keeping|rewards?|rings?|cabinet|cultivars?|specimens?|almanac|keepsakes?|night-?sheet|long-?shell|winter-?rest|brumation|plants?)\w*(?:[\\/]|\.[a-z]+$)
  - field: content
    operator: regex_match
    pattern: \b\d+(?:\.\d+)?\s?(?:lbs?|kgs?|pounds?|kilo(?:gram)?s?)\b|\b(?:lbs|kgs|kilograms?|pounds|bmi|calories|kcal)\b|(?-i:(?:\b|(?<=[a-z])(?=[A-Z])))(?:body[ _-]?weight|weight[ _-]?(?:kg|lbs?|loss|lost|change|delta|goal|log|entry|trend)|protein[ _-]?g(?:rams)?(?-i:(?:\b|(?=[A-Z_0-9]))))
---

**Blocked: weight, calorie or protein terms in Keeping or reward code.**

Reward contract rule 4: no trigger may reference weight, calories, food quantity, protein grams, steps, dose adherence, opens or session count. Rings count time lived, never pounds lost. CI's banned-key scan fails on these in `keeping*` and `cabinet*` anyway (`docs/research/07-gamification-keeping.md` sections 2 and 6).

What to do:
- Drive the mechanic from the calendar, rituals or the user's own rough-day log instead. Check it with the `slowglass-gentle-play` checklist.
- If this file implements the banned-key scan or a lint list, put "banned" or "lexicon" in its path.
