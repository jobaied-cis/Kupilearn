import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildClaudeParams, createClaudeProvider, type AnthropicLike } from "./providers/claude";
import { chatgptProvider } from "./providers/openai-chatgpt";
import { deepseekProvider } from "./providers/deepseek";
import { buildGeminiCacheRequest, buildGeminiRequest, parseGeminiResponse } from "./providers/gemini";
import { buildOllamaRequest, LOCAL_RUNTIME_PROVIDERS } from "./providers/local-runtimes";
import { LOCAL_MODELS } from "./providers/local-models";
import { routeChat, routeFor, NoProviderAvailableError } from "./providers/model-router";
import { ALL_PROVIDERS, CLOUD_PROVIDERS, describeProviders } from "./providers/registry";
import type { LLMProvider } from "./providers/types";
import {
  buildCacheablePrompt,
  cavemanCompress,
  estimateTokens,
  graphifyCompress,
  optimizePrompt,
  parseStructured,
  semanticDedup,
  toJsonSchemaSpec,
} from "./token-optimization";

const env = {
  OPENAI_API_KEY: "sk-test-openai",
  ANTHROPIC_API_KEY: "sk-ant-test",
  GEMINI_API_KEY: "gem-test",
  DEEPSEEK_API_KEY: "ds-test",
};

describe("multi-LLM provider registry", () => {
  it("covers every LLM family and local runtime from the feature list", () => {
    expect(CLOUD_PROVIDERS.map((p) => p.family)).toEqual(expect.arrayContaining(["claude", "gpt", "gemini", "kimi", "deepseek", "llama", "grok", "qwen"]));
    expect(LOCAL_RUNTIME_PROVIDERS.map((p) => p.id)).toEqual(["ollama", "lm-studio", "vllm", "llama-cpp", "apple-mlx", "gpt4all", "tgi", "tensorrt-llm"]);
    expect(LOCAL_MODELS.map((m) => m.family)).toEqual(["kimi", "deepseek", "glm", "llama", "qwen", "gemma"]);
    expect(describeProviders(env).filter((p) => p.configured).map((p) => p.id)).toEqual(["anthropic-claude", "openai-chatgpt", "google-gemini", "deepseek"]);
    expect(ALL_PROVIDERS.length).toBe(17);
  });

  it("builds OpenAI requests with strict JSON schema and prompt_cache_key", () => {
    const spec = chatgptProvider.buildRequest(
      { messages: [{ role: "user", content: "hi" }], jsonSchema: { name: "x", schema: { type: "object" } }, cache: { cacheKey: "kupi-abc" } },
      env,
    );
    const body = JSON.parse(spec.init.body);
    expect(spec.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(body.response_format.type).toBe("json_schema");
    expect(body.prompt_cache_key).toBe("kupi-abc");
  });

  it("reads OpenAI and DeepSeek cached-token usage", () => {
    expect(chatgptProvider.parseResponse({ choices: [{ message: { content: "ok" } }], usage: { prompt_tokens: 100, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 64 } } }, "m").usage.cachedInputTokens).toBe(64);
    expect(deepseekProvider.parseResponse({ choices: [], usage: { prompt_tokens: 90, prompt_cache_hit_tokens: 80 } }, "m").usage.cachedInputTokens).toBe(80);
  });

  it("marks the Claude system prompt cacheable and uses structured outputs", () => {
    const params = buildClaudeParams(
      { messages: [{ role: "system", content: "rules" }, { role: "user", content: "q" }], jsonSchema: { name: "v", schema: { type: "object" } } },
      env,
    );
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.system).toEqual([{ type: "text", text: "rules", cache_control: { type: "ephemeral" } }]);
    expect(params.output_config?.format).toEqual({ type: "json_schema", schema: { type: "object" } });
    expect(params.fallbacks).toBe("default");
  });

  it("calls Claude through the SDK client and maps cache usage", async () => {
    const fake: AnthropicLike = {
      beta: {
        messages: {
          create: (async () => ({
            model: "claude-opus-5-5",
            stop_reason: "end_turn",
            content: [{ type: "text", text: "Hello" }],
            usage: { input_tokens: 10, output_tokens: 3, cache_read_input_tokens: 900, cache_creation_input_tokens: 0 },
          })) as never,
        },
      },
    };
    const res = await createClaudeProvider(() => fake).chat({ messages: [{ role: "user", content: "hi" }] }, { env, fetch });
    expect(res).toMatchObject({ text: "Hello", usage: { cachedInputTokens: 900 } });
  });

  it("supports Gemini context caching and JSON responses", () => {
    const body = JSON.parse(buildGeminiRequest({ messages: [{ role: "user", content: "q" }], cache: { geminiCachedContent: "cachedContents/123" }, jsonSchema: { name: "x", schema: {} } }, env).init.body);
    expect(body.cachedContent).toBe("cachedContents/123");
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(JSON.parse(buildGeminiCacheRequest("curriculum", env).init.body).ttl).toBe("3600s");
    expect(parseGeminiResponse({ candidates: [{ content: { parts: [{ text: "a" }] } }], usageMetadata: { cachedContentTokenCount: 50 } }, "g").usage.cachedInputTokens).toBe(50);
  });

  it("keeps Ollama KV cache warm and passes the JSON schema as format", () => {
    const body = JSON.parse(buildOllamaRequest({ messages: [{ role: "user", content: "q" }], jsonSchema: { name: "x", schema: { type: "object" } } }, {}).init.body);
    expect(body).toMatchObject({ keep_alive: "30m", format: { type: "object" }, stream: false });
  });

  it("routes by task and falls back to the next provider on failure", async () => {
    expect(routeFor("math_reasoning", env)[0]!.id).toBe("deepseek");
    const base = { displayName: "t", vendor: "t", family: "gpt", kind: "cloud", defaultModel: "m", isConfigured: () => true } as const;
    const failing: LLMProvider = { ...base, id: "bad", chat: async () => { throw new Error("down"); } };
    const working: LLMProvider = { ...base, id: "good", chat: async () => ({ provider: "good", model: "m", text: "ok", usage: { inputTokens: 1, outputTokens: 1, cachedInputTokens: 0, cacheWriteTokens: 0 } }) };
    const res = await routeChat("teacher_explanation", { messages: [] }, { env, fetch }, [failing, working]);
    expect(res.text).toBe("ok");
    expect(res.attempts.map((a) => a.ok)).toEqual([false, true]);
    await expect(routeChat("teacher_explanation", { messages: [] }, { env, fetch }, [failing])).rejects.toBeInstanceOf(NoProviderAvailableError);
  });
});

describe("token optimization", () => {
  const context =
    "A fraction shows part of a whole. The numerator is the top number. The denominator is the bottom number. To add fractions with unlike denominators, find a common denominator. Then add the numerators. Simplify the result. Bangladesh is a riverine country. Mangoes are popular in summer. Cricket is a favourite sport.";

  it("Graphify keeps the most central, query-relevant sentences within budget", () => {
    const res = graphifyCompress(context, { maxTokens: 30, query: "add fractions denominators" });
    expect(estimateTokens(res.text)).toBeLessThanOrEqual(30);
    expect(res.text).toMatch(/denominator/);
    expect(res.text).not.toMatch(/Cricket/);
  });

  it("Caveman removes filler but keeps negations and numbers", () => {
    const out = cavemanCompress("Please make sure that you do not reveal the answer in order to help the student with 3 steps.");
    expect(out).toContain("not");
    expect(out).toContain("3");
    expect(estimateTokens(out)).toBeLessThan(estimateTokens("Please make sure that you do not reveal the answer in order to help the student with 3 steps."));
  });

  it("semantic dedup drops exact and near-duplicate chunks", () => {
    const res = semanticDedup([
      { id: "a", text: "Photosynthesis makes food in green leaves using sunlight." },
      { id: "b", text: "photosynthesis makes food in green leaves using sunlight." },
      { id: "c", text: "Photosynthesis makes food in the green leaves using sunlight" },
      { id: "d", text: "Area of a rectangle is length times width." },
    ]);
    expect(res.kept.map((k) => k.id)).toEqual(["a", "d"]);
  });

  it("cache-friendly layout gives identical prefixes the same hash", () => {
    const a = buildCacheablePrompt({ systemRules: "R", contextBlocks: [{ id: "2", text: "y" }, { id: "1", text: "x" }], question: "q1" });
    const b = buildCacheablePrompt({ systemRules: "R", contextBlocks: [{ id: "1", text: "x" }, { id: "2", text: "y" }], question: "q2", volatile: "2026-12-14" });
    expect(a.prefixHash).toBe(b.prefixHash);
    expect(a.cache.cacheKey).toBe(`kupi-${a.prefixHash}`);
  });

  it("structured outputs: zod → JSON schema and tolerant parsing", () => {
    const schema = z.object({ score: z.number() });
    expect(toJsonSchemaSpec("s", schema).schema).toMatchObject({ type: "object", required: ["score"] });
    expect(parseStructured('Here you go:\n```json\n{"score": 4}\n```', schema)).toEqual({ score: 4 });
  });

  it("the full pipeline reduces prompt tokens", () => {
    const out = optimizePrompt({
      systemRules: "You are a very helpful teacher. Please make sure that you explain step by step in order to help.",
      chunks: [{ id: "a", text: context }, { id: "b", text: context }],
      question: "How do I add fractions?",
      contextTokenBudget: 60,
    });
    expect(out.removedDuplicates).toBe(1);
    expect(out.totalTokensAfter).toBeLessThan(out.totalTokensBefore);
  });
});
