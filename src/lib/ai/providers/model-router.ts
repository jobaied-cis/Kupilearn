import { getProvider } from "./registry";
import {
  ProviderError,
  type ChatRequest,
  type ChatResponse,
  type Env,
  type LLMProvider,
  type ProviderContext,
} from "./types";

/**
 * Task-aware model router with provider fallback.
 *
 * Each educational task has a preference order chosen from Kupi's model
 * comparison (see src/lib/evaluation): e.g. step-by-step math prefers
 * DeepSeek, Bengali explanations prefer Claude/Gemini/Qwen, and an offline
 * classroom prefers a local runtime. The router walks the order, skips
 * providers without credentials, and falls through to the next provider on
 * failure. `KUPI_LLM_ORDER` (comma-separated provider ids) overrides the order.
 */
export type LearningTask =
  | "teacher_explanation"
  | "bengali_explanation"
  | "math_reasoning"
  | "quiz_generation"
  | "classmate_persona"
  | "long_context_summary"
  | "evaluation_judge"
  | "offline_classroom";

export const TASK_ROUTES: Record<LearningTask, string[]> = {
  teacher_explanation: ["anthropic-claude", "openai-chatgpt", "google-gemini", "meta-llama", "vercel-ai-gateway"],
  bengali_explanation: ["anthropic-claude", "google-gemini", "alibaba-qwen", "openai-chatgpt", "ollama"],
  math_reasoning: ["deepseek", "anthropic-claude", "openai-chatgpt", "xai-grok", "vllm"],
  quiz_generation: ["openai-chatgpt", "anthropic-claude", "google-gemini", "deepseek"],
  classmate_persona: ["meta-llama", "alibaba-qwen", "ollama", "llama-cpp"],
  long_context_summary: ["moonshot-kimi", "google-gemini", "anthropic-claude"],
  evaluation_judge: ["anthropic-claude", "openai-chatgpt", "google-gemini", "xai-grok"],
  offline_classroom: ["ollama", "lm-studio", "llama-cpp", "apple-mlx", "gpt4all", "vllm", "tgi", "tensorrt-llm"],
};

export function routeFor(task: LearningTask, env: Env): LLMProvider[] {
  const override = env.KUPI_LLM_ORDER?.split(",").map((s) => s.trim()).filter(Boolean);
  const order = override?.length ? override : TASK_ROUTES[task];
  return order
    .map((id) => getProvider(id))
    .filter((p): p is LLMProvider => Boolean(p && p.isConfigured(env)));
}

export interface RoutedResponse extends ChatResponse {
  task: LearningTask;
  attempts: { provider: string; ok: boolean; error?: string }[];
}

export class NoProviderAvailableError extends Error {
  constructor(readonly task: LearningTask, readonly attempts: RoutedResponse["attempts"]) {
    super(`No LLM provider available for task "${task}"`);
    this.name = "NoProviderAvailableError";
  }
}

export async function routeChat(
  task: LearningTask,
  req: ChatRequest,
  ctx: ProviderContext,
  providers: LLMProvider[] = routeFor(task, ctx.env),
): Promise<RoutedResponse> {
  const attempts: RoutedResponse["attempts"] = [];
  for (const provider of providers) {
    try {
      const res = await provider.chat(req, ctx);
      attempts.push({ provider: provider.id, ok: true });
      return { ...res, task, attempts };
    } catch (error) {
      attempts.push({
        provider: provider.id,
        ok: false,
        error: error instanceof ProviderError || error instanceof Error ? error.message : String(error),
      });
    }
  }
  throw new NoProviderAvailableError(task, attempts);
}
