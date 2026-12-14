import Anthropic from "@anthropic-ai/sdk";
import {
  emptyUsage,
  isPlaceholderValue,
  ProviderError,
  splitSystem,
  type ChatRequest,
  type ChatResponse,
  type Env,
  type LLMProvider,
  type ProviderContext,
} from "./types";

/**
 * Claude (Anthropic) — official `@anthropic-ai/sdk` adapter.
 *
 * Token optimization:
 *  - Anthropic Prompt Caching: the stable system prompt (Kupi teaching rules +
 *    retrieved curriculum context) is sent as a system block with
 *    `cache_control: { type: "ephemeral" }`. Repeat questions on the same
 *    chapter read it from cache (`usage.cache_read_input_tokens`, ~0.1x price).
 *  - Structured outputs: `output_config.format` = `{ type: "json_schema", schema }`.
 *  - Refusal fallbacks: server-side `fallbacks: "default"` (beta
 *    `server-side-fallback-2026-07-01`) so a policy decline is re-run on a
 *    fallback model instead of returning nothing to a student.
 *
 * Env: ANTHROPIC_API_KEY (required), CLAUDE_MODEL (default claude-opus-5-5),
 * CLAUDE_EFFORT (low|medium|high, default low — short tutoring answers).
 */
export const CLAUDE_DEFAULT_MODEL = "claude-opus-5-5";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** The subset of the SDK client this adapter uses (lets tests inject a fake). */
export interface AnthropicLike {
  beta: { messages: { create: Anthropic["beta"]["messages"]["create"] } };
}

export function claudeModel(env: Env, req?: ChatRequest): string {
  return req?.model ?? (isPlaceholderValue(env.CLAUDE_MODEL) ? CLAUDE_DEFAULT_MODEL : (env.CLAUDE_MODEL as string));
}

/** Pure: builds the Messages API params (unit-tested). */
export function buildClaudeParams(req: ChatRequest, env: Env): Anthropic.Beta.MessageCreateParamsNonStreaming {
  const { system, turns } = splitSystem(req.messages);
  const effort = (["low", "medium", "high", "xhigh", "max"].includes(env.CLAUDE_EFFORT ?? "")
    ? env.CLAUDE_EFFORT
    : "low") as Effort;
  const params: Anthropic.Beta.MessageCreateParamsNonStreaming = {
    model: claudeModel(env, req),
    max_tokens: req.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: turns.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    output_config: {
      effort,
      ...(req.jsonSchema ? { format: { type: "json_schema" as const, schema: req.jsonSchema.schema } } : {}),
    },
  };
  if (system) {
    params.system = [
      {
        type: "text",
        text: system,
        ...(req.cache?.cacheSystemPrompt !== false ? { cache_control: { type: "ephemeral" as const } } : {}),
      },
    ];
  }
  return params;
}

export function parseClaudeMessage(message: Anthropic.Beta.BetaMessage): ChatResponse {
  if (message.stop_reason === "refusal") {
    throw new ProviderError("anthropic-claude", "Request declined by Claude and its fallback model");
  }
  const text = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const usage = emptyUsage();
  usage.inputTokens = message.usage.input_tokens;
  usage.outputTokens = message.usage.output_tokens;
  usage.cachedInputTokens = message.usage.cache_read_input_tokens ?? 0;
  usage.cacheWriteTokens = message.usage.cache_creation_input_tokens ?? 0;
  return { provider: "anthropic-claude", model: message.model, text, usage };
}

export function createClaudeProvider(clientFactory?: (env: Env) => AnthropicLike): LLMProvider {
  const factory =
    clientFactory ?? ((env: Env) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2 }) as AnthropicLike);
  return {
    id: "anthropic-claude",
    displayName: "Claude (Anthropic)",
    vendor: "Anthropic",
    family: "claude",
    kind: "cloud",
    defaultModel: CLAUDE_DEFAULT_MODEL,
    isConfigured: (env) => !isPlaceholderValue(env.ANTHROPIC_API_KEY),
    async chat(req: ChatRequest, ctx: ProviderContext): Promise<ChatResponse> {
      const client = factory(ctx.env);
      try {
        const message = await client.beta.messages.create(buildClaudeParams(req, ctx.env), {
          timeout: ctx.timeoutMs ?? 60_000,
        });
        return parseClaudeMessage(message);
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        if (error instanceof Anthropic.RateLimitError) {
          throw new ProviderError("anthropic-claude", "Rate limited", 429);
        }
        if (error instanceof Anthropic.APIError) {
          throw new ProviderError("anthropic-claude", error.message, error.status);
        }
        throw error;
      }
    },
  };
}

export const claudeProvider = createClaudeProvider();
