/**
 * MCP smoke test — Kupi's custom MCP-enabled agent host in action.
 *
 * Spawns all five Kupi MCP servers over stdio (exactly as Claude Desktop /
 * Cursor do), lists their tools through McpClientHub, and runs one realistic
 * cross-server learning flow:
 *   curriculum search → learning session → practice → assessment feedback →
 *   progress update → recommendations.
 *
 *   npm run mcp:smoke            (needs `pip install -r mcp-servers/requirements.txt`)
 */
import { McpClientHub, kupiServerEndpoints } from "../../src/lib/agents/mcp-client";

// Tool payloads are dynamic JSON from five different servers.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Envelope = { ok: boolean; data?: any; error?: { code: string; message: string } };

async function main() {
  process.env.KUPI_LOG_SILENT = "true";
  const hub = new McpClientHub();
  const { connected, failed } = await hub.connect(kupiServerEndpoints());
  console.log("connected:", connected.sort().join(", "));
  if (failed.length) console.log("failed:", failed);

  const tools = await hub.listTools();
  console.log(`\n${tools.length} tools available:`);
  for (const t of tools) console.log(`  - ${t.qualifiedName}`);

  const call = async (name: string, args: Record<string, unknown>) => {
    const res = (await hub.callTool(name, args)) as Envelope;
    console.log(`\n> ${name} ${res.ok ? "ok" : `ERROR ${res.error?.code}`}`);
    return res.data;
  };

  if (connected.includes("kupi-curriculum-mcp")) {
    const search = await call("kupi-curriculum-mcp.search_curriculum_content", { query: "solve simple equations", classLevel: 6, limit: 2 });
    console.log("  top result:", search?.results?.[0]?.path);
  }
  if (connected.includes("kupi-learning-session-mcp")) {
    const s = await call("kupi-learning-session-mcp.create_learning_session", { student_id: "smoke_student", class_level: 6, topic_id: "c6-math-equations", goal: "Solve x + a = b" });
    await call("kupi-learning-session-mcp.update_session_progress", { session_id: s.session.id, progress: 0.5, step: "balance both sides", note: "Understood balancing" });
    await call("kupi-learning-session-mcp.end_learning_session", { session_id: s.session.id });
  }
  if (connected.includes("kupi-assessment-mcp")) {
    const practice = await call("kupi-assessment-mcp.create_practice_activity", { student_id: "smoke_student", class_level: 6, topic_id: "c6-math-equations", count: 2 });
    await call("kupi-assessment-mcp.submit_student_answer", { assessment_id: practice.assessment_id, question_id: "q1", student_id: "smoke_student", answer: "7" });
    const fb = await call("kupi-assessment-mcp.get_assessment_feedback", { assessment_id: practice.assessment_id, student_id: "smoke_student" });
    console.log("  feedback level:", fb?.level);
  }
  if (connected.includes("kupi-interactive-learning-mcp")) {
    const ex = await call("kupi-interactive-learning-mcp.create_interactive_exercise", { classLevel: 6, topicId: "c6-math-fractions", type: "number_puzzle", seed: "smoke" });
    console.log("  exercise:", ex?.title);
  }
  if (connected.includes("kupi-student-progress-mcp")) {
    await call("kupi-student-progress-mcp.record_completed_activity", { studentId: "smoke_student", activityId: "smoke-1", kind: "practice", topicId: "c6-math-equations", score: 0.4, durationSec: 240 });
    const recs = await call("kupi-student-progress-mcp.get_learning_recommendations", { studentId: "smoke_student" });
    console.log("  recommendation:", recs?.[0]?.title, "-", recs?.[0]?.action);
  }
  await hub.close();
  if (failed.length) process.exitCode = 1;
}

void main();
