/**
 * Lightweight, provider-neutral token estimator used to measure the savings
 * of each token-optimization step before a request is sent.
 *
 * Heuristic: ~4 Latin characters per token; Bengali script is split by
 * BPE tokenizers into far more pieces, so it is counted at ~1.5 chars/token.
 * Provider-exact counts come back in `ChatResponse.usage` after the call.
 */
const BENGALI = /[ঀ-৿]/g;

export function estimateTokens(text: string): number {
  if (!text) return 0;
  const bengaliChars = text.match(BENGALI)?.length ?? 0;
  const otherChars = text.length - bengaliChars;
  return Math.ceil(otherChars / 4 + bengaliChars / 1.5);
}

export interface CompressionStats {
  technique: string;
  tokensBefore: number;
  tokensAfter: number;
  saved: number;
  ratio: number;
}

export function compressionStats(technique: string, before: string, after: string): CompressionStats {
  const tokensBefore = estimateTokens(before);
  const tokensAfter = estimateTokens(after);
  return {
    technique,
    tokensBefore,
    tokensAfter,
    saved: tokensBefore - tokensAfter,
    ratio: tokensBefore === 0 ? 1 : tokensAfter / tokensBefore,
  };
}
