# EduSphere – Phased Implementation Roadmap (Phase 0)

Each phase follows the strict delivery loop:
**Plan -> Implement -> Test -> Fix -> Document -> Record Evidence -> Update Checklist -> Verify**.

---

## Phase 0: Inspection, Architecture & Planning (Current)
- Workspace & toolchain inspection.
- Architecture documentation (`ARCHITECTURE.md`).
- Requirements Traceability Matrix (`TRACEABILITY_MATRIX.md`).
- Environment validation & risk register (`ENVIRONMENT_VALIDATION.md`).
- Phased roadmap (`ROADMAP.md`).
- **Exit Gate**: User verification of Phase 0 deliverables and confirmation of assessment scope.

## Phase 1: Monorepo Bootstrap, Infrastructure & Shared Contracts
- Initialize Git, root npm workspaces (`apps/web`, `apps/api`, `apps/ai`, `packages/shared`), TypeScript configs, ESLint/Prettier, `.env.example`, `.gitignore`.
- Create `docker-compose.yml` (`postgres` with `pgvector`, `redis`, service placeholders) and verify DB/Redis connectivity.
- Scaffold `apps/api` (Express, Pino structured logging, request IDs, error handler, `/healthz`, `/readyz`), `apps/ai` (FastAPI, Pydantic settings, `/healthz`, `/readyz`), and `apps/web` (Next.js App Router, Tailwind CSS, TanStack Query provider).
- **Verification**: Health/readiness tests passing in `apps/api` (Supertest), `apps/ai` (pytest + HTTPX), and `apps/web` build/smoke test.

## Phase 2: Database Schema, Seed Data & Auth Reliability Core (A01)
- Author full Prisma schema + initial migrations (including `pgvector` extension and `course_chunks` vector index).
- Implement `argon2` password hashing, Zod validation, JWT access tokens, opaque refresh tokens with SHA-256 storage, rotation, and reuse family revocation.
- Implement RBAC middleware for all 5 roles (`LEARNER`, `INSTRUCTOR`, `COURSE_AUTHOR`, `ASSESSOR`, `ADMIN`).
- Create deterministic seed script with documented synthetic demo accounts for all 5 roles + sample courses/rubrics.
- Implement Next.js `AuthProvider`, memory access token, silent refresh mutex, login/register pages, session restoration, logout, and expired-session handling.
- **Verification**: Comprehensive auth test suite (register, login, invalid password, refresh rotation, reuse revocation, expired token, unauthorized `401`, forbidden `403` across all 5 roles) via Supertest, Vitest/RTL, and Playwright.

## Phase 3: Role Dashboards & Course Authoring / Content Engine (A02, A03, A04)
- Implement role-specific dashboards and protected route shells for all 5 roles.
- Build Course, Topic, Lesson (Video & Document/Markdown), and Course Publishing workflow (`DRAFT` -> `REVIEW` -> `PUBLISHED` -> `ARCHIVED`).
- Implement accessible Video & Document lesson player UI.
- **Verification**: Supertest CRUD + RBAC tests (only `COURSE_AUTHOR`/`ADMIN` can author/publish), RTL form/component tests, Playwright authoring-to-publish flow.

## Phase 4: Discovery, Enrollment, Progress & Prerequisite Engine (A05, A06, A07)
- Build paginated & filterable Course Catalog API + UI.
- Implement transactional, idempotent Enrollment API.
- Build Prerequisite DAG/rule evaluator enforced server-side for topics, lessons, and courses.
- Implement Progress Tracking (lesson completion, video position, topic/course % aggregation) and learner player integration.
- **Verification**: Unit tests for prerequisite evaluator, Supertest idempotency & unlocking tests, Playwright learner progression E2E.

## Phase 5: Assessments, Submissions, Rubrics & Grading (A08, A09, A10)
- Implement MCQ Question Bank, timed/untimed Quiz Attempts, server-side scoring, and strict max-attempt/cooldown enforcement.
- Implement Assignment Submission state machine (draft, submit, resubmit, deadline guard).
- Implement Rubric Builder & Instructor/Assessor Grading workflow with criterion evaluations and feedback release.
- **Verification**: Supertest attempt-limit & grading RBAC tests, RTL quiz/rubric tests, Playwright assessment-to-grade E2E.

## Phase 6: Certificates, Async BullMQ Workers, Notifications & Analytics (A11, A12, A13)
- Configure BullMQ worker process (`apps/api/src/worker.ts`) backed by Redis.
- Implement eligibility-checked Certificate Generation + public/auth verification endpoint.
- Implement async Notification dispatch and in-app Notification center.
- Implement Learning Analytics endpoints, Admin Reporting, Audit Logs, and CSV/JSON export.
- **Verification**: Supertest + worker integration tests, Playwright certificate verification & admin reporting E2E.

## Phase 7: AI Service – Provider-Agnostic LLM, RAG & LangGraph + MCP + HITL (A14, A15)
- Implement `LLMProvider` abstraction + `DeterministicMockProvider` + optional real provider adapters in `apps/ai`.
- Build lesson chunking, embedding pipeline, and hybrid `pgvector` RAG search (`A14`).
- Implement BullMQ-to-AI auto-indexing on lesson publish/update.
- Build MCP-compatible controlled tool registry with backend RBAC enforcement.
- Build LangGraph stateful workflows (`tutor_graph`, `grading_copilot_graph`, `course_assistant_graph`) with persistent checkpoints and human-in-the-loop (`interrupt`) approval gates (`A15`).
- Connect Next.js AI Tutor chat (with grounded citations), RAG course search, and HITL Approval Inbox UI.
- **Verification**: `pytest` + `HTTPX` tests (RAG retrieval, mock LLM determinism, LangGraph pause/resume, MCP RBAC enforcement), Supertest proxy & approval tests, Playwright AI Tutor + HITL approval E2E.

## Phase 8: CI/CD Hardening, Full Docker Stack & Final Verification
- Finalize `Dockerfile`s (`web`, `api`, `ai`) and `docker-compose.yml` full-stack startup.
- Configure `.github/workflows/ci.yml` (lint, typecheck, API/Web/AI test suites, Playwright E2E, Docker build).
- Run complete regression suite across all 15 assessments, verify zero mocked/disconnected shortcuts, and generate final evidence & assessment completion report.
