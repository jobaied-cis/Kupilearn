import type { z } from "zod";
import { LLMError, type LLMClient } from "../curriculum/llm";
import { usageLedger } from "../observability";
import { routeChat, routeFor, type LearningTask } from "./providers/model-router";
import type { Env } from "./providers/types";
import { parseStructured, toJsonSchemaSpec } from "./token-optimization/structured-output";

/**
 * Adapts the multi-LLM gateway to the engines' `LLMClient` interface, so the
 * curriculum engine, classroom director and game engine can run on Claude,
 * GPT, Gemini, DeepSeek, Kimi, Grok, Qwen, Llama or a local runtime.
 *
 * Enable with LLM_PROVIDER=gateway (KUPI_LLM_ORDER optionally pins the order).
 * Every call uses structured outputs (the engine's Zod schema → JSON schema).
 * If no provider is configured or all fail, the deterministic fallback client
 * answers, exactly like the default Meta path.
 */
export class GatewayLLMClient implements LLMClient {
  constructor(
    private readonly fallback: LLMClient,
    private readonly env: Env = process.env as Env,
    private readonly task: LearningTask = "teacher_explanation",
  ) {}

  async generateJSON<T>(prompt: string, schema: z.ZodType<T>): Promise<T> {
    const providers = routeFor(this.task, this.env);
    if (providers.length === 0) return this.fallback.generateJSON(prompt, schema);
    const started = Date.now();
    try {
      const res = await routeChat(
        this.task,
        { messages: [{ role: "user", content: prompt }], maxTokens: 4000, jsonSchema: toJsonSchemaSpec("kupi_engine_output", schema) },
        { env: this.env, fetch },
        providers,
      );
      usageLedger.record({ provider: res.provider, model: res.model, task: this.task, ...res.usage, latencyMs: Date.now() - started, ok: true });
      try {
        return parseStructured(res.text, schema);
      } catch (error) {
        throw new LLMError(`Gateway output invalid: ${(error as Error).message}`);
      }
    } catch (error) {
      if (error instanceof LLMError) throw error;
      return this.fallback.generateJSON(prompt, schema);
    }
  }
}
