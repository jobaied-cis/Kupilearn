#!/usr/bin/env node
/**
 * Entry point: kupi-student-progress-mcp
 *   npm run mcp:progress                      # stdio
 *   npm run mcp:progress -- --transport=http  # Streamable HTTP on :3104/mcp
 */
import { startMcpServer } from "../../shared/transport";
import { createProgressServer, PROGRESS_SERVER_NAME } from "./server";

void startMcpServer((ctx) => createProgressServer(ctx), { name: PROGRESS_SERVER_NAME, defaultPort: 3104 });
