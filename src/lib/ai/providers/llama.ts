import { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * Llama (Meta AI API) — the production teacher model; same credentials as src/lib/meta/meta-client.ts.
 *
 * Env: META_API_KEY (required), META_API_BASE_URL (default https://api.meta.ai/v1), META_TEACHER_MODEL (default muse-wonder-1.0).
 * Structured outputs: json_object.
 */
export const llamaProvider = new OpenAICompatibleProvider({
  id: "meta-llama",
  displayName: "Llama (Meta AI API)",
  vendor: "Meta",
  family: "llama",
  kind: "cloud",
  defaultBaseUrl: "https://api.meta.ai/v1",
  defaultModel: "muse-wonder-1.0",
  baseUrlEnv: "META_API_BASE_URL",
  modelEnv: "META_TEACHER_MODEL",
  apiKeyEnv: "META_API_KEY",
  jsonMode: "json_object",
});
