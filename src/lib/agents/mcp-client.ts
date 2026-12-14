import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

/**
 * Kupi MCP Client Hub — the "Custom MCP-Enabled AI Agents" host.
 *
 * Connects Kupi's own agents to the five Kupi MCP servers (and any other MCP
 * server) over either transport:
 *   - stdio: spawns the server as a child process (local dev / desktop)
 *   - Streamable HTTP: connects to a deployed server URL with a Bearer token
 * Tools from all servers are exposed under qualified names
 * ("kupi-curriculum-mcp.search_curriculum_content") so an agent can plan
 * across services through one standard interface.
 */
export interface McpServerEndpoint {
  name: string;
  /** stdio launch command (used when `url` is not set). */
  command?: string;
  args?: string[];
  /** Streamable HTTP endpoint, e.g. https://mcp.kupi.app/curriculum/mcp */
  url?: string;
  bearerToken?: string;
}

/** Default endpoints for the five Kupi servers; KUPI_MCP_<NAME>_URL switches a server to HTTP. */
export function kupiServerEndpoints(env: NodeJS.ProcessEnv = process.env): McpServerEndpoint[] {
  const python = env.KUPI_PYTHON ?? "python";
  const defs: [string, string, string[]][] = [
    ["kupi-curriculum-mcp", "npx", ["tsx", "mcp-servers/kupi-curriculum-mcp/src/index.ts"]],
    ["kupi-learning-session-mcp", python, ["mcp-servers/kupi-learning-session-mcp/server.py"]],
    ["kupi-assessment-mcp", python, ["mcp-servers/kupi-assessment-mcp/server.py"]],
    ["kupi-student-progress-mcp", "npx", ["tsx", "mcp-servers/kupi-student-progress-mcp/src/index.ts"]],
    ["kupi-interactive-learning-mcp", "npx", ["tsx", "mcp-servers/kupi-interactive-learning-mcp/src/index.ts"]],
  ];
  return defs.map(([name, command, args]) => {
    const key = name.replace(/^kupi-|-mcp$/g, "").replace(/-/g, "_").toUpperCase();
    const url = env[`KUPI_MCP_${key}_URL`];
    return url ? { name, url, bearerToken: env.KUPI_MCP_CLIENT_TOKEN } : { name, command, args };
  });
}

export function createTransport(endpoint: McpServerEndpoint): Transport {
  if (endpoint.url) {
    return new StreamableHTTPClientTransport(new URL(endpoint.url), {
      requestInit: endpoint.bearerToken ? { headers: { authorization: `Bearer ${endpoint.bearerToken}` } } : undefined,
    });
  }
  if (!endpoint.command) throw new Error(`MCP endpoint ${endpoint.name} needs a url or command`);
  return new StdioClientTransport({ command: endpoint.command, args: endpoint.args ?? [], stderr: "pipe" });
}

export interface QualifiedTool {
  qualifiedName: string;
  server: string;
  name: string;
  description: string;
  inputSchema: unknown;
}

/**
 * Normalises tool results across MCP SDKs: prefers `structuredContent`; otherwise
 * parses a single JSON text block (e.g. the Python SDK v2 returning a dict as text);
 * otherwise returns the raw content blocks.
 */
export function normalizeToolResult(res: { structuredContent?: unknown; content?: unknown; toolResult?: unknown }): unknown {
  if ("toolResult" in res && res.toolResult !== undefined) return res.toolResult;
  if (res.structuredContent !== undefined) return res.structuredContent;
  const blocks = Array.isArray(res.content) ? (res.content as { type: string; text?: string }[]) : [];
  if (blocks.length === 1 && blocks[0]?.type === "text" && blocks[0].text) {
    try {
      return JSON.parse(blocks[0].text);
    } catch {
      return blocks[0].text;
    }
  }
  return res.content;
}

export class McpClientHub {
  private readonly clients = new Map<string, Client>();

  constructor(private readonly transportFactory: (e: McpServerEndpoint) => Transport = createTransport) {}

  async connect(endpoints: McpServerEndpoint[]): Promise<{ connected: string[]; failed: { name: string; error: string }[] }> {
    const connected: string[] = [];
    const failed: { name: string; error: string }[] = [];
    await Promise.all(
      endpoints.map(async (endpoint) => {
        try {
          const client = new Client({ name: "kupi-agent-host", version: "1.0.0" });
          await client.connect(this.transportFactory(endpoint));
          this.clients.set(endpoint.name, client);
          connected.push(endpoint.name);
        } catch (error) {
          failed.push({ name: endpoint.name, error: error instanceof Error ? error.message : String(error) });
        }
      }),
    );
    return { connected, failed };
  }

  /** Registers an already-connected client (in-process servers, tests). */
  attach(name: string, client: Client): void {
    this.clients.set(name, client);
  }

  async listTools(): Promise<QualifiedTool[]> {
    const all: QualifiedTool[] = [];
    for (const [server, client] of this.clients) {
      const { tools } = await client.listTools();
      for (const t of tools) {
        all.push({ qualifiedName: `${server}.${t.name}`, server, name: t.name, description: t.description ?? "", inputSchema: t.inputSchema });
      }
    }
    return all;
  }

  async callTool(qualifiedName: string, args: Record<string, unknown>): Promise<unknown> {
    const dot = qualifiedName.indexOf(".");
    const server = qualifiedName.slice(0, dot);
    const tool = qualifiedName.slice(dot + 1);
    const client = this.clients.get(server);
    if (!client) throw new Error(`MCP server not connected: ${server}`);
    const res = await client.callTool({ name: tool, arguments: args });
    return normalizeToolResult(res);
  }

  async close(): Promise<void> {
    await Promise.all([...this.clients.values()].map((c) => c.close()));
    this.clients.clear();
  }
}
