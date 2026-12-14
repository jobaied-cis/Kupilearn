#!/usr/bin/env node
/**
 * Entry point: kupi-interactive-learning-mcp
 *   npm run mcp:interactive                      # stdio
 *   npm run mcp:interactive -- --transport=http  # Streamable HTTP on :3105/mcp
 */
import { startMcpServer } from "../../shared/transport";
import { createInteractiveServer, INTERACTIVE_SERVER_NAME } from "./server";

void startMcpServer((ctx) => createInteractiveServer(ctx), { name: INTERACTIVE_SERVER_NAME, defaultPort: 3105 });
