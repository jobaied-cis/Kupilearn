import { connection } from "next/server";
import { getSystemStatus } from "@/lib/platform/system-status";

/** GET /api/system/status — live system dashboard data used by /docs. */
export async function GET(): Promise<Response> {
  await connection();
  return Response.json(getSystemStatus());
}
