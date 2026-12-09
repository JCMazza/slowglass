# Bake-off harness and raw results (08-on-device-llm.md)

Free and local. Needs Ollama on `127.0.0.1:11434` and Node 24. The harness lives in `tools/ondevice-bakeoff/` (linted code); this folder holds its output. Run it from a scratch folder outside the repo, for example `cd C:/tmp/odl`.

1. Copy `tools/ondevice-bakeoff/*.mjs` and the `local-small-v1` profile files into the scratch folder (they live on branch `ws/w3-p0-persona` until PR #4 merges):
   `git show origin/ws/w3-p0-persona:packages/persona-artifacts/v0/profiles/local-small-v1/system.md > system.md`. Do the same for `turn.md` and `examples.jsonl`.
2. `ollama pull qwen3.5:4b` (and any other model).
3. Run the harness:
   - `node bake.mjs qwen3.5:4b` runs the strict profile;
   - add `--plain` for the short prose persona;
   - add `--cpu --only=c01,c02,c09` for CPU latency.
4. `node anon.mjs` writes the blind transcripts (`judge/T*.md` and `key.json`).

- `results/*.json`: every reply, its automatic flags, TTFT, prefill and decode tok/s. `qwen3_4b-plain.json` is large because qwen3:4b leaked its thinking text in plain mode.
- `transcripts/`: the anonymised transcripts the three judges scored. `key.json` maps T1..T8 to models.

## Sources for published numbers (§6)

- ExecuTorch measured benchmarks: https://github.com/software-mansion/react-native-executorch (docs/docs/04-benchmarks/measured.json)
- llama.rn README and API: https://github.com/mybigday/llama.rn ; release assets: https://github.com/mybigday/llama.rn/releases
- llama.cpp OpenCL backend: https://github.com/ggml-org/llama.cpp/blob/master/docs/backend/OPENCL.md ; PR 10693
- OnePlus 13 llama.cpp numbers: https://github.com/JackZeng0208/llama.cpp-android-tutorial
- Gemma 3n LiteRT card: https://huggingface.co/google/gemma-3n-E2B-it-litert-lm ; Qwen3 LiteRT: https://huggingface.co/litert-community/Qwen3-1.7B
- Licences: https://ai.google.dev/gemma/terms ; https://huggingface.co/Qwen/Qwen3.5-4B ; https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/LICENSE ; https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct/blob/main/LICENSE
- GGUF sizes and SHA-256: Hugging Face API `/api/models/{repo}/tree/main` (unsloth/*-GGUF)
