---
name: warn-celebration-effects
enabled: true
event: file
action: warn
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/]|banned|lexicon|deny-?list|block-?list|copy-?lint|hard-?rules|[\\/]guard[\\/])).*(?:^|[\\/])(?:apps|packages|content)[\\/]
  - field: content
    operator: regex_match
    pattern: \bconfetti\b|\bsparkl(?:e|es|ed|ing|y)\b|\bglitter\b|\bfireworks?\b
---

**Check: confetti, sparkle or glitter.**

Slowglass's art direction bans celebration effects: no confetti, sparkles, glitter, glowing orbs, mascot bounce or overshoot (`docs/research/02-concept-slowglass.md`, Art direction; 07 section 4). Motion is damped, 320-600 ms, with no overshoot. The single "precious" effect is the amber ink-bleed on rings, the Shot Day moment and the icon.

- If this adds a celebratory effect: replace it with the calm equivalent (ink-bleed, a paper slide, a foley sound and a haptic) and re-check with `slowglass-gentle-play`.
- If this is a do-not list or a design note that names the banned effect: carry on (or put "banned" in the file's path).
- "sparkline" (a chart) does not trigger this rule.
