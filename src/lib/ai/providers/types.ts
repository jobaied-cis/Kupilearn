/**
 * Kupi Multi-LLM Gateway — shared provider contract.
 *
 * Feature: "LLMs / Models Used" (Claude, ChatGPT, Gemini, Kimi, DeepSeek,
 * Llama, Grok, Qwen) and "Local / On-device LLMs" (Ollama, LM Studio, vLLM,
 * llama.cpp, Apple MLX, GPT4All, TGI, TensorRT-LLM).
 *
 * Every provider turns a provider-neutral `ChatRequest` into its own wire
 * format (`buildRequest`, pure and unit-tested) and maps the provider's
 * response back into a `ChatResponse` (`parseResponse`). Token-optimization
 * features (prompt caching, structured outputs / JSON mode) are expressed in
 * the neutral request and translated per provider.
 */

export type ProviderKind = "cloud" | "local";

export type ModelFamily =
  | "claude"
  | "gpt"
  | "gemini"
  | "kimi"
  | "deepseek"
  | "llama"
  | "grok"
  | "qwen"
  | "glm"
  | "gemma"
  | "hermes"
  | "gateway";

export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** JSON Schema used for structured outputs / JSON mode. */
export interface JsonSchemaSpec {
  name: string;
  schema: Record<string, unknown>;
}

/** Provider-neutral prompt-caching hints (see token-optimization/prompt-caching.ts). */
export interface CacheHints {
  /** Mark the stable system prompt as cacheable (Anthropic cache_control, Gemini cachedContent). */
  cacheSystemPrompt?: boolean;
  /** Routing key that keeps requests sharing a prefix on the same cache (OpenAI prompt_cache_key). */
  cacheKey?: string;
  /** Gemini context cache resource name (cachedContents/...). */
  geminiCachedContent?: string;
  /** Ollama keep_alive: keeps the model + KV-cache resident between calls (KV-cache reuse). */
  keepAlive?: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
  /** Structured outputs: the provider must return JSON matching this schema. */
  jsonSchema?: JsonSchemaSpec;
  cache?: CacheHints;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  /** Prompt tokens served from a provider-side cache (Anthropic/OpenAI/Gemini/DeepSeek). */
  cachedInputTokens: number;
  /** Prompt tokens written into a cache on this call (Anthropic cache_creation_input_tokens). */
  cacheWriteTokens: number;
}

export interface ChatResponse {
  provider: string;
  model: string;
  text: string;
  usage: TokenUsage;
}

export interface HttpRequestSpec {
  url: string;
  init: { method: "POST"; headers: Record<string, string>; body: string };
}

export type Env = Record<string, string | undefined>;

export interface LLMProvider {
  /** Stable id, e.g. "anthropic-claude", "ollama". */
  id: string;
  displayName: string;
  vendor: string;
  family: ModelFamily;
  kind: ProviderKind;
  defaultModel: string;
  /** True when credentials / base URL are present for this provider. */
  isConfigured(env: Env): boolean;
  /** Executes one chat completion. */
  chat(req: ChatRequest, ctx: ProviderContext): Promise<ChatResponse>;
}

export interface ProviderContext {
  env: Env;
  fetch: typeof fetch;
  timeoutMs?: number;
}

export function emptyUsage(): TokenUsage {
  return { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0 };
}

export class ProviderError extends Error {
  constructor(
    readonly providerId: string,
    message: string,
    readonly status?: number,
  ) {
    super(`[${providerId}] ${message}`);
    this.name = "ProviderError";
  }
}

export function isPlaceholderValue(v: string | undefined): boolean {
  return !v || /your_|placeholder|xxx|changeme/i.test(v);
}

/** Splits neutral messages into a system prompt and the conversational turns. */
export function splitSystem(messages: ChatMessage[]): { system: string; turns: ChatMessage[] } {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  return { system, turns: messages.filter((m) => m.role !== "system") };
}

export async function postJson(
  providerId: string,
  spec: HttpRequestSpec,
  ctx: ProviderContext,
): Promise<unknown> {
  const res = await ctx.fetch(spec.url, {
    ...spec.init,
    signal: AbortSignal.timeout(ctx.timeoutMs ?? 30_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new ProviderError(providerId, `HTTP ${res.status}: ${detail.slice(0, 300)}`, res.status);
  }
  return res.json();
}
