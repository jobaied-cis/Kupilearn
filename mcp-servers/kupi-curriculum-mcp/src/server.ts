import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getClass, NCTB_CATALOG } from "../../../src/lib/nctb/catalog";
import { CLASS6_MATH } from "../../../src/lib/nctb/math-book";
import { advancedRetrieve, naiveRetrieve } from "../../../src/lib/rag/rag-pipeline";
import { getCurriculumIndex, hybridSearch } from "../../../src/lib/rag/hybrid-search";
import { registerSecureTool, ToolError, type McpRequestContext } from "../../shared/tool-kit";

/**
 * kupi-curriculum-mcp — structured access to NCTB curriculum resources.
 *
 * Tools:
 *   list_subjects              subjects available for a class (6–10)
 *   get_chapters               chapters of a subject
 *   get_topics                 topics (objectives + key terms) of a chapter
 *   retrieve_learning_material RAG-grounded material for a topic/question with sources
 *   search_curriculum_content  hybrid (BM25 + vector + Graph RAG) search across the curriculum
 *
 * Transports: stdio and Streamable HTTP (see ../../shared/transport.ts).
 * All tools are read-only and available to the `student` role.
 */
export const CURRICULUM_SERVER_NAME = "kupi-curriculum-mcp";

const classLevel = z.number().int().min(6).max(10).describe("NCTB class level, 6–10");

function requireClass(level: number) {
  const cls = getClass(level);
  if (!cls) throw new ToolError("CLASS_NOT_FOUND", `No curriculum for class ${level}`);
  return cls;
}

function requireSubject(level: number, subjectId: string) {
  const subject = requireClass(level).subjects.find((s) => s.id === subjectId);
  if (!subject) throw new ToolError("SUBJECT_NOT_FOUND", `Unknown subject "${subjectId}" for class ${level}`);
  return subject;
}

export function createCurriculumServer(ctx: McpRequestContext): McpServer {
  const server = new McpServer({ name: CURRICULUM_SERVER_NAME, version: "1.0.0" });

  registerSecureTool(
    server,
    ctx,
    {
      name: "list_subjects",
      title: "List subjects",
      description: "List the NCTB subjects available for a class level, with chapter counts.",
      input: z.object({ classLevel }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ classLevel: level }) =>
      requireClass(level).subjects.map((s) => ({ id: s.id, title: s.title, titleBn: s.titleBn, chapterCount: s.chapters.length })),
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "get_chapters",
      title: "Get chapters",
      description: "Get the chapters of a subject for a class level. For Class 6 Mathematics, textbook page ranges are included.",
      input: z.object({ classLevel, subjectId: z.string().min(1).max(40) }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ classLevel: level, subjectId }) => {
      const subject = requireSubject(level, subjectId);
      return {
        subject: subject.title,
        chapters: subject.chapters.map((c) => ({ id: c.id, title: c.title, titleBn: c.titleBn, topicCount: c.topics.length })),
        textbookChapters:
          level === 6 && subjectId.endsWith("math")
            ? CLASS6_MATH.chapters.map((c) => ({ id: c.id, number: c.number, title: c.title, titleBn: c.titleBn, bookPages: [c.bookPage, c.endBookPage] }))
            : [],
      };
    },
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "get_topics",
      title: "Get topics",
      description: "Get the topics of a chapter with learning objectives and key terms.",
      input: z.object({ classLevel, subjectId: z.string().min(1).max(40), chapterId: z.string().min(1).max(60) }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ classLevel: level, subjectId, chapterId }) => {
      const chapter = requireSubject(level, subjectId).chapters.find((c) => c.id === chapterId);
      if (!chapter) throw new ToolError("CHAPTER_NOT_FOUND", `Unknown chapter "${chapterId}"`);
      return { chapter: chapter.title, topics: chapter.topics };
    },
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "retrieve_learning_material",
      title: "Retrieve learning material",
      description:
        "Retrieve curriculum-grounded learning material for a question or topic using the Kupi RAG pipeline. Returns passages with their curriculum path and source. Returns an empty list when the curriculum has nothing relevant.",
      input: z.object({
        query: z.string().min(2).max(500),
        classLevel: classLevel.optional(),
        mode: z.enum(["naive", "advanced"]).default("advanced"),
      }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ query, classLevel: level, mode }) => {
      const passages = mode === "naive" ? naiveRetrieve(query, { classLevel: level }) : advancedRetrieve(query, { classLevel: level });
      return { mode, found: passages.length > 0, passages };
    },
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "search_curriculum_content",
      title: "Search curriculum content",
      description: "Hybrid keyword + vector + knowledge-graph search across all NCTB topics. Optional class/subject filters.",
      input: z.object({
        query: z.string().min(2).max(300),
        classLevel: classLevel.optional(),
        subjectId: z.string().max(40).optional(),
        limit: z.number().int().min(1).max(20).default(8),
      }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ query, classLevel: level, subjectId, limit }) => ({
      indexSize: getCurriculumIndex().chunks.length,
      results: hybridSearch(query, { classLevel: level, subjectId, limit }).map((h) => ({
        id: h.chunk.id,
        path: h.chunk.path,
        text: h.chunk.text,
        score: Number(h.score.toFixed(5)),
        signals: h.signals,
      })),
    }),
  );

  server.registerResource(
    "curriculum-catalog",
    "kupi://curriculum/catalog",
    { title: "NCTB curriculum catalog", description: "Class → Subject → Chapter → Topic tree", mimeType: "application/json" },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(NCTB_CATALOG) }] }),
  );

  return server;
}
