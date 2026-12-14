import {
  emptyUsage,
  isPlaceholderValue,
  postJson,
  splitSystem,
  type ChatRequest,
  type ChatResponse,
  type Env,
  type HttpRequestSpec,
  type LLMProvider,
  type ProviderContext,
} from "./types";

/**
 * Gemini (Google) — native `generateContent` adapter.
 *
 * Token optimization:
 *  - Gemini Context Caching: `createGeminiContextCache()` uploads the stable
 *    curriculum context once (`POST /cachedContents`, with a TTL) and later
 *    requests reference it via `cachedContent`, so the chapter text is not
 *    re-billed at full price on every student question. Cached tokens are
 *    reported in `usageMetadata.cachedContentTokenCount`.
 *  - Structured outputs: `responseMimeType: application/json` + `responseSchema`.
 *
 * Env: GEMINI_API_KEY (required), GEMINI_MODEL (default gemini-2.5-flash),
 * GEMINI_BASE_URL (default https://generativelanguage.googleapis.com/v1beta).
 */
const DEFAULT_BASE = "https://generativelanguage.googleapis.com/v1beta";

function base(env: Env): string {
  return (isPlaceholderValue(env.GEMINI_BASE_URL) ? DEFAULT_BASE : (env.GEMINI_BASE_URL as string)).replace(/\/$/, "");
}

function modelOf(env: Env, req?: ChatRequest): string {
  return req?.model ?? (isPlaceholderValue(env.GEMINI_MODEL) ? "gemini-2.5-flash" : (env.GEMINI_MODEL as string));
}

export function buildGeminiRequest(req: ChatRequest, env: Env): HttpRequestSpec {
  const { system, turns } = splitSystem(req.messages);
  const model = modelOf(env, req);
  const body: Record<string, unknown> = {
    contents: turns.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
  };
  // When a context cache is used, the system instruction already lives in the cache.
  if (req.cache?.geminiCachedContent) body.cachedContent = req.cache.geminiCachedContent;
  else if (system) body.systemInstruction = { parts: [{ text: system }] };

  const generationConfig: Record<string, unknown> = {};
  if (req.maxTokens !== undefined) generationConfig.maxOutputTokens = req.maxTokens;
  if (req.temperature !== undefined) generationConfig.temperature = req.temperature;
  if (req.jsonSchema) {
    generationConfig.responseMimeType = "application/json";
    generationConfig.responseJsonSchema = req.jsonSchema.schema;
  }
  if (Object.keys(generationConfig).length) body.generationConfig = generationConfig;

  return {
    url: `${base(env)}/models/${encodeURIComponent(model)}:generateContent`,
    init: {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify(body),
    },
  };
}

/** Builds the Gemini context-cache creation request for a stable system prompt / curriculum context. */
export function buildGeminiCacheRequest(
  systemInstruction: string,
  env: Env,
  opts: { model?: string; ttlSeconds?: number; displayName?: string } = {},
): HttpRequestSpec {
  return {
    url: `${base(env)}/cachedContents`,
    init: {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify({
        model: `models/${opts.model ?? modelOf(env)}`,
        displayName: opts.displayName ?? "kupi-curriculum-context",
        systemInstruction: { parts: [{ text: systemInstruction }] },
        ttl: `${opts.ttlSeconds ?? 3600}s`,
      }),
    },
  };
}

/** Creates a Gemini context cache and returns its resource name (cachedContents/...). */
export async function createGeminiContextCache(
  systemInstruction: string,
  ctx: ProviderContext,
  opts: { model?: string; ttlSeconds?: number } = {},
): Promise<string> {
  const json = (await postJson("google-gemini", buildGeminiCacheRequest(systemInstruction, ctx.env, opts), ctx)) as {
    name?: string;
  };
  if (!json.name) throw new Error("Gemini did not return a cachedContents name");
  return json.name;
}

export function parseGeminiResponse(json: unknown, model: string): ChatResponse {
  const data = json as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number };
    modelVersion?: string;
  };
  const usage = emptyUsage();
  usage.inputTokens = data.usageMetadata?.promptTokenCount ?? 0;
  usage.outputTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
  usage.cachedInputTokens = data.usageMetadata?.cachedContentTokenCount ?? 0;
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  return { provider: "google-gemini", model: data.modelVersion ?? model, text, usage };
}

export const geminiProvider: LLMProvider = {
  id: "google-gemini",
  displayName: "Gemini (Google)",
  vendor: "Google",
  family: "gemini",
  kind: "cloud",
  defaultModel: "gemini-2.5-flash",
  isConfigured: (env) => !isPlaceholderValue(env.GEMINI_API_KEY),
  async chat(req, ctx) {
    const json = await postJson("google-gemini", buildGeminiRequest(req, ctx.env), ctx);
    return parseGeminiResponse(json, modelOf(ctx.env, req));
  },
};
