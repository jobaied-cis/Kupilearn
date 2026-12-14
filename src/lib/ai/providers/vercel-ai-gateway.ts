import { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * Vercel AI Gateway — one key for many providers with fallbacks and usage observability (model ids are "provider/model").
 *
 * Env: AI_GATEWAY_API_KEY (required), AI_GATEWAY_BASE_URL (default https://ai-gateway.vercel.sh/v1), AI_GATEWAY_MODEL (default anthropic/claude-opus-5-5).
 * Structured outputs: json_schema.
 */
export const vercelAiGatewayProvider = new OpenAICompatibleProvider({
  id: "vercel-ai-gateway",
  displayName: "Vercel AI Gateway",
  vendor: "Vercel",
  family: "gateway",
  kind: "cloud",
  defaultBaseUrl: "https://ai-gateway.vercel.sh/v1",
  defaultModel: "anthropic/claude-opus-5-5",
  baseUrlEnv: "AI_GATEWAY_BASE_URL",
  modelEnv: "AI_GATEWAY_MODEL",
  apiKeyEnv: "AI_GATEWAY_API_KEY",
  jsonMode: "json_schema",
});
