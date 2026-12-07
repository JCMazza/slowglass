---
name: block-vendor-llm-sdk
enabled: true
event: file
action: block
conditions:
  - field: file_path
    operator: regex_match
    pattern: ^(?!.*[\\/](?:adapters[\\/]llm|platform[\\/](?:models|embedder))[\\/]).*(?:^|[\\/])(?:apps|packages|content|relay)[\\/]
  - field: content
    operator: regex_match
    pattern: (?:\bfrom|\bimport|\brequire)\s*\(?\s*["'](?:@anthropic-ai/[\w.-]+|openai|@openai/[\w.-]+|@google/(?:genai|generative-ai)|@mistralai/[\w.-]+|cohere-ai|groq-sdk|ollama|ai|@ai-sdk/[\w.-]+|@react-native-ai/[\w.-]+|llama\.rn|react-native-executorch|@aws-sdk/client-bedrock[\w-]*|@huggingface/inference)(?:/[^"']*)?["']
---

**Blocked: a vendor LLM or on-device AI SDK imported outside its adapter folder.**

Slowglass is model-agnostic. Feature code talks only to the `ModelProvider` port; each vendor SDK lives in exactly one adapter folder (STANDARDS section 0 rule 5 and section 9; ADR 0010). Adapter folders are:
- `relay/src/adapters/llm/<id>/` (hosted models: anthropic, openai-compat, fixture)
- `apps/mobile/src/platform/models/<id>/` (on-device and relay-backed providers)
- `apps/mobile/src/platform/embedder/` (the on-device embedder)

What to do:
- Use the port (`packages/core/src/ports/model.ts`) and inject the provider through the composition root.
- Adding a provider means one new adapter folder with `index.ts` and `adapter.json` (`sdkPackages` lists the SDK), plus config and an eval gate. If the port is missing something, propose a port change to O; don't import the SDK elsewhere.
- dependency-cruiser enforces the same rule in CI, so this import would fail `pnpm verify` anyway.
