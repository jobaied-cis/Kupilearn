import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Shared security layer for every Kupi MCP server (TypeScript side; the
 * Python servers mirror it in mcp-servers/python_shared/security.py).
 *
 *  - Authentication: Bearer tokens from KUPI_MCP_TOKENS
 *    ("token1:teacher,token2:student,token3:admin"), compared in constant time.
 *    Over stdio the trusted local host process supplies KUPI_MCP_ROLE.
 *  - Role-based access control: every tool declares the minimum role it needs
 *    (student < teacher < admin); write tools require teacher or above unless
 *    they only touch the caller's own learning session.
 *  - Rate limiting: token bucket per client id.
 */
export type McpRole = "student" | "teacher" | "admin";

const RANK: Record<McpRole, number> = { student: 1, teacher: 2, admin: 3 };

export interface McpPrincipal {
  clientId: string;
  role: McpRole;
}

export function hasRole(principal: McpPrincipal, required: McpRole): boolean {
  return RANK[principal.role] >= RANK[required];
}

function parseTokens(spec: string | undefined): { token: string; role: McpRole }[] {
  return (spec ?? "")
    .split(",")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const idx = pair.lastIndexOf(":");
      const role = pair.slice(idx + 1) as McpRole;
      return { token: pair.slice(0, idx), role: role in RANK ? role : "student" };
    })
    .filter((t) => t.token.length >= 16);
}

const digest = (s: string) => createHash("sha256").update(s).digest();

type EnvLike = Record<string, string | undefined>;

/** Resolves an HTTP Authorization header to a principal, or null when unauthenticated. */
export function authenticateBearer(header: string | undefined, env: EnvLike = process.env): McpPrincipal | null {
  const match = /^Bearer\s+(.+)$/i.exec(header ?? "");
  if (!match) return null;
  const presented = digest(match[1]!.trim());
  for (const { token, role } of parseTokens(env.KUPI_MCP_TOKENS)) {
    if (timingSafeEqual(presented, digest(token))) {
      return { clientId: `token:${digest(token).toString("hex").slice(0, 12)}`, role };
    }
  }
  return null;
}

/** Principal for the stdio transport: the local host (Claude Desktop, Cursor, Kupi agents) is trusted. */
export function stdioPrincipal(env: EnvLike = process.env): McpPrincipal {
  const role = (env.KUPI_MCP_ROLE ?? "teacher") as McpRole;
  return { clientId: "stdio", role: role in RANK ? role : "student" };
}

export class TokenBucketRateLimiter {
  private readonly buckets = new Map<string, { tokens: number; updated: number }>();

  constructor(
    private readonly capacity = Number(process.env.KUPI_MCP_RATE_LIMIT ?? 60),
    private readonly refillPerSecond = Number(process.env.KUPI_MCP_RATE_LIMIT ?? 60) / 60,
    private readonly now: () => number = Date.now,
  ) {}

  /** Returns true if the call is allowed and consumes one token. */
  take(clientId: string): boolean {
    const t = this.now();
    const bucket = this.buckets.get(clientId) ?? { tokens: this.capacity, updated: t };
    bucket.tokens = Math.min(this.capacity, bucket.tokens + ((t - bucket.updated) / 1000) * this.refillPerSecond);
    bucket.updated = t;
    const allowed = bucket.tokens >= 1;
    if (allowed) bucket.tokens -= 1;
    this.buckets.set(clientId, bucket);
    return allowed;
  }
}
