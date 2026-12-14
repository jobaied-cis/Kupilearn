import { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * Qwen (Alibaba Cloud DashScope) — multilingual (Bengali/English) explanations via the OpenAI-compatible mode.
 *
 * Env: DASHSCOPE_API_KEY (required), DASHSCOPE_BASE_URL (default https://dashscope-intl.aliyuncs.com/compatible-mode/v1), QWEN_MODEL (default qwen-plus).
 * Structured outputs: json_object.
 */
export const qwenProvider = new OpenAICompatibleProvider({
  id: "alibaba-qwen",
  displayName: "Qwen (Alibaba Cloud DashScope)",
  vendor: "Alibaba Cloud",
  family: "qwen",
  kind: "cloud",
  defaultBaseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  defaultModel: "qwen-plus",
  baseUrlEnv: "DASHSCOPE_BASE_URL",
  modelEnv: "QWEN_MODEL",
  apiKeyEnv: "DASHSCOPE_API_KEY",
  jsonMode: "json_object",
});
