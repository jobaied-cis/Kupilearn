import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createCurriculumServer } from "../../../../../mcp-servers/kupi-curriculum-mcp/src/server";
import { createInteractiveServer } from "../../../../../mcp-servers/kupi-interactive-learning-mcp/src/server";
import { createProgressServer } from "../../../../../mcp-servers/kupi-student-progress-mcp/src/server";
import { authenticateBearer, TokenBucketRateLimiter } from "../../../../../mcp-servers/shared/security";
import type { McpRequestContext } from "../../../../../mcp-servers/shared/tool-kit";

/**
 * POST /api/mcp/{curriculum|student-progress|interactive-learning}
 *
 * Serves the TypeScript Kupi MCP servers over Streamable HTTP from the
 * deployed Next.js app (stateless mode, JSON responses), so remote MCP
 * clients can use them without running a separate process. Bearer auth via
 * KUPI_MCP_TOKENS; role-based access and rate limits apply per tool.
 */
const FACTORIES = {
  curriculum: createCurriculumServer,
  "student-progress": (ctx: McpRequestContext) => createProgressServer(ctx),
  "interactive-learning": (ctx: McpRequestContext) => createInteractiveServer(ctx),
} as const;

const limiter = new TokenBucketRateLimiter();

export async function POST(request: Request, ctx: RouteContext<"/api/mcp/[server]">): Promise<Response> {
  const { server: name } = await ctx.params;
  const factory = FACTORIES[name as keyof typeof FACTORIES];
  if (!factory) return Response.json({ error: "UNKNOWN_MCP_SERVER", available: Object.keys(FACTORIES) }, { status: 404 });
  const principal = authenticateBearer(request.headers.get("authorization") ?? undefined);
  if (!principal) return Response.json({ jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized" }, id: null }, { status: 401 });
  const server = factory({ principal, rateLimiter: limiter, serverName: `kupi-${name}-mcp` });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export async function GET(): Promise<Response> {
  return Response.json({ jsonrpc: "2.0", error: { code: -32000, message: "Stateless MCP endpoint: use POST" }, id: null }, { status: 405 });
}
