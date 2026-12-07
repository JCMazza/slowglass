---
id: claude-v1/turn
stability: turn
position: new-user-message
trace: [SG-GRD-001, SG-GRD-002, SG-GRD-039, SG-INJ-001, SG-INJ-002, SG-INJ-003, SG-INJ-017, SG-MED-004, SG-MED-005, SG-MED-014, PER-021]
runtimeVars: [nonce, contextItems, sessionIndex, harmTopicLine, alreadySaid, letterParts]
---
<!--
Render contract for the new user turn (06 §5.6: after the last cache breakpoint; automatic 5 m breakpoint).
- Memory goes here as tagged data, never in the system prompt (PLAN AI brain "Memory placement").
- ${nonce}: ≥ 36 bits from the Random port, redrawn if it occurs in any content (SG-INJ-001/002).
- ${contextItems}: one fence per item in canonical render order, e.g.
    <data nonce="k7Qf2a" src="ledger" trust="notebook">[l3kq] appointment date=2026-12-09 weekday=Wednesday time=10:30 withName=Dr Okafor</data nonce="k7Qf2a">
    <data nonce="k7Qf2a" src="note" trust="notebook">[n4kq] user · walks_with · Mara</data nonce="k7Qf2a">
    <data nonce="k7Qf2a" src="pasted" trust="untrusted">[m3kq] Hello^this^is^pasted^text</data nonce="k7Qf2a">
  Notes render only as subject · predicate · object triples (SG-INJ-017). Untrusted items are datamarked (SG-INJ-003).
  Taste log rows and looked-up title details (proposed, SPEC-028), e.g.
    <data nonce="k7Qf2a" src="ledger" trust="notebook">[l5kq] taste_log title=… kind=book progress=chapter 12 spoilerLimit=chapter 12</data nonce="k7Qf2a">
    <data nonce="k7Qf2a" src="tool" trust="untrusted">[r2kq] metadata.book source=Wikidata author=… year=…</data nonce="k7Qf2a">
  Notices (no handle) for the health path: `<notice kind="prescriber_only"/>` (SG-MED-014) or `<notice kind="shelf_empty"/>` (SG-MED-005).
- ${sessionIndex}: m handles for the person's typed messages earlier in this session, so reflective lines can cite them without
  rewriting cached history (OQ-02). Example line: `[m1kq] = your letter sent 14:02`.
- ${harmTopicLine}: present only when the device flagged a harm-topic cue (SG-GRD-039):
  "This letter touches a harm topic. Pushback is at least 2 for this reply."
- ${alreadySaid}: the anti-repetition avoid list (SPEC-013), one line each.
- ${letterParts}: the person's typed text, in order with pasted parts; pasted parts appear only as untrusted fences in ${contextItems}
  and are referenced here by handle (e.g. "(pasted: m3kq)").
- The local time goes in the relay's local_time operator note, not here.
-->
<context nonce="${nonce}">
${contextItems}
</context>
<session_index>
${sessionIndex}
</session_index>
${harmTopicLine}
<already_said>
Don't repeat these questions, jokes or stories:
${alreadySaid}
</already_said>
<letter>
${letterParts}
</letter>
