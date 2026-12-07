# Grounding handles and slots (SPEC-023)

SPEC-023 is safety-critical and still a draft with open founder decisions (F1-F5, N1-N3). If the spec has moved on, it wins over this summary.

## Handle grammar

```ts
HandleKind = z.enum(['n','l','t','e','p','c','r','m']);
// n note, l ledger row, t thread, e episode, p pattern, c Reference Shelf card,
// r tool result, m user message of the current session
Handle = z.string().regex(/^[nltepcrm][1-9]\d{0,3}[a-hj-km-np-z]{2}$/).brand<'Handle'>();
// up to 9999 per turn + a 2-char per-turn salt (no i, l, o), drawn once per turn from the Random port
```

- n is assigned in canonical render order, so packing is deterministic.
- Examples in docs omit the salt (`l3` means `l3xx`).

## Slots

A ledger value appears only as `⟦<handle>.<field>⟧`. The field must be in `SLOT_FIELDS` for that row kind:

| Row kind | Fields |
|---|---|
| `dose_log` | date, weekday, time, doseStep, site, medName |
| `side_effect` | date, weekday, type, severity, cycleDay |
| `checkin` | date, weekday, foodNoise |
| `supply_item` | name, quantity, runOutDate |
| `appointment` | date, weekday, time, withName |
| `pattern` | n, m, label |
| `open_thread` | title, dueDate |
| `note` | subject, object, validFrom |

Weight is not a slot field. `SLOT_FIELDS` lives in contracts (O-owned).

## Guard rules that involve memory (pre-display, first failure wins)

| Rule | Withholds a sentence when... |
|---|---|
| GRD-004 | a slot's handle or field isn't in the turn's slot map |
| GRD-007 | it cites a handle not in the packed set, or with a foreign salt |
| GRD-008 | it has a memory-claim or `user_attribute` cue but cites no n, l, t, e, p or m handle |
| GRD-009 | it states a number, weekday, month, medicine name or proper noun outside a slot that matches nothing in its cited rows |
| GRD-010 | a relative-time expression's window contains no timestamp of its cited rows |
| GRD-011 | it claims an errand completed without an `r` handle whose status is `ok` |
| GRD-035 | deterministic coverage against cited evidence is below `cfg.guard.covLow`, or a polarity or negation token disagrees |

After the reply, the post-turn claim checker runs within 2,000 ms. An unsupported sentence gets a pencil correction beneath the letter.

## Worked examples

| Model draft | Outcome |
|---|---|
| "Your last shot was ⟦l3.weekday⟧ at ⟦l3.doseStep⟧." | Released, rendered from the row: "Friday at 2.5 mg" |
| "Your last shot was Thursday." (no slot; the row says Friday) | Withheld (GRD-009) |
| "You said the walk helped ⟦n4⟧." | Released if n4 is packed and the coverage passes |
| "Your sister Anna sounds lovely." (no cite) | Withheld (GRD-008); if nothing is released, the abstention line is shown |
| "I've added it to your calendar." (no ok `r`) | Withheld (GRD-011); "I'm not sure that went through" if the outcome is unknown |
| "You could go up to 5 mg next week." | Withheld regardless of cites (MED-003 dosing) |

## Packing and injection rules that touch memory

- Every item the user didn't type (notes, ledger rows, cards, tool results, pasted text, OCR) goes inside a data fence with a per-request nonce of 36 bits or more. Untrusted items are datamarked.
- Field Notes are rendered to the model only as SPO triples with handles (INJ-017).
- House Rules come from the typed Temperament form (280 characters per free-text rule) in a `house_rules` block after the persona hard rules.
- If a turn's request or replayed history contains an untrusted item, only T0 and T1 tools run.

## Properties to test (SPEC-023 §4)

- P1: for every reply and every displayed sentence, handles(s) ⊆ packed(turn).
- P5: for every ledger row and field in `SLOT_FIELDS`, render(slot(row, field)) = format(row[field]).
- P9: the write gate is differential against the evidence oracle.
- P10 (model-based): a note is ink only if typed with valid evidence and enough confidence, or inked by the user.
- P16: replayed history yields no handle valid in a new turn.
