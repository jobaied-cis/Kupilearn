"""Kupi agents on popular agent frameworks.

Every framework module wires the same Kupi tools (kupi_agents.tools) into that
framework's native abstractions, so the tutoring workflow can run on:

  langgraph_tutor.py       LangGraph   - graph-based orchestration (StateGraph)
  autogen_classroom.py     AutoGen     - conversational multi-agent classroom (teacher + classmate)
  openai_agents_tutor.py   OpenAI Agents SDK - triage agent with handoffs + function tools
  swarm_handoffs.py        OpenAI Swarm - lightweight agent handoffs
  pydantic_ai_assessor.py  Pydantic-AI - typed answer evaluation (structured output)
  google_adk_agent.py      Google ADK  - Gemini agent with tools (root_agent convention)
  hermes_agent.py          Hermes (Nous Research) function calling on a local model
"""
