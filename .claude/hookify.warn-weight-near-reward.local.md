---
name: warn-weight-near-reward
enabled: true
event: file
action: warn
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/]|banned|lexicon|deny-?list|block-?list|copy-?lint|hard-?rules|[\\/]guard[\\/])).*(?:^|[\\/])(?:apps|packages)[\\/].*\.(?:[cm]?[jt]sx?|sql)$
  - field: content
    operator: regex_match
    pattern: \b\d+(?:\.\d+)?\s?(?:lbs?|kgs?|pounds?|kilo(?:gram)?s?)\b|\b(?:lbs|kgs|kilograms?|pounds|bmi|calories|kcal)\b|(?-i:(?:\b|(?<=[a-z])(?=[A-Z])))(?:body[ _-]?weight|weight[ _-]?(?:kg|lbs?|loss|lost|change|delta|goal|log|entry|trend)|protein[ _-]?g(?:rams)?(?-i:(?:\b|(?=[A-Z_0-9]))))
  - field: content
    operator: regex_match
    pattern: (?-i:(?:\b|(?<=[a-z])(?=[A-Z])))(?:rings?|ringsfor|rewards?|rewarded|keepsakes?|cabinet|specimens?|cultivars?|plantstage|inscribed?|inscription|almanac|unlock(?:s|ed|ing)?|badges?|achievements?|milestones?|xp|level[ _-]?up)(?-i:(?:\b|(?=[A-Z_0-9])))
---

**Check: a weight or calorie term in the same edit as ring or reward logic.**

Rings, plants, keepsakes, cards and milestones must never be keyed to weight, calories or protein (reward contract rule 4). Hollis never praises weight loss, and weight is not a grounding slot field.

- If the weight term feeds a ring, reward, unlock, milestone or card: remove that link and redesign with `slowglass-gentle-play`.
- If the two just happen to sit in the same file (for example a ledger screen that also shows the next Shot Day ring): carry on, but keep them in separate functions.
