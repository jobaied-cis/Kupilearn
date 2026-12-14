import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { registerSecureTool, ToolError, type McpRequestContext } from "../../shared/tool-kit";
import { ActivityRepository, publicExercise } from "./activities";

/**
 * kupi-interactive-learning-mcp — interactive exercises that make abstract
 * concepts explorable and encourage participation.
 *
 * Tools:
 *   list_learning_activities    activity catalog for a class/subject
 *   get_activity_details        one exercise (prompts/options, never answers)
 *   create_interactive_exercise generate a new exercise for a topic
 *   submit_activity_response    grade a student's responses with per-item feedback
 *   get_activity_results        past results for a student or an exercise
 */
export const INTERACTIVE_SERVER_NAME = "kupi-interactive-learning-mcp";

const activityType = z.enum(["number_puzzle", "term_match", "sequence_order"]);
const studentId = z.string().regex(/^[A-Za-z0-9_-]{3,64}$/);

export function createInteractiveServer(ctx: McpRequestContext, repo: ActivityRepository = sharedRepo): McpServer {
  const server = new McpServer({ name: INTERACTIVE_SERVER_NAME, version: "1.0.0" });

  registerSecureTool(
    server,
    ctx,
    {
      name: "list_learning_activities",
      title: "List learning activities",
      description: "List the interactive activities available for a class level (optionally one subject), with the activity types per topic.",
      input: z.object({ classLevel: z.number().int().min(6).max(10), subjectId: z.string().max(40).optional() }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ classLevel, subjectId }) => repo.catalog(classLevel, subjectId),
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "get_activity_details",
      title: "Get activity details",
      description: "Get an exercise's instructions, prompts and options. Answer keys are never returned.",
      input: z.object({ exerciseId: z.string().min(3).max(40) }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ exerciseId }) => {
      const ex = repo.exercises.get(exerciseId);
      if (!ex) throw new ToolError("EXERCISE_NOT_FOUND", `Unknown exercise ${exerciseId}`);
      return publicExercise(ex);
    },
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "create_interactive_exercise",
      title: "Create interactive exercise",
      description: "Generate a new interactive exercise (number puzzle, term match or sequence ordering) for a curriculum topic.",
      input: z.object({
        classLevel: z.number().int().min(6).max(10),
        topicId: z.string().min(1).max(64),
        type: activityType,
        seed: z.string().max(64).optional().describe("Optional seed for a reproducible exercise"),
      }),
      requiredRole: "student",
      readOnly: false,
    },
    ({ classLevel, topicId, type, seed }) => {
      try {
        return publicExercise(repo.create(classLevel, topicId, type, seed));
      } catch (error) {
        throw new ToolError("TOPIC_NOT_FOUND", (error as Error).message);
      }
    },
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "submit_activity_response",
      title: "Submit activity response",
      description: "Submit a student's answers (itemId → answer) and receive a score with per-item explanations.",
      input: z.object({
        exerciseId: z.string().min(3).max(40),
        studentId,
        responses: z.record(z.string().max(16), z.string().max(200)),
      }),
      requiredRole: "student",
      readOnly: false,
    },
    ({ exerciseId, studentId: sid, responses }) => {
      try {
        return repo.grade(exerciseId, sid, responses);
      } catch (error) {
        throw new ToolError("EXERCISE_NOT_FOUND", (error as Error).message);
      }
    },
  );

  registerSecureTool(
    server,
    ctx,
    {
      name: "get_activity_results",
      title: "Get activity results",
      description: "Get graded results for a student and/or an exercise, with an aggregate score.",
      input: z.object({ studentId: studentId.optional(), exerciseId: z.string().max(40).optional() }),
      requiredRole: "student",
      readOnly: true,
    },
    ({ studentId: sid, exerciseId }) => {
      if (!sid && !exerciseId) throw new ToolError("INVALID_ARGUMENTS", "Provide studentId or exerciseId");
      const results = repo.results({ studentId: sid, exerciseId });
      const avg = results.length ? results.reduce((s, r) => s + r.score, 0) / results.length : 0;
      return { count: results.length, averageScore: Number(avg.toFixed(3)), results };
    },
  );

  return server;
}

const sharedRepo = new ActivityRepository();
