import { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * ChatGPT (OpenAI GPT) — used for structured quiz generation and English explanations.
 *
 * Env: OPENAI_API_KEY (required), OPENAI_BASE_URL (default https://api.openai.com/v1), OPENAI_MODEL (default gpt-5-mini).
 * Structured outputs: json_schema. OpenAI prompt caching via prompt_cache_key; cached tokens read from usage.prompt_tokens_details.cached_tokens.
 */
export const chatgptProvider = new OpenAICompatibleProvider({
  id: "openai-chatgpt",
  displayName: "ChatGPT (OpenAI GPT)",
  vendor: "OpenAI",
  family: "gpt",
  kind: "cloud",
  defaultBaseUrl: "https://api.openai.com/v1",
  defaultModel: "gpt-5-mini",
  baseUrlEnv: "OPENAI_BASE_URL",
  modelEnv: "OPENAI_MODEL",
  apiKeyEnv: "OPENAI_API_KEY",
  jsonMode: "json_schema",
  supportsPromptCacheKey: true,
});
