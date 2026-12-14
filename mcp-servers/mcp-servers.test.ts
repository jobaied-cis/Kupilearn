import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it } from "vitest";
import { createCurriculumServer } from "./kupi-curriculum-mcp/src/server";
import { ActivityRepository } from "./kupi-interactive-learning-mcp/src/activities";
import { createInteractiveServer } from "./kupi-interactive-learning-mcp/src/server";
import { ProgressRepository } from "./kupi-student-progress-mcp/src/progress-model";
import { createProgressServer } from "./kupi-student-progress-mcp/src/server";
import { JsonStore } from "./shared/json-store";
import { authenticateBearer, TokenBucketRateLimiter, type McpRole } from "./shared/security";
import type { McpRequestContext } from "./shared/tool-kit";
import { resolveTransport } from "./shared/transport";

process.env.KUPI_LOG_SILENT = "true";

function ctx(role: McpRole = "teacher", limiter = new TokenBucketRateLimiter(1000, 1000)): McpRequestContext {
  return { principal: { clientId: `test-${role}`, role }, rateLimiter: limiter, serverName: "test" };
}

async function connect(server: McpServer) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "kupi-test-client", version: "1.0.0" });
  await client.connect(clientSide);
  return client;
}

// Tool payloads are dynamic JSON; tests assert on their shape.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ToolPayload = { ok: boolean; data?: any; error?: { code: string } };
async function call(client: Client, name: string, args: Record<string, unknown>): Promise<ToolPayload> {
  const res = await client.callTool({ name, arguments: args });
  return res.structuredContent as ToolPayload;
}

describe("kupi-curriculum-mcp", () => {
  it("exposes the five curriculum tools", async () => {
    const client = await connect(createCurriculumServer(ctx("student")));
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual(["get_chapters", "get_topics", "list_subjects", "retrieve_learning_material", "search_curriculum_content"]);
  });

  it("navigates subjects → chapters → topics and retrieves grounded material", async () => {
    const client = await connect(createCurriculumServer(ctx("student")));
    const subjects = await call(client, "list_subjects", { classLevel: 6 });
    expect(subjects.data.map((s: { id: string }) => s.id)).toContain("c6-math");
    const chapters = await call(client, "get_chapters", { classLevel: 6, subjectId: "c6-math" });
    expect(chapters.data.textbookChapters.length).toBe(8);
    const topics = await call(client, "get_topics", { classLevel: 6, subjectId: "c6-math", chapterId: chapters.data.chapters[0].id });
    expect(topics.data.topics.length).toBeGreaterThan(0);
    const material = await call(client, "retrieve_learning_material", { query: "LCM and HCF of numbers", classLevel: 6 });
    expect(material.data.found).toBe(true);
    const search = await call(client, "search_curriculum_content", { query: "photosynthesis chlorophyll" });
    expect(search.data.results[0].path).toMatch(/Science/);
  });

  it("returns a structured error for unknown subjects", async () => {
    const client = await connect(createCurriculumServer(ctx("student")));
    const res = await call(client, "get_chapters", { classLevel: 6, subjectId: "astrology" });
    expect(res).toMatchObject({ ok: false, error: { code: "SUBJECT_NOT_FOUND" } });
  });
});

describe("kupi-student-progress-mcp", () => {
  it("records activities, summarises performance and recommends next steps", async () => {
    const repo = new ProgressRepository(new JsonStore("progress-test", { memory: true }));
    const client = await connect(createProgressServer(ctx("teacher"), repo));
    for (const [topicId, score] of [["c6-math-factors", 0.95], ["c6-math-fractions", 0.3], ["c6-math-factors", 0.9]] as const) {
      await call(client, "record_completed_activity", { studentId: "stu_001", activityId: `a-${topicId}-${score}`, kind: "practice", topicId, score, durationSec: 300 });
    }
    await call(client, "update_learning_milestone", { studentId: "stu_001", milestoneId: "m1", title: "Master LCM", topicId: "c6-math-factors", status: "achieved" });
    const summary = await call(client, "retrieve_performance_summary", { studentId: "stu_001" });
    expect(summary.data.activitiesCompleted).toBe(3);
    expect(summary.data.milestonesAchieved).toBe(1);
    expect(summary.data.needsAttention[0].topicId).toBe("c6-math-fractions");
    const recs = await call(client, "get_learning_recommendations", { studentId: "stu_001" });
    expect(recs.data[0]).toMatchObject({ topicId: "c6-math-fractions", action: "review" });
    const done = await call(client, "get_completed_activities", { studentId: "stu_001", topicId: "c6-math-factors" });
    expect(done.data).toHaveLength(2);
    const progress = await call(client, "get_student_progress", { studentId: "stu_001" });
    expect(progress.data.mastery["c6-math-factors"]).toBeGreaterThan(0.9);
  });

  it("enforces role-based access control on write tools", async () => {
    const repo = new ProgressRepository(new JsonStore("progress-rbac", { memory: true }));
    const client = await connect(createProgressServer(ctx("student"), repo));
    const res = await call(client, "update_learning_milestone", { studentId: "stu_002", milestoneId: "m1", title: "x", status: "achieved" });
    expect(res).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });

  it("rate-limits callers", async () => {
    const repo = new ProgressRepository(new JsonStore("progress-rl", { memory: true }));
    const client = await connect(createProgressServer(ctx("student", new TokenBucketRateLimiter(2, 0)), repo));
    await call(client, "get_student_progress", { studentId: "stu_003" });
    await call(client, "get_student_progress", { studentId: "stu_003" });
    const third = await call(client, "get_student_progress", { studentId: "stu_003" });
    expect(third.error?.code).toBe("RATE_LIMITED");
  });
});

describe("kupi-interactive-learning-mcp", () => {
  it("creates, delivers (without answers) and grades an exercise", async () => {
    const repo = new ActivityRepository(true);
    const client = await connect(createInteractiveServer(ctx("student"), repo));
    const list = await call(client, "list_learning_activities", { classLevel: 6, subjectId: "c6-math" });
    expect(list.data.length).toBeGreaterThan(0);
    const created = await call(client, "create_interactive_exercise", { classLevel: 6, topicId: "c6-math-equations", type: "number_puzzle", seed: "s1" });
    expect(created.data.items[0].answer).toBeUndefined();
    const details = await call(client, "get_activity_details", { exerciseId: created.data.id });
    expect(details.data.items).toHaveLength(4);
    const key = repo.exercises.get(created.data.id)!;
    const responses = Object.fromEntries(key.items.map((it, i) => [it.id, i === 0 ? "wrong" : it.answer]));
    const graded = await call(client, "submit_activity_response", { exerciseId: created.data.id, studentId: "stu_010", responses });
    expect(graded.data).toMatchObject({ correct: 3, total: 4, score: 0.75 });
    const results = await call(client, "get_activity_results", { studentId: "stu_010" });
    expect(results.data.count).toBe(1);
  });
});

describe("shared MCP security & transport", () => {
  it("authenticates bearer tokens and maps roles", () => {
    const env = { KUPI_MCP_TOKENS: "teacher-token-0123456789:teacher,student-token-0123456789:student" };
    expect(authenticateBearer("Bearer teacher-token-0123456789", env)?.role).toBe("teacher");
    expect(authenticateBearer("Bearer wrong-token-000000000", env)).toBeNull();
    expect(authenticateBearer(undefined, env)).toBeNull();
  });

  it("selects stdio or streamable HTTP transport", () => {
    expect(resolveTransport([], {}).transport).toBe("stdio");
    expect(resolveTransport(["--transport=http", "--port=4000"], {})).toEqual({ transport: "http", port: 4000 });
    expect(resolveTransport([], { MCP_TRANSPORT: "http" }).transport).toBe("http");
  });
});
