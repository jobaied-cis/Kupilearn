import {
  emptyUsage,
  isPlaceholderValue,
  postJson,
  type ChatRequest,
  type ChatResponse,
  type Env,
  type HttpRequestSpec,
  type LLMProvider,
  type ModelFamily,
  type ProviderContext,
  type ProviderKind,
  type TokenUsage,
} from "./types";

/**
 * Base adapter for every OpenAI-compatible Chat Completions API.
 *
 * Used by ChatGPT (OpenAI), DeepSeek, Kimi (Moonshot), Grok (xAI), Qwen
 * (Alibaba DashScope), Meta Llama, the Vercel AI Gateway and the local
 * runtimes that expose `/v1/chat/completions` (LM Studio, vLLM, llama.cpp
 * server, Apple MLX `mlx_lm.server`, GPT4All, TGI Messages API,
 * TensorRT-LLM `trtllm-serve`).
 *
 * Token optimization handled here:
 *  - Structured outputs: `response_format: json_schema` (strict) or JSON mode
 *    (`json_object`) depending on what the provider supports.
 *  - OpenAI prompt caching: `prompt_cache_key` routes shared prefixes to the
 *    same cache; cached tokens are read from `prompt_tokens_details.cached_tokens`.
 *  - DeepSeek context caching: automatic on disk; hits are reported as
 *    `prompt_cache_hit_tokens` and mapped into `cachedInputTokens`.
 */
export interface OpenAICompatibleConfig {
  id: string;
  displayName: string;
  vendor: string;
  family: ModelFamily;
  kind: ProviderKind;
  defaultBaseUrl: string;
  defaultModel: string;
  baseUrlEnv: string;
  modelEnv: string;
  /** Env var holding the API key; omitted for keyless local runtimes. */
  apiKeyEnv?: string;
  /** How the provider supports structured outputs. */
  jsonMode: "json_schema" | "json_object" | "none";
  /** Sends `prompt_cache_key` (OpenAI prompt caching). */
  supportsPromptCacheKey?: boolean;
  /** Local runtimes are only "configured" when explicitly enabled. */
  enabledEnv?: string;
}

export class OpenAICompatibleProvider implements LLMProvider {
  readonly id: string;
  readonly displayName: string;
  readonly vendor: string;
  readonly family: ModelFamily;
  readonly kind: ProviderKind;
  readonly defaultModel: string;

  constructor(readonly config: OpenAICompatibleConfig) {
    this.id = config.id;
    this.displayName = config.displayName;
    this.vendor = config.vendor;
    this.family = config.family;
    this.kind = config.kind;
    this.defaultModel = config.defaultModel;
  }

  baseUrl(env: Env): string {
    const v = env[this.config.baseUrlEnv];
    return (isPlaceholderValue(v) ? this.config.defaultBaseUrl : (v as string)).replace(/\/$/, "");
  }

  model(env: Env, req?: ChatRequest): string {
    const v = env[this.config.modelEnv];
    return req?.model ?? (isPlaceholderValue(v) ? this.config.defaultModel : (v as string));
  }

  isConfigured(env: Env): boolean {
    if (this.config.apiKeyEnv) return !isPlaceholderValue(env[this.config.apiKeyEnv]);
    if (this.config.enabledEnv) return env[this.config.enabledEnv] === "true";
    return false;
  }

  /** Pure: builds the exact HTTP request (unit-tested without network). */
  buildRequest(req: ChatRequest, env: Env): HttpRequestSpec {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.config.apiKeyEnv) {
      headers.authorization = `Bearer ${env[this.config.apiKeyEnv] ?? ""}`;
    }
    const body: Record<string, unknown> = {
      model: this.model(env, req),
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    };
    if (req.maxTokens !== undefined) body.max_tokens = req.maxTokens;
    if (req.temperature !== undefined) body.temperature = req.temperature;
    if (req.jsonSchema) {
      if (this.config.jsonMode === "json_schema") {
        body.response_format = {
          type: "json_schema",
          json_schema: { name: req.jsonSchema.name, schema: req.jsonSchema.schema, strict: true },
        };
      } else if (this.config.jsonMode === "json_object") {
        body.response_format = { type: "json_object" };
      }
    }
    if (this.config.supportsPromptCacheKey && req.cache?.cacheKey) {
      body.prompt_cache_key = req.cache.cacheKey;
    }
    return {
      url: `${this.baseUrl(env)}/chat/completions`,
      init: { method: "POST", headers, body: JSON.stringify(body) },
    };
  }

  parseResponse(json: unknown, model: string): ChatResponse {
    const data = json as {
      model?: string;
      choices?: { message?: { content?: string | null } }[];
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
        prompt_cache_hit_tokens?: number;
      };
    };
    const usage: TokenUsage = emptyUsage();
    usage.inputTokens = data.usage?.prompt_tokens ?? 0;
    usage.outputTokens = data.usage?.completion_tokens ?? 0;
    usage.cachedInputTokens =
      data.usage?.prompt_tokens_details?.cached_tokens ?? data.usage?.prompt_cache_hit_tokens ?? 0;
    return {
      provider: this.id,
      model: data.model ?? model,
      text: data.choices?.[0]?.message?.content ?? "",
      usage,
    };
  }

  async chat(req: ChatRequest, ctx: ProviderContext): Promise<ChatResponse> {
    const spec = this.buildRequest(req, ctx.env);
    const json = await postJson(this.id, spec, ctx);
    return this.parseResponse(json, this.model(ctx.env, req));
  }
}
