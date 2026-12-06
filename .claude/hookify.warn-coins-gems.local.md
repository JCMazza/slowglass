---
name: warn-coins-gems
enabled: true
event: file
action: warn
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/]|banned|lexicon|deny-?list|block-?list|copy-?lint|hard-?rules|[\\/]guard[\\/])).*(?:^|[\\/])(?:apps|packages|content)[\\/]
  - field: content
    operator: regex_match
    pattern: \b(?:coins?|gems?)\b(?!-sized)
---

**Check: coins or gems.**

Slowglass has no currency, and its art never draws coins, chests or gems (07 sections 2 and 9). If this introduces a coin, gem or token that the user earns, spends or collects, stop and redesign with `slowglass-gentle-play`.

Carry on if the word is incidental, such as a clinical description in a Reference Shelf card ("coin-sized" is already ignored) or a gemstone named in a naturalist fact.
