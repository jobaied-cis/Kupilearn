import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { registerSecureTool, type McpRequestContext } from "../../shared/tool-kit";
import { learningRecommendations, performanceSummary, ProgressRepository } from "./progress-model";

/**
 * kupi-student-progress-mcp — learning milestones, completed activities and
 * areas needing attention, for personalised guidance.
 *
 * Tools:
 *   get_student_progress           full progress record (milestones, mastery, activities)
 *   update_learning_milestone      create/update a milestone (teacher role)
 *   get_completed_activities       completed activities, optionally per topic
 *   retrieve_performance_summary   averages, trend, strengths, needs-attention topics
 *   get_learning_recommendations   review weak topics / advance along the knowledge graph
 */
export const PROGRESS_SERVER_NAME = "kupi-student-progress-mcp";

const studentId = z.string().regex(/^[A-Za-z0-9_-]{3,64}$/).describe("Pseudonymous student id (never a name or phone number)");

export function createProgressServer(ctx: McpRequestContext, repo: ProgressRepository = sharedRepo): McpServer {
  const server = new McpServer({ name: PROGRESS_SERVER_NAME, version: "1.0.0" });

  registerSecureTool(
    server,
    ctx,
    {
      name: "get_student_progress",
      title: "Get student progress",
      description: "Get a student's milestones, per-topic mastery (0–1) and recent activities.",
      input: z.object({ studentId, classLevel: z.number().int().min(6).max(10).default(6) }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ studentId: id, classLevel }) => {
      const p = repo.get(id, classLevel);
      return { ...p, activities: p.activities.slice(-20) };
    },
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "update_learning_milestone",
      title: "Update learning milestone",
      description: "Create or update a learning milestone for a student (e.g. 'Finish Chapter 5 practice').",
      input: z.object({
        studentId,
        milestoneId: z.string().min(1).max(64),
        title: z.string().min(1).max(160),
        topicId: z.string().max(64).optional(),
        status: z.enum(["not_started", "in_progress", "achieved"]),
      }),
      requiredRole: "teacher",
      readOnly: false,
    },
    ({ studentId: id, milestoneId, title, topicId, status }) =>
      repo.upsertMilestone(id, { id: milestoneId, title, topicId, status }).milestones,
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "get_completed_activities",
      title: "Get completed activities",
      description: "List a student's completed learning activities, newest first, optionally filtered by topic.",
      input: z.object({ studentId, topicId: z.string().max(64).optional(), limit: z.number().int().min(1).max(100).default(20) }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ studentId: id, topicId, limit }) =>
      repo
        .get(id)
        .activities.filter((a) => !topicId || a.topicId === topicId)
        .slice()
        .reverse()
        .slice(0, limit),
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "retrieve_performance_summary",
      title: "Retrieve performance summary",
      description: "Summarise a student's performance: average score, trend, time spent, strengths and topics needing attention.",
      input: z.object({ studentId }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ studentId: id }) => performanceSummary(repo.get(id)),
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "get_learning_recommendations",
      title: "Get learning recommendations",
      description: "Recommend what to study next: weak topics to review, then the next topics in the curriculum knowledge graph.",
      input: z.object({ studentId, max: z.number().int().min(1).max(10).default(5) }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ studentId: id, max }) => learningRecommendations(repo.get(id), max),
  );

  // Internal write path used by the interactive-learning and assessment flows.
  registerSecureTool(
    server,
    ctx,
    {
      name: "record_completed_activity",
      title: "Record completed activity",
      description: "Record a completed activity and update topic mastery.",
      input: z.object({
        studentId,
        activityId: z.string().min(1).max(64),
        kind: z.enum(["lesson", "practice", "quiz", "game", "interactive"]),
        topicId: z.string().min(1).max(64),
        score: z.number().min(0).max(1),
        durationSec: z.number().int().min(0).max(36_000),
        classLevel: z.number().int().min(6).max(10).optional(),
      }),
      requiredRole: "teacher",
      readOnly: false,
    },
    ({ studentId: id, classLevel, ...activity }) =>
      repo.recordActivity(id, { ...activity, completedAt: new Date().toISOString() }, classLevel).mastery,
  );

  return server;
}

const sharedRepo = new ProgressRepository();
