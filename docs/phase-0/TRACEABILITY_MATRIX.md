# EduSphere – Requirements Traceability Matrix (Phase 0)

> **Note**: No external "Orion LMS Project 05 Assessment Handbook" file was present in the empty workspace during Phase 0 inspection. The 15 mandatory assessments below are derived directly from the project specification and cover 100% of the functional, authentication, engineering, and AI/Agentic requirements. Please confirm or adjust module numbering during Phase 0 verification if an external handbook uses a different ordering.

## 1. Assessment-to-Module Traceability (A01–A15)

| ID | Assessment Name | Core LMS Implementation Module | AI & Agentic Extension | Primary Stack & Verification |
|---|---|---|---|---|
| **A01** | Authentication, Session Management & RBAC | `apps/api/src/modules/auth`, `middleware/auth.ts`, `apps/web/src/features/auth` | Service-to-service signed identity & role propagation to `apps/ai` MCP tools | Argon2id, JWT + rotating `httpOnly` cookie refresh, reuse revocation, 5 seeded demo roles, Supertest + RTL + Playwright |
| **A02** | Role-Based Dashboards & Protected Routes | `apps/web/src/app/(dashboard)/*`, `apps/api/src/modules/users` | Role-scoped AI quick-action cards & assistant entry points | Next.js App Router guards + backend `authorize()` middleware, RTL + Playwright |
| **A03** | Course Creation, Versioning & Publishing | `apps/api/src/modules/courses`, `topics`, `apps/web/src/features/authoring` | AI Syllabus & Lesson Outline generator (HITL-reviewed before save/publish) | Prisma transactions, Zod validation, `COURSE_AUTHOR`/`ADMIN` guards, Supertest + RTL |
| **A04** | Topics, Lessons & Media Content Management | `apps/api/src/modules/lessons`, `apps/web/src/components/player` | BullMQ job triggering `apps/ai` chunking & `pgvector` indexing on lesson publish | Video & Document/Markdown content models, accessible players, Supertest + pytest |
| **A05** | Course Catalog, Discovery & Enrollment | `apps/api/src/modules/enrollments`, `apps/web/src/features/catalog` | Semantic RAG course search (`pgvector` + level/category filters) | Pagination/filtering, idempotent enrollment, prerequisite validation, Supertest |
| **A06** | Learning Player & Progress Tracking | `apps/api/src/modules/progress`, `apps/web/src/features/learning` | Lesson-contextual AI Learning Assistant with grounded citations | Video timestamp & document scroll/completion tracking, % rollup, Supertest + Playwright |
| **A07** | Prerequisite-Based Unlocking Engine | `apps/api/src/modules/prerequisites` | AI personalized study-path advisor respecting prerequisite DAG | Server-side gate before lesson/quiz access (`403 PREREQUISITE_NOT_MET`), unit + Supertest |
| **A08** | MCQ Assessments & Attempt Restrictions | `apps/api/src/modules/quizzes`, `apps/web/src/features/assessments` | Post-submission AI remediation explanations (zero pre-submit answer leakage) | Transactional attempt creation, `maxAttempts` & cooldown enforcement, Supertest + RTL |
| **A09** | Assignment Submissions & Workflow | `apps/api/src/modules/assignments`, `apps/web/src/features/assignments` | Pre-submission AI rubric alignment checklist (read-only guidance) | Draft/Submit/Resubmit state machine, deadline validation, idempotency, Supertest |
| **A10** | Instructor/Assessor Grading & Rubrics | `apps/api/src/modules/grading`, `apps/web/src/features/grading` | LangGraph Grading Copilot drafting criterion scores & feedback (HITL approval required) | Structured `Rubric` + `RubricCriterion` + `RubricEvaluation`, `INSTRUCTOR`/`ASSESSOR` RBAC, Supertest |
| **A11** | Certificate Generation & Verification | `apps/api/src/modules/certificates`, `apps/api/src/jobs/certificate.worker.ts` | HITL approval workflow for manual certificate override or revocation | BullMQ async generation, unique verification code, public/auth verify endpoint, Supertest |
| **A12** | Notifications & Async Event Pipeline | `apps/api/src/modules/notifications`, `apps/api/src/jobs/notification.worker.ts` | Agentic notification digest & pending-approval reminders | BullMQ + Redis async fan-out, read/unread state, pagination, Supertest |
| **A13** | Learning Analytics & Admin Reporting | `apps/api/src/modules/analytics`, `apps/api/src/modules/reports` | Natural-language analytics assistant backed by read-only MCP query tools | Cohort completion, quiz pass rates, audit log viewer, CSV/JSON export, Supertest + Playwright |
| **A14** | RAG Course Search & AI Learning Assistant | `apps/api/src/modules/ai-proxy`, `apps/ai/app/rag`, `apps/ai/app/llm` | Provider-agnostic LLM + `DeterministicMockProvider` + hybrid `pgvector` RAG | Grounded citations, scope filtering (published/enrolled), pytest + HTTPX + Supertest |
| **A15** | Stateful LangGraph Agents, MCP Tools & HITL | `apps/ai/app/graphs`, `apps/ai/app/mcp`, `apps/api/src/modules/approvals`, `apps/web/src/features/approvals` | LangGraph interrupt-based checkpoints, MCP tool schema & RBAC, Approval Inbox UI | Persistent checkpoints, approve/reject audit trail, pytest + HTTPX + Playwright |

---

## 2. Cross-Cutting Engineering & Auth Reliability Matrix

| Requirement | Implementation Location | Verification Method |
|---|---|---|
| Argon2id password hashing | `apps/api/src/lib/password.ts` | Unit test verifying hash format & mismatch rejection |
| Email/password Zod validation | `packages/shared/src/auth.schema.ts` | Unit + Supertest invalid payload tests (`400`) |
| Access JWT + Refresh rotation & reuse detection | `apps/api/src/modules/auth/auth.service.ts` | Supertest: refresh rotation, old token reuse revokes family |
| Cookie, CORS & proxy config | `apps/api/src/config/cors.ts`, `auth.controller.ts` | Supertest cookie attributes + Playwright browser session test |
| Consistent error format + Request IDs | `apps/api/src/middleware/error.ts`, `requestId.ts` | Supertest assertions on `{ error: { code, message, requestId } }` |
| Pagination & filtering | `packages/shared/src/pagination.schema.ts` | Supertest query boundary & filter tests |
| Transactions & Idempotency | `apps/api/src/middleware/idempotency.ts`, Prisma `$transaction` | Supertest duplicate `Idempotency-Key` replay tests |
| Health & Readiness (`/healthz`, `/readyz`) | `apps/api/src/modules/health`, `apps/ai/app/api/health.py` | Supertest + HTTPX readiness checks |
| 5 DB-backed synthetic demo accounts | `apps/api/prisma/seed.ts` | Seed script + Playwright login across all 5 roles |
| CI/CD & Containerization | `docker-compose.yml`, `.github/workflows/ci.yml` | GitHub Actions workflow + container healthchecks |
