import { claudeProvider } from "./claude";
import { deepseekProvider } from "./deepseek";
import { geminiProvider } from "./gemini";
import { grokProvider } from "./grok";
import { kimiProvider } from "./kimi";
import { llamaProvider } from "./llama";
import { LOCAL_RUNTIME_PROVIDERS } from "./local-runtimes";
import { chatgptProvider } from "./openai-chatgpt";
import { qwenProvider } from "./qwen";
import type { Env, LLMProvider } from "./types";
import { vercelAiGatewayProvider } from "./vercel-ai-gateway";

/**
 * Registry of every LLM provider Kupi can route to.
 *
 * Cloud LLMs: Claude, ChatGPT, Gemini, Kimi, DeepSeek, Llama (Meta), Grok,
 * Qwen, plus the Vercel AI Gateway. Local runtimes: see local-runtimes.ts.
 */
export const CLOUD_PROVIDERS: LLMProvider[] = [
  claudeProvider,
  chatgptProvider,
  geminiProvider,
  kimiProvider,
  deepseekProvider,
  llamaProvider,
  grokProvider,
  qwenProvider,
  vercelAiGatewayProvider,
];

export const ALL_PROVIDERS: LLMProvider[] = [...CLOUD_PROVIDERS, ...LOCAL_RUNTIME_PROVIDERS];

export function getProvider(id: string): LLMProvider | undefined {
  return ALL_PROVIDERS.find((p) => p.id === id);
}

export function configuredProviders(env: Env): LLMProvider[] {
  return ALL_PROVIDERS.filter((p) => p.isConfigured(env));
}

/** Public, secret-free description for the /docs page and /api/ai/providers. */
export function describeProviders(env: Env) {
  return ALL_PROVIDERS.map((p) => ({
    id: p.id,
    displayName: p.displayName,
    vendor: p.vendor,
    family: p.family,
    kind: p.kind,
    defaultModel: p.defaultModel,
    configured: p.isConfigured(env),
  }));
}
