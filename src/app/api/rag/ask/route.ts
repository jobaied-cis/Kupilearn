import { z } from "zod";
import { parseBody, rateLimited } from "@/lib/http/route-helpers";
import { askKupi } from "@/lib/rag/rag-pipeline";

/**
 * POST /api/rag/ask — Kupi RAG workflow (retrieval-augmented tutoring).
 * Body: { question, classLevel?, subjectId?, mode?: "naive" | "advanced" }
 * Returns the grounded answer, curriculum sources (with hybrid-search
 * signals), which LLM answered, token-optimization stats and guardrail flags.
 */
const Body = z.object({
  question: z.string().min(2).max(1000),
  classLevel: z.number().int().min(6).max(10).optional(),
  subjectId: z.string().max(40).optional(),
  mode: z.enum(["naive", "advanced"]).default("advanced"),
});

export async function POST(request: Request): Promise<Response> {
  if (rateLimited(request, "rag", 20)) return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  const body = await parseBody(request, Body);
  if (!body.ok) return body.response;
  return Response.json(await askKupi(body.data));
}
