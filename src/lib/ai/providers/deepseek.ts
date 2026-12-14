import { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * DeepSeek — low-cost step-by-step math reasoning (deepseek-chat / deepseek-reasoner).
 *
 * Env: DEEPSEEK_API_KEY (required), DEEPSEEK_BASE_URL (default https://api.deepseek.com/v1), DEEPSEEK_MODEL (default deepseek-chat).
 * Structured outputs: json_object. DeepSeek context caching is automatic (disk KV cache); hits arrive as usage.prompt_cache_hit_tokens.
 */
export const deepseekProvider = new OpenAICompatibleProvider({
  id: "deepseek",
  displayName: "DeepSeek",
  vendor: "DeepSeek",
  family: "deepseek",
  kind: "cloud",
  defaultBaseUrl: "https://api.deepseek.com/v1",
  defaultModel: "deepseek-chat",
  baseUrlEnv: "DEEPSEEK_BASE_URL",
  modelEnv: "DEEPSEEK_MODEL",
  apiKeyEnv: "DEEPSEEK_API_KEY",
  jsonMode: "json_object",
});
