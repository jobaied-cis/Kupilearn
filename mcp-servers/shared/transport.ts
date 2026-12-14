import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { logEvent } from "../../src/lib/observability";
import { authenticateBearer, stdioPrincipal, TokenBucketRateLimiter, type McpPrincipal } from "./security";
import type { McpRequestContext } from "./tool-kit";

/**
 * Transport bootstrap shared by the TypeScript MCP servers.
 *
 *   stdio            — for local MCP hosts (Claude Desktop, Cursor, Claude Code,
 *                      Kupi's own agents spawning the server as a child process).
 *   Streamable HTTP  — for remote/multi-client use: POST /mcp, stateless mode
 *                      (a fresh server + transport per request), Bearer auth,
 *                      rate limiting, GET /health for monitoring.
 *
 * Select with `--transport=stdio|http` or MCP_TRANSPORT; port via `--port` or PORT.
 */
export type ServerFactory = (ctx: McpRequestContext) => McpServer;

export interface StartOptions {
  name: string;
  defaultPort: number;
  argv?: string[];
  env?: NodeJS.ProcessEnv;
}

export function resolveTransport(argv: string[], env: Record<string, string | undefined>): { transport: "stdio" | "http"; port: number | null } {
  const arg = (k: string) => argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
  const transport = (arg("transport") ?? env.MCP_TRANSPORT ?? "stdio") === "http" ? "http" : "stdio";
  const port = Number(arg("port") ?? env.PORT ?? "") || null;
  return { transport, port };
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 1_000_000) throw new Error("Request body too large");
    chunks.push(chunk as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : undefined;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
}

export async function startMcpServer(factory: ServerFactory, opts: StartOptions): Promise<void> {
  const env = opts.env ?? process.env;
  process.env.KUPI_LOG_TO_STDERR = "true";
  const { transport, port } = resolveTransport(opts.argv ?? process.argv.slice(2), env);
  const rateLimiter = new TokenBucketRateLimiter();

  if (transport === "stdio") {
    const server = factory({ principal: stdioPrincipal(env), rateLimiter, serverName: opts.name });
    await server.connect(new StdioServerTransport());
    logEvent("info", "mcp.started", { server: opts.name, transport: "stdio" });
    return;
  }

  const listenPort = port ?? opts.defaultPort;
  const http = createHttpServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/health") return sendJson(res, 200, { server: opts.name, status: "ok", transport: "streamable-http" });
    if (url.pathname !== "/mcp") return sendJson(res, 404, { error: "NOT_FOUND" });
    if (req.method !== "POST") return sendJson(res, 405, { jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed (stateless server: POST only)" }, id: null });

    const principal: McpPrincipal | null = authenticateBearer(req.headers.authorization, env);
    if (!principal) return sendJson(res, 401, { jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized" }, id: null });

    try {
      const body = await readJson(req);
      const server = factory({ principal, rateLimiter, serverName: opts.name });
      const httpTransport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => {
        void httpTransport.close();
        void server.close();
      });
      await server.connect(httpTransport);
      await httpTransport.handleRequest(req, res, body);
    } catch (error) {
      logEvent("error", "mcp.http_error", { server: opts.name, message: error instanceof Error ? error.message : String(error) });
      if (!res.headersSent) sendJson(res, 400, { jsonrpc: "2.0", error: { code: -32700, message: "Invalid request" }, id: null });
    }
  });
  http.listen(listenPort, () => logEvent("info", "mcp.started", { server: opts.name, transport: "streamable-http", port: listenPort }));
}
