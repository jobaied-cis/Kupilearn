import { cavemanCompress } from "./caveman-compressor";
import { graphifyCompress } from "./graphify-compressor";
import { buildCacheablePrompt, type CacheablePrompt } from "./prompt-caching";
import { semanticDedup } from "./semantic-dedup";
import { compressionStats, estimateTokens, type CompressionStats } from "./token-counter";

export * from "./caveman-compressor";
export * from "./graphify-compressor";
export * from "./prompt-caching";
export * from "./semantic-dedup";
export * from "./structured-output";
export * from "./token-counter";

/**
 * Token Optimization Pipeline — applied to every RAG-grounded LLM call:
 *
 *   retrieved chunks → semantic chunk dedup → Graphify graph compression
 *   (to the context budget) → Caveman compression of instructions →
 *   cache-friendly layout (prompt caching) → structured outputs at the provider.
 */
export interface OptimizePromptInput {
  systemRules: string;
  chunks: { id: string; text: string }[];
  question: string;
  contextTokenBudget?: number;
  volatile?: string;
}

export interface OptimizedPrompt extends CacheablePrompt {
  stats: CompressionStats[];
  removedDuplicates: number;
  topConcepts: string[];
  totalTokensBefore: number;
  totalTokensAfter: number;
}

export function optimizePrompt(input: OptimizePromptInput): OptimizedPrompt {
  const rawContext = input.chunks.map((c) => c.text).join("\n");
  const dedup = semanticDedup(input.chunks);
  const dedupContext = dedup.kept.map((c) => c.text).join("\n");

  const budget = input.contextTokenBudget ?? 1200;
  const perChunk = dedup.kept.map((c) => ({
    id: c.id,
    text: graphifyCompress(c.text, { maxTokens: Math.max(60, Math.floor(budget / Math.max(1, dedup.kept.length))), query: input.question }).text,
  }));
  const graph = graphifyCompress(dedupContext, { maxTokens: budget, query: input.question });
  const compressedContext = perChunk.map((c) => c.text).join("\n");

  const rules = cavemanCompress(input.systemRules);
  const prompt = buildCacheablePrompt({ systemRules: rules, contextBlocks: perChunk, question: input.question, volatile: input.volatile });

  // Fair baseline: the same labelled, cache-friendly layout built from the raw (un-deduped, uncompressed) inputs.
  const baseline = buildCacheablePrompt({ systemRules: input.systemRules, contextBlocks: input.chunks, question: input.question, volatile: input.volatile });
  const before = baseline.messages.map((m) => m.content).join("\n");
  const after = prompt.messages.map((m) => m.content).join("\n");
  return {
    ...prompt,
    stats: [
      compressionStats("semantic_chunk_dedup", rawContext, dedupContext),
      compressionStats("graphify_graph_compression", dedupContext, compressedContext),
      compressionStats("caveman_instruction_compression", input.systemRules, rules),
    ],
    removedDuplicates: dedup.removed.length,
    topConcepts: graph.topConcepts,
    totalTokensBefore: estimateTokens(before),
    totalTokensAfter: estimateTokens(after),
  };
}
