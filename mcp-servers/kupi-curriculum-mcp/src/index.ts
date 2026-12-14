#!/usr/bin/env node
/**
 * Entry point: kupi-curriculum-mcp
 *   npm run mcp:curriculum                      # stdio (Claude Desktop, Cursor, Claude Code)
 *   npm run mcp:curriculum -- --transport=http  # Streamable HTTP on :3101/mcp
 */
import { startMcpServer } from "../../shared/transport";
import { createCurriculumServer, CURRICULUM_SERVER_NAME } from "./server";

void startMcpServer(createCurriculumServer, { name: CURRICULUM_SERVER_NAME, defaultPort: 3101 });
