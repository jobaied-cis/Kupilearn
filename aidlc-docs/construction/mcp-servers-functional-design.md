# Functional design — Kupi MCP servers

| Server | Lang | Store | Tools |
|---|---|---|---|
| kupi-curriculum-mcp | TS | catalog + RAG index | list_subjects, get_chapters, get_topics, retrieve_learning_material, search_curriculum_content |
| kupi-learning-session-mcp | Py | SQLite | create_learning_session, get_session_context, update_session_progress, retrieve_session_history, end_learning_session |
| kupi-assessment-mcp | Py | SQLite | get_assessment_questions, create_practice_activity, submit_student_answer, evaluate_response, get_assessment_feedback |
| kupi-student-progress-mcp | TS | JSON store | get_student_progress, update_learning_milestone, get_completed_activities, retrieve_performance_summary, get_learning_recommendations |
| kupi-interactive-learning-mcp | TS | JSON store | list_learning_activities, get_activity_details, create_interactive_exercise, submit_activity_response, get_activity_results |

**Response contract (all servers):** `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.

**Security:** Bearer tokens (`KUPI_MCP_TOKENS`, constant-time compare) for HTTP; trusted host role (`KUPI_MCP_ROLE`) for stdio; per-tool minimum role; token-bucket rate limit; Zod/Pydantic input validation; answers/answer keys never returned before submission; structured JSON logs to stderr without arguments.

**Business rules:** session progress never regresses; mastery = EWMA(α=0.4) of activity scores; "needs attention" < 0.6; recommendations review weak topics first, then follow `PRECEDES` edges in the knowledge graph.
