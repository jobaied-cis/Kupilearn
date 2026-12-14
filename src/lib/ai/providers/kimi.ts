import { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * Kimi (Moonshot AI) — long-context chapter summarisation over whole NCTB chapters.
 *
 * Env: MOONSHOT_API_KEY (required), MOONSHOT_BASE_URL (default https://api.moonshot.ai/v1), KIMI_MODEL (default kimi-k2-turbo-preview).
 * Structured outputs: json_object.
 */
export const kimiProvider = new OpenAICompatibleProvider({
  id: "moonshot-kimi",
  displayName: "Kimi (Moonshot AI)",
  vendor: "Moonshot AI",
  family: "kimi",
  kind: "cloud",
  defaultBaseUrl: "https://api.moonshot.ai/v1",
  defaultModel: "kimi-k2-turbo-preview",
  baseUrlEnv: "MOONSHOT_BASE_URL",
  modelEnv: "KIMI_MODEL",
  apiKeyEnv: "MOONSHOT_API_KEY",
  jsonMode: "json_object",
});
