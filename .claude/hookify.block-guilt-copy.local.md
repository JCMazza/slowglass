---
name: block-guilt-copy
enabled: true
event: file
action: block
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/]|banned|lexicon|deny-?list|block-?list|copy-?lint|hard-?rules|[\\/]guard[\\/])).*(?:^|[\\/])(?:apps|packages|content)[\\/]
  - field: file_path
    operator: regex_match
    pattern: (?:^|[\\/])(?:content|i18n|locales?|copy|lines|strings|persona-artifacts)[\\/]
  - field: content
    operator: regex_match
    pattern: \bstreaks?\b|\bmiss(?:ed|ing)?\s+you\b|\bdon(?:'|\u2019)?t\s+lose\b|\bdo\s+not\s+lose\b
---

**Blocked: guilt or engagement-pressure words in user-facing copy.**

This copy file (i18n, content, persona lines) contains "streak", "miss(ed) you" or "don't lose". Slowglass bans them everywhere a user can read them: rings count time lived, absence is never a debt, and nothing earned is ever lost (reward contract, `docs/research/07-gamification-keeping.md` sections 2, 5 and 8; SPEC-025 section 6.7.4).

What to do:
- Rewrite the line with the `hollis-voice` skill. For absence, use the Winter Rest pattern ("Ah. You're back. The ferns carried on."). For cancel or paywall copy, state plainly that every ring, plant, keepsake and page stays.
- If this file is meant to *list* banned words (lint data, guard lexicon, eval fixture), put "banned" or "lexicon" in its path; such files are exempt.
