import { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * Grok (xAI) — alternative reasoning model used in model-comparison evaluation runs.
 *
 * Env: XAI_API_KEY (required), XAI_BASE_URL (default https://api.x.ai/v1), GROK_MODEL (default grok-4).
 * Structured outputs: json_schema.
 */
export const grokProvider = new OpenAICompatibleProvider({
  id: "xai-grok",
  displayName: "Grok (xAI)",
  vendor: "xAI",
  family: "grok",
  kind: "cloud",
  defaultBaseUrl: "https://api.x.ai/v1",
  defaultModel: "grok-4",
  baseUrlEnv: "XAI_BASE_URL",
  modelEnv: "GROK_MODEL",
  apiKeyEnv: "XAI_API_KEY",
  jsonMode: "json_schema",
});
