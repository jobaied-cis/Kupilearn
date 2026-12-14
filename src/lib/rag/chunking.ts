import { embedText, embeddingCosine } from "./embed";
import { NCTB_CATALOG } from "../nctb/catalog";
import { CLASS6_MATH } from "../nctb/math-book";

/**
 * Chunking Strategy (RAG feature: "Variable / Semantic Chunking").
 *
 * 1. Hierarchical (structure-aware) chunking — curriculum content is split
 *    along Class → Subject → Chapter → Topic → Subtopic boundaries, and every
 *    chunk carries that path as metadata, so retrieval never mixes chapters
 *    and the system never has to process whole books.
 * 2. Semantic (variable-size) chunking — long free text (uploaded PDFs,
 *    teacher notes) is split where the embedding similarity between adjacent
 *    sentences drops, producing variable-length chunks that each cover one
 *    idea, bounded by min/max sizes.
 */
export interface CurriculumChunk {
  id: string;
  classLevel: number;
  subjectId: string;
  subject: string;
  chapterId: string;
  chapter: string;
  topicId: string;
  topic: string;
  subtopic?: string;
  /** Hierarchy path, e.g. "Class 6 > Mathematics > Algebra > Equations". */
  path: string;
  text: string;
  keyTerms: string[];
  source: string;
}

/** Hierarchical chunks for every topic in the NCTB catalog (classes 6–10) plus the transcribed Class 6 Math book. */
export function buildCurriculumChunks(): CurriculumChunk[] {
  const chunks: CurriculumChunk[] = [];
  for (const cls of NCTB_CATALOG) {
    for (const subject of cls.subjects) {
      for (const chapter of subject.chapters) {
        for (const topic of chapter.topics) {
          chunks.push({
            id: topic.id,
            classLevel: cls.classLevel,
            subjectId: subject.id,
            subject: subject.title,
            chapterId: chapter.id,
            chapter: chapter.title,
            topicId: topic.id,
            topic: topic.title,
            path: `Class ${cls.classLevel} > ${subject.title} > ${chapter.title} > ${topic.title}`,
            text: `${topic.title} (${topic.titleBn}). Learning objective: ${topic.objective} Key terms: ${topic.keyTerms.join(", ")}.`,
            keyTerms: topic.keyTerms,
            source: "Kupi NCTB-aligned catalog (topic objectives)",
          });
        }
      }
    }
  }
  for (const ch of CLASS6_MATH.chapters) {
    ch.objectives.forEach((objective, i) =>
      chunks.push({
        id: `${ch.id}-objective-${i + 1}`,
        classLevel: 6,
        subjectId: "math",
        subject: "Mathematics",
        chapterId: ch.id,
        chapter: ch.title,
        topicId: `${ch.id}-objectives`,
        topic: `${ch.title} objectives`,
        path: `Class 6 > Mathematics > ${ch.title} > Objectives`,
        text: `Chapter ${ch.number} ${ch.title}: students will be able to ${objective}`,
        keyTerms: [],
        source: ch.source,
      }),
    );
    for (const s of ch.subtopics) {
      chunks.push({
        id: s.id,
        classLevel: 6,
        subjectId: "math",
        subject: "Mathematics",
        chapterId: ch.id,
        chapter: ch.title,
        topicId: s.id,
        topic: s.title,
        subtopic: s.title,
        path: `Class 6 > Mathematics > ${ch.title} > ${s.title}`,
        text: `Subtopic ${s.title} of chapter ${ch.title}, textbook page ${s.bookPage}.`,
        keyTerms: [],
        source: ch.source,
      });
    }
  }
  return chunks;
}

/** Semantic / variable-size chunking for free text. */
export function semanticChunk(
  text: string,
  opts: { breakpointSimilarity?: number; minChars?: number; maxChars?: number } = {},
): string[] {
  const breakpoint = opts.breakpointSimilarity ?? 0.2;
  const minChars = opts.minChars ?? 120;
  const maxChars = opts.maxChars ?? 1200;
  const sentences = text
    .split(/(?<=[.!?।])\s+|\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return [];
  const vectors = sentences.map((s) => embedText(s));
  const chunks: string[] = [];
  let current = sentences[0] as string;
  for (let i = 1; i < sentences.length; i += 1) {
    const sentence = sentences[i] as string;
    const similarity = embeddingCosine(vectors[i - 1] as number[], vectors[i] as number[]);
    const topicShift = similarity < breakpoint && current.length >= minChars;
    if (topicShift || current.length + sentence.length + 1 > maxChars) {
      chunks.push(current);
      current = sentence;
    } else {
      current += ` ${sentence}`;
    }
  }
  chunks.push(current);
  return chunks;
}
