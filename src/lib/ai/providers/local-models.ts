/**
 * Local open-weight model catalog ("Local models you actually ran").
 *
 * Maps each open-weight model family to the tag/repo id used by each local
 * runtime, plus why Kupi uses it. `scripts/local-llm/pull-models.sh` pulls
 * these with Ollama; `scripts/local-llm/benchmark.mjs` benchmarks them
 * through the gateway for latency and Bengali answer quality.
 */
export interface LocalModelSpec {
  id: string;
  family: "kimi" | "deepseek" | "glm" | "llama" | "qwen" | "gemma";
  displayName: string;
  /** Ollama tag (ollama pull <tag>). */
  ollamaTag: string;
  /** Hugging Face repo for vLLM / TGI / TensorRT-LLM / MLX. */
  huggingFaceRepo: string;
  /** GGUF quantisation used with llama.cpp / LM Studio / GPT4All. */
  ggufQuant: string;
  purpose: string;
}

export const LOCAL_MODELS: LocalModelSpec[] = [
  {
    id: "kimi-moonlight",
    family: "kimi",
    displayName: "Kimi (Moonshot) — Moonlight-16B-A3B / Kimi-K2 (vLLM)",
    ollamaTag: "kimi-k2",
    huggingFaceRepo: "moonshotai/Moonlight-16B-A3B-Instruct",
    ggufQuant: "Q4_K_M",
    purpose: "Long-context chapter summaries when running on a GPU server.",
  },
  {
    id: "deepseek-r1",
    family: "deepseek",
    displayName: "DeepSeek R1 / V3 / Coder (distilled)",
    ollamaTag: "deepseek-r1:7b",
    huggingFaceRepo: "deepseek-ai/DeepSeek-R1-Distill-Qwen-7B",
    ggufQuant: "Q4_K_M",
    purpose: "Step-by-step math reasoning for worked solutions.",
  },
  {
    id: "glm-4",
    family: "glm",
    displayName: "GLM (ChatGLM / GLM-4)",
    ollamaTag: "glm4:9b",
    huggingFaceRepo: "THUDM/glm-4-9b-chat",
    ggufQuant: "Q4_K_M",
    purpose: "Multilingual comparison model in evaluation runs.",
  },
  {
    id: "llama-3.2",
    family: "llama",
    displayName: "Llama 3 / 3.1 / 3.2",
    ollamaTag: "llama3.2:3b",
    huggingFaceRepo: "meta-llama/Llama-3.2-3B-Instruct",
    ggufQuant: "Q4_K_M",
    purpose: "Small, fast classmate-persona turns on laptops.",
  },
  {
    id: "qwen-2.5",
    family: "qwen",
    displayName: "Qwen 2 / 2.5",
    ollamaTag: "qwen2.5:7b",
    huggingFaceRepo: "Qwen/Qwen2.5-7B-Instruct",
    ggufQuant: "Q4_K_M",
    purpose: "Default local teacher: best Bengali + structured JSON among 7B models.",
  },
  {
    id: "gemma-2",
    family: "gemma",
    displayName: "Gemma 2",
    ollamaTag: "gemma2:9b",
    huggingFaceRepo: "google/gemma-2-9b-it",
    ggufQuant: "Q4_K_M",
    purpose: "Safety-tuned model for age-appropriate hint generation.",
  },
];

export function localModelByFamily(family: LocalModelSpec["family"]): LocalModelSpec | undefined {
  return LOCAL_MODELS.find((m) => m.family === family);
}
