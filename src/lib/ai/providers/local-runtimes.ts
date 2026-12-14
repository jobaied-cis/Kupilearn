import { OpenAICompatibleProvider } from "./openai-compatible";
import {
  emptyUsage,
  isPlaceholderValue,
  postJson,
  type ChatRequest,
  type ChatResponse,
  type Env,
  type HttpRequestSpec,
  type LLMProvider,
} from "./types";

/**
 * Local / On-device LLM runtimes — run open-weight models on school or
 * developer hardware for privacy (no student text leaves the machine),
 * offline classrooms, and zero per-token cost.
 *
 * Runtimes: Ollama (native API), LM Studio, vLLM, llama.cpp (llama-server),
 * Apple MLX (mlx_lm.server), GPT4All (local API server), Hugging Face Text
 * Generation Inference (TGI Messages API) and NVIDIA TensorRT-LLM
 * (trtllm-serve). All but Ollama expose OpenAI-compatible endpoints.
 *
 * A runtime is only used when `<RUNTIME>_ENABLED=true`, so the cloud default
 * never silently tries to reach localhost in production.
 * See docker-compose.local-llm.yml for containerised Ollama / vLLM / TGI.
 */

/* ------------------------------ Ollama ------------------------------ */

function ollamaBase(env: Env): string {
  return (isPlaceholderValue(env.OLLAMA_BASE_URL) ? "http://localhost:11434" : (env.OLLAMA_BASE_URL as string)).replace(/\/$/, "");
}

/** Pure: Ollama /api/chat request. `format` = JSON schema (structured outputs); `keep_alive` keeps the KV cache warm. */
export function buildOllamaRequest(req: ChatRequest, env: Env): HttpRequestSpec {
  const options: Record<string, unknown> = {};
  if (req.temperature !== undefined) options.temperature = req.temperature;
  if (req.maxTokens !== undefined) options.num_predict = req.maxTokens;
  const body: Record<string, unknown> = {
    model: req.model ?? env.OLLAMA_MODEL ?? "qwen2.5:7b",
    messages: req.messages,
    stream: false,
    keep_alive: req.cache?.keepAlive ?? "30m",
  };
  if (Object.keys(options).length) body.options = options;
  if (req.jsonSchema) body.format = req.jsonSchema.schema;
  return {
    url: `${ollamaBase(env)}/api/chat`,
    init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  };
}

export function parseOllamaResponse(json: unknown): ChatResponse {
  const data = json as { model?: string; message?: { content?: string }; prompt_eval_count?: number; eval_count?: number };
  const usage = emptyUsage();
  usage.inputTokens = data.prompt_eval_count ?? 0;
  usage.outputTokens = data.eval_count ?? 0;
  return { provider: "ollama", model: data.model ?? "", text: data.message?.content ?? "", usage };
}

export const ollamaProvider: LLMProvider = {
  id: "ollama",
  displayName: "Ollama",
  vendor: "Ollama (open source)",
  family: "qwen",
  kind: "local",
  defaultModel: "qwen2.5:7b",
  isConfigured: (env) => env.OLLAMA_ENABLED === "true",
  async chat(req, ctx) {
    return parseOllamaResponse(await postJson("ollama", buildOllamaRequest(req, ctx.env), ctx));
  },
};

/* ---------------------- OpenAI-compatible runtimes ---------------------- */

function localRuntime(
  id: string,
  displayName: string,
  vendor: string,
  envPrefix: string,
  defaultBaseUrl: string,
  defaultModel: string,
  jsonMode: "json_schema" | "json_object" | "none",
): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    id,
    displayName,
    vendor,
    family: "llama",
    kind: "local",
    defaultBaseUrl,
    defaultModel,
    baseUrlEnv: `${envPrefix}_BASE_URL`,
    modelEnv: `${envPrefix}_MODEL`,
    enabledEnv: `${envPrefix}_ENABLED`,
    jsonMode,
  });
}

/** LM Studio desktop app local server (default port 1234). */
export const lmStudioProvider = localRuntime("lm-studio", "LM Studio", "LM Studio", "LMSTUDIO", "http://localhost:1234/v1", "qwen2.5-7b-instruct", "json_schema");
/** vLLM high-throughput server with PagedAttention + automatic prefix caching (`--enable-prefix-caching`). */
export const vllmProvider = localRuntime("vllm", "vLLM", "vLLM project", "VLLM", "http://localhost:8000/v1", "Qwen/Qwen2.5-7B-Instruct", "json_schema");
/** llama.cpp `llama-server` running GGUF quantised models on CPU/GPU. */
export const llamaCppProvider = localRuntime("llama-cpp", "llama.cpp (llama-server)", "ggml.ai", "LLAMACPP", "http://localhost:8080/v1", "llama-3.2-3b-instruct-q4_k_m.gguf", "json_object");
/** Apple MLX `mlx_lm.server` on Apple Silicon Macs. */
export const mlxProvider = localRuntime("apple-mlx", "Apple MLX (mlx_lm.server)", "Apple", "MLX", "http://localhost:8082/v1", "mlx-community/Qwen2.5-7B-Instruct-4bit", "none");
/** GPT4All desktop local API server (port 4891). */
export const gpt4allProvider = localRuntime("gpt4all", "GPT4All", "Nomic AI", "GPT4ALL", "http://localhost:4891/v1", "Llama 3.2 3B Instruct", "none");
/** Hugging Face Text Generation Inference (Messages API). */
export const tgiProvider = localRuntime("tgi", "Text Generation Inference (TGI)", "Hugging Face", "TGI", "http://localhost:8085/v1", "tgi", "json_object");
/** NVIDIA TensorRT-LLM via `trtllm-serve` (OpenAI-compatible). */
export const tensorRtLlmProvider = localRuntime("tensorrt-llm", "TensorRT-LLM (trtllm-serve)", "NVIDIA", "TENSORRT", "http://localhost:8001/v1", "meta-llama/Llama-3.1-8B-Instruct", "json_object");

export const LOCAL_RUNTIME_PROVIDERS: LLMProvider[] = [
  ollamaProvider,
  lmStudioProvider,
  vllmProvider,
  llamaCppProvider,
  mlxProvider,
  gpt4allProvider,
  tgiProvider,
  tensorRtLlmProvider,
];
