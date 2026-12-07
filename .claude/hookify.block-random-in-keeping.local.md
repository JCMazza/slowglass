---
name: block-random-in-keeping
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
    pattern: \bMath\.random\b|\b_\.(?:sample|sampleSize|shuffle|random)\s*\(
---

**Blocked: Math.random (or a random sample or shuffle) in Keeping or reward code.**

Reward contract rule 3: surprise lives in the content, never in the odds. Every Keeping outcome is deterministic and fixed by date. Opening 20 times a day must give byte-identical results to opening once a month (`docs/research/07-gamification-keeping.md` sections 2 and 8).

What to do:
- Derive the value from a seeded, date-fixed function, for example `nightSitters(userSeed, date, regionKey)`. Take the seed from the `Random` port in the composition root, never from `Math.random`.
- Add the property test: varying open history changes no output.
- Test files and fixtures are exempt from this rule.
