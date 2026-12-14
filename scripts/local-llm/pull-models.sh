#!/usr/bin/env bash
# Pull the open-weight models Kupi runs locally (see src/lib/ai/providers/local-models.ts).
# Requires Ollama (native install or `docker compose -f docker-compose.local-llm.yml up -d ollama`).
set -euo pipefail
MODELS=(qwen2.5:7b llama3.2:3b deepseek-r1:7b gemma2:9b glm4:9b hermes3:8b nomic-embed-text)
for m in "${MODELS[@]}"; do
  echo "==> ollama pull $m"
  ollama pull "$m"
done
echo "Done. Enable with OLLAMA_ENABLED=true (and optionally OLLAMA_MODEL=qwen2.5:7b)."
