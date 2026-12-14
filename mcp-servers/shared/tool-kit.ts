import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { z } from "zod";
import { logEvent } from "../../src/lib/observability";
import { hasRole, TokenBucketRateLimiter, type McpPrincipal, type McpRole } from "./security";

/**
 * `registerSecureTool` — the one way Kupi MCP servers register tools.
 *
 * Gives every tool the same behaviour:
 *   1. RBAC check against the caller's role,
 *   2. per-client rate limiting,
 *   3. Zod input validation (done by the MCP SDK from `inputSchema`),
 *   4. a consistent response format: JSON text content + `structuredContent`
 *      `{ ok, data | error }`,
 *   5. structured logging of tool name, caller, latency and outcome
 *      (never the arguments, which may contain student text).
 */
export interface McpRequestContext {
  principal: McpPrincipal;
  rateLimiter: TokenBucketRateLimiter;
  serverName: string;
}

export class ToolError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ToolError";
  }
}

export function toolResult(payload: Record<string, unknown>, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
    ...(isError ? { isError: true } : {}),
  };
}

export interface SecureToolDef<S extends z.ZodObject> {
  name: string;
  title: string;
  description: string;
  input: S;
  requiredRole: McpRole;
  readOnly: boolean;
}

export function registerSecureTool<S extends z.ZodObject>(
  server: McpServer,
  ctx: McpRequestContext,
  def: SecureToolDef<S>,
  handler: (args: z.infer<S>, principal: McpPrincipal) => unknown | Promise<unknown>,
): void {
  const callback = async (args: z.infer<S>): Promise<CallToolResult> => {
    const started = Date.now();
    const log = (outcome: string) =>
      logEvent(outcome === "ok" ? "info" : "warn", "mcp.tool_call", {
        server: ctx.serverName,
        tool: def.name,
        client: ctx.principal.clientId,
        role: ctx.principal.role,
        outcome,
        latencyMs: Date.now() - started,
      });
    if (!hasRole(ctx.principal, def.requiredRole)) {
      log("forbidden");
      return toolResult({ ok: false, error: { code: "FORBIDDEN", message: `${def.name} requires role ${def.requiredRole}` } }, true);
    }
    if (!ctx.rateLimiter.take(ctx.principal.clientId)) {
      log("rate_limited");
      return toolResult({ ok: false, error: { code: "RATE_LIMITED", message: "Too many requests; retry shortly" } }, true);
    }
    try {
      const data = await handler(args, ctx.principal);
      log("ok");
      return toolResult({ ok: true, data });
    } catch (error) {
      const code = error instanceof ToolError ? error.code : "INTERNAL_ERROR";
      log(code);
      return toolResult({ ok: false, error: { code, message: error instanceof Error ? error.message : "Unknown error" } }, true);
    }
  };
  server.registerTool(
    def.name,
    {
      title: def.title,
      description: def.description,
      inputSchema: def.input,
      annotations: { title: def.title, readOnlyHint: def.readOnly, openWorldHint: false },
    },
    callback as never,
  );
}
