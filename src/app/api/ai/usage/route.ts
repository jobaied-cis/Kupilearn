import { connection } from "next/server";
import { lineage, usageLedger } from "@/lib/observability";

/** GET /api/ai/usage — AI usage monitoring: tokens, cache hits, cost and latency per provider, plus recent answer lineage. */
export async function GET(): Promise<Response> {
  await connection();
  return Response.json({ usage: usageLedger.summary(), lineage: lineage.recent(20) });
}
