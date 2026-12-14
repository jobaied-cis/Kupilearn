import type { CurriculumChunk } from "./chunking";

/**
 * Contextual RAG (Anthropic-style "contextual retrieval").
 *
 * Before a chunk is embedded or keyword-indexed, a short context header that
 * situates it within its document is prepended: class, subject, chapter,
 * topic and the chapter's neighbouring topics. A chunk like "Solve by
 * balancing both sides" becomes findable for "Class 6 algebra equations"
 * even though those words are not in the chunk itself. The LLM-generated
 * variant (`buildContextPrompt`) asks a model to write the header from the
 * full chapter; the deterministic variant is used offline and in tests.
 */
export interface ContextualizedChunk extends CurriculumChunk {
  context: string;
  /** Context + original text: what gets embedded and BM25-indexed. */
  contextualText: string;
}

export function deterministicContext(chunk: CurriculumChunk, siblings: CurriculumChunk[]): string {
  const neighbours = siblings
    .filter((s) => s.chapterId === chunk.chapterId && s.id !== chunk.id)
    .map((s) => s.topic)
    .slice(0, 4);
  const related = neighbours.length ? ` Related topics in this chapter: ${neighbours.join("; ")}.` : "";
  return `This passage is from Class ${chunk.classLevel} ${chunk.subject}, chapter "${chunk.chapter}", topic "${chunk.topic}".${related}`;
}

export function contextualizeChunks(chunks: CurriculumChunk[]): ContextualizedChunk[] {
  return chunks.map((chunk) => {
    const context = deterministicContext(chunk, chunks);
    return { ...chunk, context, contextualText: `${context}\n${chunk.text}` };
  });
}

/** Prompt for LLM-written chunk context (used by the offline ingestion job when a provider is configured). */
export function buildContextPrompt(wholeChapter: string, chunkText: string): string {
  return [
    "<chapter>",
    wholeChapter,
    "</chapter>",
    "Here is a chunk from the chapter:",
    "<chunk>",
    chunkText,
    "</chunk>",
    "Write 1-2 sentences situating this chunk within the chapter to improve search retrieval. Answer only with the context.",
  ].join("\n");
}
