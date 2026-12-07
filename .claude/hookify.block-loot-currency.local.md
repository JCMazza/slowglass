---
name: block-loot-currency
enabled: true
event: file
action: block
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/]|banned|lexicon|deny-?list|block-?list|copy-?lint|hard-?rules|[\\/]guard[\\/])).*(?:^|[\\/])(?:apps|packages|content)[\\/]
  - field: content
    operator: regex_match
    pattern: \bloot(?:s|ed|ing)?\b|\bloot[ _-]?box(?:es)?\b|\blootbox(?:es)?\b|\bgacha\b|\b(?:virtual|soft|hard|premium|in-?game|in-?app)[ _-]?currenc(?:y|ies)\b
---

**Blocked: loot, gacha or virtual currency.**

Reward contract rule 1: every Keeping outcome is free, unpurchasable and non-transferable, and there is **no currency of any kind**. Loot boxes, gacha, randomised packs and variable paid rewards are never sold (`docs/research/07-gamification-keeping.md` sections 2 and 5).

What to do:
- Redesign the mechanic with the `slowglass-gentle-play` skill. Rewards are deterministic, calendar-timed and identical on every tier.
- Real money prices (Member, the Annual, one-time objects) use the store's currency code and are not affected. Name them `price`, `currencyCode` or similar.
- If this file is a banned-term list or a lint fixture, put "banned" or "lexicon" in its path.
