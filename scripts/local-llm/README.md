# Local / on-device LLMs

Kupi can run fully offline on school hardware. All runtimes are adapters in
`src/lib/ai/providers/local-runtimes.ts`; a runtime is used only when its
`<RUNTIME>_ENABLED=true` flag is set, and the `offline_classroom` route in
`model-router.ts` prefers them.

| Runtime | Start | Env |
|---|---|---|
| Ollama | `ollama serve` or `docker compose -f docker-compose.local-llm.yml up -d ollama` | `OLLAMA_ENABLED=true` |
| LM Studio | Developer tab → Start server (port 1234) | `LMSTUDIO_ENABLED=true` |
| vLLM | `docker compose -f docker-compose.local-llm.yml --profile gpu up -d vllm` | `VLLM_ENABLED=true` |
| llama.cpp | `llama-server -m model.gguf --port 8080` | `LLAMACPP_ENABLED=true` |
| Apple MLX | `mlx_lm.server --model mlx-community/Qwen2.5-7B-Instruct-4bit --port 8082` | `MLX_ENABLED=true` |
| GPT4All | Settings → Enable Local API Server (port 4891) | `GPT4ALL_ENABLED=true` |
| TGI | `docker compose -f docker-compose.local-llm.yml --profile gpu up -d tgi` | `TGI_ENABLED=true` |
| TensorRT-LLM | `docker compose -f docker-compose.local-llm.yml --profile gpu up -d tensorrt-llm` | `TENSORRT_ENABLED=true` |

Models (`local-models.ts`): Kimi (Moonlight / K2 via vLLM), DeepSeek-R1 distill,
GLM-4, Llama 3.2, Qwen 2.5 (default local teacher) and Gemma 2. Pull them with
`bash scripts/local-llm/pull-models.sh`, then compare them with
`npm run llm:benchmark` (latency, output tokens, judge score, Bengali + English).

We have not published hardware benchmark or quantization results; run the
benchmark on your own hardware to get them.
