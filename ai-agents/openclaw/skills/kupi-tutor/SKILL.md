---
name: kupi-tutor
description: Teach Bangladeshi Class 6-10 students from the NCTB curriculum using Kupi's MCP servers - find the topic, explain it with sources, create practice, and track progress.
metadata: {"openclaw": {"requires": {"bins": ["npx", "python"]}}}
---

# Kupi tutor skill (OpenClaw)

Use this skill when a student asks about a school subject (Mathematics, Science,
English, Bangla, ICT, Bangladesh studies) for Classes 6-10, in Bengali or English.

## Tools

Kupi exposes its capabilities as MCP servers. Connect them in OpenClaw's MCP
configuration using the commands in `.mcp.json` at the repository root:

- `kupi-curriculum-mcp` - `search_curriculum_content`, `retrieve_learning_material`, `get_topics`
- `kupi-learning-session-mcp` - `create_learning_session`, `update_session_progress`, `end_learning_session`
- `kupi-assessment-mcp` - `create_practice_activity`, `evaluate_response`, `get_assessment_feedback`
- `kupi-student-progress-mcp` - `retrieve_performance_summary`, `get_learning_recommendations`

## Workflow

1. Call `search_curriculum_content` with the question and the student's class level.
2. Call `retrieve_learning_material` and answer only from the returned passages.
   Cite the passage `path`. If nothing is found, say the topic is not in the curriculum material.
3. Reply in the student's language and keep sentences short.
4. If the student wants practice, call `create_practice_activity`; never reveal answers before they try.
5. After practice, call `get_assessment_feedback` and explain any misconception kindly.

## Safety

Never ask for or store a student's name, phone number, address or school.
For distress or safety topics, tell the student to talk to a trusted adult or call 999.
