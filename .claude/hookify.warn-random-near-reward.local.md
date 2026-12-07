---
name: warn-random-near-reward
enabled: true
event: file
action: warn
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/]|banned|lexicon|deny-?list|block-?list|copy-?lint|hard-?rules|[\\/]guard[\\/])).*(?:^|[\\/])(?:apps|packages)[\\/].*\.[cm]?[jt]sx?$
  - field: content
    operator: regex_match
    pattern: \bMath\.random\b|\b_\.(?:sample|sampleSize|shuffle|random)\s*\(
  - field: content
    operator: regex_match
    pattern: (?-i:(?:\b|(?<=[a-z])(?=[A-Z])))(?:rings?|ringsfor|rewards?|rewarded|keepsakes?|cabinet|specimens?|cultivars?|plantstage|inscribed?|inscription|almanac|unlock(?:s|ed|ing)?|badges?|achievements?|milestones?|night[ _-]?sitters?|moths?|visitors?)(?-i:(?:\b|(?=[A-Z_0-9])))
---

**Check: Math.random in the same edit as reward, ring or collection logic.**

Keeping outcomes must be deterministic and seeded by date (reward contract rule 3). Randomness is fine for animation timing (a blink scheduler, idle gaze) but never for what the user receives, when it arrives, or how rare it is.

- If the random value decides a reward, a specimen, a visitor, a drop or its timing: replace it with a seeded, date-fixed function and add the "open history changes nothing" property test.
- If it only drives motion or visual jitter: prefer the injected `Random` port so tests are reproducible, then carry on.
