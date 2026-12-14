import { embedText, EMBEDDING_DIM, EMBEDDING_MODEL } from "./embed";
import { isPlaceholderValue, postJson, type Env, type ProviderContext } from "../ai/providers/types";

/**
 * Embeddings and Indexing — pluggable semantic embedding providers.
 *
 * - local-hash (default): deterministic hashed TF vectors, identical to the
 *   Python ingestion (scripts/rag/ingest.py), zero network.
 * - openai: text-embedding-3-small (OPENAI_API_KEY).
 * - gemini: gemini-embedding-001 (GEMINI_API_KEY).
 * - ollama: nomic-embed-text served locally (OLLAMA_ENABLED=true).
 * - sentence-transformers: produced offline by `ingest.py --embedder sbert`.
 *
 * KUPI_EMBEDDINGS selects the provider; any failure falls back to local-hash
 * so retrieval never goes down because an embedding API is unreachable.
 */
export interface EmbeddingProvider {
  id: string;
  model: string;
  dimensions: number;
  embed(texts: string[], ctx: ProviderContext): Promise<number[][]>;
}

export const localHashEmbeddings: EmbeddingProvider = {
  id: "local-hash",
  model: EMBEDDING_MODEL,
  dimensions: EMBEDDING_DIM,
  async embed(texts) {
    return texts.map((t) => embedText(t));
  },
};

export const openAiEmbeddings: EmbeddingProvider = {
  id: "openai",
  model: "text-embedding-3-small",
  dimensions: 1536,
  async embed(texts, ctx) {
    const json = (await postJson(
      "openai-embeddings",
      {
        url: `${(ctx.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "")}/embeddings`,
        init: {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${ctx.env.OPENAI_API_KEY ?? ""}` },
          body: JSON.stringify({ model: "text-embedding-3-small", input: texts }),
        },
      },
      ctx,
    )) as { data: { embedding: number[] }[] };
    return json.data.map((d) => d.embedding);
  },
};

export const geminiEmbeddings: EmbeddingProvider = {
  id: "gemini",
  model: "gemini-embedding-001",
  dimensions: 768,
  async embed(texts, ctx) {
    const json = (await postJson(
      "gemini-embeddings",
      {
        url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents",
        init: {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": ctx.env.GEMINI_API_KEY ?? "" },
          body: JSON.stringify({
            requests: texts.map((text) => ({
              model: "models/gemini-embedding-001",
              content: { parts: [{ text }] },
              outputDimensionality: 768,
            })),
          }),
        },
      },
      ctx,
    )) as { embeddings: { values: number[] }[] };
    return json.embeddings.map((e) => e.values);
  },
};

export const ollamaEmbeddings: EmbeddingProvider = {
  id: "ollama",
  model: "nomic-embed-text",
  dimensions: 768,
  async embed(texts, ctx) {
    const json = (await postJson(
      "ollama-embeddings",
      {
        url: `${(ctx.env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/$/, "")}/api/embed`,
        init: {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: "nomic-embed-text", input: texts }),
        },
      },
      ctx,
    )) as { embeddings: number[][] };
    return json.embeddings;
  },
};

export function selectEmbeddingProvider(env: Env): EmbeddingProvider {
  switch (env.KUPI_EMBEDDINGS) {
    case "openai":
      return isPlaceholderValue(env.OPENAI_API_KEY) ? localHashEmbeddings : openAiEmbeddings;
    case "gemini":
      return isPlaceholderValue(env.GEMINI_API_KEY) ? localHashEmbeddings : geminiEmbeddings;
    case "ollama":
      return env.OLLAMA_ENABLED === "true" ? ollamaEmbeddings : localHashEmbeddings;
    default:
      return localHashEmbeddings;
  }
}

/** Embeds with the selected provider, falling back to local-hash on any error. */
export async function embedWithFallback(texts: string[], ctx: ProviderContext): Promise<{ provider: string; vectors: number[][] }> {
  const provider = selectEmbeddingProvider(ctx.env);
  try {
    return { provider: provider.id, vectors: await provider.embed(texts, ctx) };
  } catch {
    return { provider: localHashEmbeddings.id, vectors: await localHashEmbeddings.embed(texts, ctx) };
  }
}
