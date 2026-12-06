---
name: warn-log-message-text
enabled: true
event: file
action: warn
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*(?:\.(?:test|spec|prop|bench)\.|[\\/]__tests__[\\/]|[\\/]__snapshots__[\\/]|[\\/]fixtures?[\\/])).*(?:^|[\\/])(?:apps|packages|relay)[\\/].*\.[cm]?[jt]sx?$
  - field: content
    operator: regex_match
    pattern: \b(?:console\.(?:log|info|warn|error|debug|trace)|(?:this\.)?(?:log|logger)\.(?:debug|info|warn|error|trace)|Sentry\.(?:captureMessage|captureException|addBreadcrumb|setExtras?|setContext|setTag))\s*\([^;\n]*?\b(?:messages?|msg|text|content|prompt|reply|completion|transcript|draft|letter|note|body|userInput|utterance|quote|rawTail|parts)\b
---

**Check: a log, breadcrumb or crash call that may carry user or model text.**

Logs carry only typed, content-free fields: numbers, booleans, branded IDs and string-literal enums. User text, notes, doses, quotes and model output never reach a log, crash report, breadcrumb or telemetry event. Errors are logged as `kind` + `code` + IDs, never `message`, `cause` or SDK error bodies, which can echo prompts (STANDARDS section 8 and section 8.1 rules R1-R3; SPEC-023 section 9).

- Use the `Logger` port with a catalog event from `packages/core/src/log/events.ts`. Adding an event is a reviewed contract change; propose it to O.
- Log `{ turnId, chars: text.length }`-style counts instead of the text itself, and `logger.error(appError)` instead of `err.message`.
- If the matched word is only part of an ID or an event name (for example `noteId` or `'memory.forget'`), carry on.
- `console.*` is a lint error outside dev builds in any case.
