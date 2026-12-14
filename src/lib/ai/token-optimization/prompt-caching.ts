import { createHash } from "node:crypto";
import type { CacheHints, ChatMessage } from "../providers/types";

/**
 * Cache-friendly prompt assembly for provider-side prompt caching.
 *
 * Every provider cache is a PREFIX match, so Kupi always lays prompts out as:
 *   [stable system rules] + [stable curriculum context, sorted by id]  ← cached prefix
 *   [volatile: student question, timestamps, per-request ids]          ← after it
 *
 * Provider mapping (applied inside each provider adapter):
 *   - Anthropic Prompt Caching  → system block `cache_control: {type: "ephemeral"}`
 *   - OpenAI Prompt Caching     → `prompt_cache_key` = stable prefix hash (routes to warm cache)
 *   - Gemini Context Caching    → explicit `cachedContents` resource referenced by name
 *   - DeepSeek Context Caching  → automatic; identical prefix bytes → `prompt_cache_hit_tokens`
 *   - Ollama / vLLM             → `keep_alive` / automatic prefix caching (KV reuse)
 */
export interface CacheablePromptInput {
  systemRules: string;
  contextBlocks: { id: string; text: string }[];
  question: string;
  /** Volatile metadata (dates, session ids) — always placed after the cached prefix. */
  volatile?: string;
}

export interface CacheablePrompt {
  messages: ChatMessage[];
  cache: CacheHints;
  /** Hash of the stable prefix: equal hashes ⇒ provider cache hits. */
  prefixHash: string;
}

export function buildCacheablePrompt(input: CacheablePromptInput): CacheablePrompt {
  const context = [...input.contextBlocks]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((b) => `[${b.id}] ${b.text}`)
    .join("\n");
  const stablePrefix = context ? `${input.systemRules}\n\n## Curriculum context\n${context}` : input.systemRules;
  const prefixHash = createHash("sha256").update(stablePrefix).digest("hex").slice(0, 32);
  const userTurn = input.volatile ? `${input.question}\n\n(${input.volatile})` : input.question;
  return {
    messages: [
      { role: "system", content: stablePrefix },
      { role: "user", content: userTurn },
    ],
    cache: { cacheSystemPrompt: true, cacheKey: `kupi-${prefixHash}` },
    prefixHash,
  };
}

/** Tracks cache effectiveness across calls (exposed on /api/ai/usage and the /docs dashboard). */
export class PromptCacheStats {
  private calls = 0;
  private inputTokens = 0;
  private cachedTokens = 0;

  record(usage: { inputTokens: number; cachedInputTokens: number }): void {
    this.calls += 1;
    this.inputTokens += usage.inputTokens;
    this.cachedTokens += usage.cachedInputTokens;
  }

  snapshot() {
    return {
      calls: this.calls,
      inputTokens: this.inputTokens,
      cachedInputTokens: this.cachedTokens,
      hitRate: this.inputTokens === 0 ? 0 : this.cachedTokens / this.inputTokens,
    };
  }
}
