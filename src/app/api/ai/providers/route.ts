import { connection } from "next/server";
import { LOCAL_MODELS } from "@/lib/ai/providers/local-models";
import { TASK_ROUTES } from "@/lib/ai/providers/model-router";
import { describeProviders } from "@/lib/ai/providers/registry";

/** GET /api/ai/providers — every LLM provider/runtime, whether it is configured (no secrets), task routes and local models. */
export async function GET(): Promise<Response> {
  await connection();
  return Response.json({ providers: describeProviders(process.env), taskRoutes: TASK_ROUTES, localModels: LOCAL_MODELS });
}
