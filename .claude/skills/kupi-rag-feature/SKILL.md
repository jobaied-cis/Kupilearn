---
name: kupi-rag-feature
description: Change Kupi's retrieval or answer generation (chunking, hybrid search, graph RAG, reranking, prompts, LLM routing, token optimization). Use for any edit under src/lib/rag, src/lib/ai or src/lib/evaluation.
---

# Changing Kupi RAG safely

1. Read `src/lib/rag/rag-pipeline.ts` to see where your change sits in the pipeline.
2. Keep the honesty rule: retrieval must return nothing for off-curriculum questions (see the reranker `minCoverage`).
3. Route model calls through `routeChat` / `GatewayLLMClient`; never import a provider adapter directly in features.
4. Keep the cache-friendly prompt layout (`buildCacheablePrompt`): stable prefix first.
5. Run `npm run eval` before and after. Context recall must stay ≥ 0.85; investigate any per-case drop.
6. Add or update tests in `src/lib/rag/advanced-rag.test.ts` or `src/lib/ai/ai-platform.test.ts`.
