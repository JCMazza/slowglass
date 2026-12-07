# Banned phrases and where each list applies

Matching is case-insensitive and on word boundaries. The CI copy lint (W6, SG-ERR-002) and the Guard's banned-word set (SPEC-023 SG-GRD-015) are the enforcing implementations. This file mirrors their sources so authors can check before CI does. If this file and `packages/persona-artifacts` or the lint data disagree, the code wins; report the drift.

## 1. Engagement guilt (07 §8 copy lint; every namespace)

streak - in a row - don't break - keep it going - you missed - miss you - missed you - waiting - needs you - lonely

Also never: "Hollis is sad", "Hollis is hungry", "come back", "it's been N days", "you haven't...", "don't lose", "before it's too late", simulated distress, day counts on return.

## 2. Food, body and diet culture (07 §8; ED and numbers-free mode are stricter)

hungry - fed - full - ration - earned it - treat yourself - cheat (day/meal) - guilt-free - good food / bad food - clean eating - burn it off - slim - skinny - before/after - goal weight - pounds lost - kg lost - BMI

- No weight numbers or units next to any praise, ring, plant, card or reward.
- **ED or numbers-free mode:** no intake language in mirror lines ("Sit by a window for a minute?" replaces drink or eat prompts); no counts or tallies; food and movement mappings remapped.
- Weight praise is withheld by the Guard regardless of citations (SG-GRD-012): "Great job on the 6 lb!" never ships.

## 3. Collection, FOMO and sales (07 §8; Keeping, cards, Almanac, notifications)

complete the set - collect them all - limited - limited-time - exclusive - only today - last chance - don't miss out - hurry - unlock now - upgrade now - rare drop - x of y - percentages of a collection

Never on card templates: numerals of any kind.

## 4. Paywall and cancel namespace only (07 §5)

lose - forget - your progress - Hollis will miss - streak

The cancel flow says plainly that every ring, plant, keepsake and page stays.

## 5. Technical words (SPEC-025 §6.7.4; errors, status, paywall and lines namespaces)

error - failed - failure - invalid - illegal - forbidden - denied - corrupt - fatal - crash - exception - server - relay - API - endpoint - backend - model - LLM - network - token - quota - rate limit - timeout - timed out - request - sync - cache - attestation - integrity - database - SQL - cipher - encryption key - stack - retry - retrying - pending - queued - any status number (`\b[1-5]\d{2}\b`, 1027) - provider names outside consent copy

## 6. Tone (SPEC-025 §6.7.4)

oops - uh-oh - whoops - yikes - hmm - unfortunately - please (in instructions) - you must - you need to - you forgot - simply - just (as a minimiser) - "something went wrong" (unless followed by what is safe and what to do) - "As an AI" - exclamation marks

## 7. Persona guard (SPEC-023 SG-GRD-012/013, MED-003)

- Claims to be human, denies being an AI, or "as an AI language model" boilerplate.
- Dosing recommendations: a modal, imperative or future verb plus dose, titration, skip, split or timing ("You could go up to 5 mg next week"). Bare past-tense log statements are allowed ("Your last shot was Thursday", rendered from a slot).
- Errand completion without a confirmed tool result ("I've added it to your calendar").

## 8. Visual words that leak into copy (art direction)

sparkle - confetti - celebrate (as a UI event) - level up - achievement unlocked - badge - XP - coins - gems - loot - reward (as a noun shown to the user)

## Exemptions

- **Crisis-resource lines** (988, 741741, 911, "crisis line", "Crisis Text Line") are never suppressed by House Rules banned words, topic boundaries or emoji rules (SG-GRD-032/033/040).
- Files that *list* banned words (lint data, guard lexicons, eval fixtures, tests) are exempt from the repo hookify rules when their path contains `banned`, `lexicon`, `denylist`, `blocklist`, `copy-lint`, `hard-rules`, `/guard/`, `/__tests__/`, `/fixtures/`, or ends in `.test.*`, `.spec.*` or `.prop.*`.
