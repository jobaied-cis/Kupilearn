import { z } from "zod";
import { runTutorWorkflow } from "@/lib/agents/orchestrator";
import { parseBody, rateLimited } from "@/lib/http/route-helpers";

/**
 * POST /api/agents/tutor — multi-agent tutoring workflow.
 * The planner classifies intent, then curriculum/tutor/assessment/progress
 * agents run in order; the response includes the full plan and step trace.
 */
const Body = z.object({
  message: z.string().min(2).max(1000),
  classLevel: z.number().int().min(6).max(10),
  studentId: z.string().regex(/^[A-Za-z0-9_-]{3,64}$/).optional(),
});

export async function POST(request: Request): Promise<Response> {
  if (rateLimited(request, "agents", 15)) return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  const body = await parseBody(request, Body);
  if (!body.ok) return body.response;
  return Response.json(await runTutorWorkflow(body.data));
}
