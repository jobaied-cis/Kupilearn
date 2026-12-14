#!/usr/bin/env node
/**
 * Publish a local Kupi service to the internet for demos, webhook testing
 * (n8n / Zapier → /api/webhooks/automation), OAuth callbacks, or remote MCP
 * clients (Streamable HTTP MCP servers).
 *
 *   npm run tunnel -- --tool=cloudflared --port=3000
 *   npm run tunnel -- --tool=ngrok --port=3101          # expose kupi-curriculum-mcp
 *
 * Tools: ngrok | cloudflared | tailscale | localtunnel | pagekite | codespaces
 * Security posture: dev-only. MCP endpoints still require Bearer tokens
 * (KUPI_MCP_TOKENS) and webhooks require HMAC signatures (KUPI_WEBHOOK_SECRET).
 * Never tunnel with those secrets unset.
 */
import { spawn } from "node:child_process";

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d;
const tool = arg("tool", "cloudflared");
const port = arg("port", "3000");

export const TUNNELS = {
  ngrok: ["ngrok", ["http", port, "--log", "stdout"]],
  cloudflared: ["cloudflared", ["tunnel", "--url", `http://localhost:${port}`]],
  tailscale: ["tailscale", ["funnel", port]],
  localtunnel: ["npx", ["-y", "localtunnel", "--port", port]],
  pagekite: ["pagekite.py", [port, `${process.env.PAGEKITE_NAME ?? "kupi"}.pagekite.me`]],
  codespaces: ["gh", ["codespace", "ports", "visibility", `${port}:public`]],
};

if (!TUNNELS[tool]) {
  console.error(`Unknown tool "${tool}". Use one of: ${Object.keys(TUNNELS).join(", ")}`);
  process.exit(2);
}
if (!process.env.KUPI_MCP_TOKENS && ["3101", "3102", "3103", "3104", "3105"].includes(port)) {
  console.error("Refusing to expose an MCP server without KUPI_MCP_TOKENS set.");
  process.exit(1);
}
const [cmd, args] = TUNNELS[tool];
console.log(`> ${cmd} ${args.join(" ")}`);
const child = spawn(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
