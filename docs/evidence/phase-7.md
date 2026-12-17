# Phase 7 Evidence – AI Service, RAG, LangGraph, MCP Tools & HITL Approvals (A14, A15)

**Date**: 2026-12-17  
**Status**: Completed & Verified

## Implemented Artifacts
- Python FastAPI AI Service (`apps/ai`):
  - Provider-agnostic `LLMProvider` & `EmbeddingProvider` (`apps/ai/app/llm/provider.py`) with `DeterministicMockLLMProvider`, `DeterministicEmbeddingProvider` (384-d), and OpenAI/Gemini adapters
  - Chunker & Hybrid `pgvector` + Memory RAG Store (`apps/ai/app/rag/*`)
  - MCP-compatible Controlled Tool Registry with RBAC annotations (`apps/ai/app/mcp/registry.py`)
  - Stateful LangGraph workflows with `MemorySaver` checkpointer and `interrupt(...)` HITL pause/resume (`apps/ai/app/graphs/workflows.py`)
  - Internal-authenticated FastAPI routers (`apps/ai/app/api/rag.py`, `mcp.py`, `agents.py`)
- Express AI Gateway & Approval Inbox (`apps/api/src/modules/ai/*`)
- Frontend AI Assistant & HITL Approval Inbox (`apps/web/src/app/ai-assistant/page.tsx`, `approvals/page.tsx`)

## Executed Verification Commands
1. `apps\ai\.venv\Scripts\python.exe -m pytest apps\ai\tests -v` -> **6 passed** (auth guards, RAG ingest & hybrid search citations, LangGraph tutor & HITL interrupt/resume, MCP RBAC)
2. `npm run test --workspace=@edusphere/api` -> **20 passed**
3. `npm run test --workspace=@edusphere/web` -> **10 passed**
