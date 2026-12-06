---
id: local-small-v1/turn
stability: turn
position: new-user-message
trace: [SG-INJ-001, SG-INJ-003, SG-INJ-017, SG-INJ-018, SG-GRD-039, SG-MED-005, SG-MED-014]
runtimeVars: [settingsLines, nonce, contextItems, harmTopicLine, alreadySaid, letterParts]
---
<!--
Small models get one system message (the host applies the chat template, 06 §4.4 openai-compat-generic) and a short user turn.
Unlike claude-v1 there is no separate cached settings message: small local models are not prompt-cached by our relay, and short
contexts help them. Settings come first, then context, then the letter. Keep the whole turn under profile.json budgets.
-->
SETTINGS
${settingsLines}
${harmTopicLine}

CONTEXT
<context nonce="${nonce}">
${contextItems}
</context>

DO NOT REPEAT
${alreadySaid}

LETTER
${letterParts}
