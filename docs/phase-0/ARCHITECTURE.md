# EduSphere – System Architecture (Phase 0)

## 1. Architectural Principles
- **Defense-in-Depth RBAC/ABAC**: Every permission check is enforced on the Express backend (`apps/api`) and propagated via signed service context to the Python AI service (`apps/ai`). The Next.js frontend (`apps/web`) enforces route guards only for UX.
- **Transactional Integrity & Idempotency**: Financial/state-critical mutations (enrollment, quiz attempt creation, assignment submission, grading release, certificate issuance, HITL approval execution) execute inside Prisma database transactions (`$transaction`) with `Idempotency-Key` support.
- **Provider-Agnostic AI & Deterministic Testing**: All LLM and embedding calls flow through an abstract provider interface in `apps/ai`. A deterministic mock provider runs in CI/tests without external API keys.
- **Human-in-the-Loop (HITL) Safety**: Consequential AI actions (e.g., publishing AI-generated course modules, releasing AI-drafted grades, bulk-enrolling/certifying users) pause via LangGraph checkpoints and persist `AgentApprovalRequest` records until an authorized human approves or rejects.

---

## 2. High-Level Component Diagram

```mermaid
flowchart LR
    U[Browser / Next.js Web App<br/>apps/web :3000] -->|REST + Cookies + Bearer JWT| API[Express API + BullMQ Producer<br/>apps/api :4000]
    API -->|Prisma ORM| PG[(PostgreSQL 16 + pgvector :5432)]
    API -->|Queues / Rate Limits / Idempotency| RD[(Redis 7 :6379)]
    WRK[BullMQ Worker Process<br/>apps/api worker] -->|Consumes Jobs| RD
    WRK -->|Writes Certificates / Notifications / Analytics| PG
    WRK -->|Triggers Indexing| AI[FastAPI + LangGraph + MCP Tools<br/>apps/ai :8000]
    API -->|Authenticated Internal HTTP| AI
    AI -->|pgvector Similarity Search & Checkpoints| PG
```

---

## 3. Service Responsibilities

### 3.1 `apps/web` (Next.js App Router, React, TypeScript, Tailwind CSS)
- **State & Forms**: TanStack Query for server state; React Hook Form + Zod for schema-validated forms.
- **Auth Session Flow**:
  - Short-lived access JWT kept in React memory (`AuthContext`), never persisted to `localStorage`.
  - Refresh token stored in `httpOnly`, `SameSite=Lax` cookie scoped to `/api/v1/auth`.
  - On app boot (`AuthProvider`), calls `POST /api/v1/auth/refresh` (with `credentials: 'include'`) to restore session silently.
  - Axios/fetch interceptor uses a single-flight refresh promise so concurrent `401` responses trigger only one refresh call; failed refresh clears memory state and redirects to `/login?reason=session_expired`.
- **Role Surfaces**:
  - `LEARNER`: Catalog, Enrolled Courses, Video/Doc Player, Quizzes, Assignments, Certificates, AI Tutor.
  - `INSTRUCTOR`: Cohort Roster, Grading Queue, Rubric Evaluation, Analytics, AI Grading Copilot (HITL).
  - `COURSE_AUTHOR`: Course Builder, Topic/Lesson Editor, Prerequisite Graph, Question Bank, AI Content Drafter.
  - `ASSESSOR`: Cross-cohort Assessment Moderation, Rubric Calibration, Re-grade & Audit Queue.
  - `ADMIN`: User/Role Management, System Health, Audit Logs, Reporting Exports, Global HITL Governance.

### 3.2 `apps/api` (Node.js, Express.js, TypeScript, Prisma, BullMQ)
- **Middleware Pipeline**:
  1. `requestIdMiddleware`: Assigns/propagates `X-Request-Id`.
  2. `structuredLogger`: Pino JSON logs with `requestId`, `userId`, `method`, `path`, `statusCode`, `durationMs`.
  3. `helmet` + strict `cors({ origin: ALLOWED_ORIGINS, credentials: true })`.
  4. `cookieParser` + `express.json({ limit: '1mb' })`.
  5. `rateLimiter` (Redis-backed on auth and AI endpoints).
  6. `authenticate` (verifies Bearer JWT) & `authorize(roles, resourcePolicy)`.
  7. `validate(zodSchema)` for params, query, body.
  8. `idempotencyMiddleware` on critical `POST`/`PUT` mutations.
  9. `errorHandler` returning normalized `{ error: { code, message, details, requestId } }`.
- **Authentication & Refresh Rotation**:
  - Passwords hashed with `argon2` (Argon2id).
  - Refresh tokens are cryptographically random 64-byte strings; only their `SHA-256` hash + `familyId` + `expiresAt` + `revokedAt` are persisted in `RefreshToken`.
  - Presenting a previously rotated (used) refresh token triggers **reuse detection**: the entire `familyId` is immediately revoked and `401 TOKEN_REUSE_DETECTED` is returned.
- **Health & Readiness**:
  - `GET /healthz`: Liveness check (process uptime).
  - `GET /readyz`: Checks PostgreSQL `SELECT 1` and Redis `PING`.

### 3.3 `apps/ai` (Python 3.12, FastAPI, Pydantic, LangGraph, pgvector)
- **API Endpoints** (authenticated via shared internal service token + `X-User-Id` / `X-User-Role` context):
  - `GET /healthz`, `GET /readyz`
  - `POST /v1/rag/ingest`: Chunks lesson content and stores embeddings in `course_chunks` (`pgvector`).
  - `POST /v1/rag/search`: Hybrid vector + keyword search filtered by course publication/enrollment access.
  - `POST /v1/agents/tutor/chat`: Stateful LangGraph tutor with lesson context and grounded citations.
  - `POST /v1/agents/workflow/run`: Runs stateful LangGraph workflows (study plan, grading draft, course outline).
  - `POST /v1/agents/workflow/{thread_id}/resume`: Resumes an interrupted workflow after HITL approval/rejection.
  - `GET /v1/mcp/tools`: Lists MCP-compatible controlled tool definitions (`inputSchema`, `annotations`).
  - `POST /v1/mcp/tools/call`: Executes a controlled MCP tool with RBAC verification and HITL gating for consequential tools.

---

## 4. Proposed Repository Structure

```text
Edusphere/
├── .github/
│   └── workflows/
│       └── ci.yml
├── apps/
│   ├── web/                          # Next.js 15 App Router frontend
│   │   ├── src/
│   │   │   ├── app/                  # App Router pages & role route groups
│   │   │   ├── components/           # Reusable UI, players, forms, guards
│   │   │   ├── features/             # Domain modules (auth, courses, assessments, ai)
│   │   │   ├── lib/                  # API client, query client, auth refresh mutex
│   │   │   └── types/
│   │   ├── tests/                    # Vitest + RTL unit/component tests
│   │   ├── e2e/                      # Playwright E2E specs
│   │   ├── Dockerfile
│   │   └── package.json
│   ├── api/                          # Express.js TypeScript backend + BullMQ worker
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── config/               # Env validation (Zod), CORS, logger
│   │   │   ├── middleware/           # Auth, RBAC, requestId, idempotency, errors
│   │   │   ├── modules/              # Domain modules (auth, users, courses, lessons,
│   │   │   │                         # enrollment, progress, prerequisites, quizzes,
│   │   │   │                         # assignments, grading, certificates,
│   │   │   │                         # notifications, analytics, ai-proxy, approvals)
│   │   │   ├── jobs/                 # BullMQ queues & workers
│   │   │   ├── lib/                  # Prisma client, Redis client, JWT, Argon2
│   │   │   ├── app.ts
│   │   │   ├── server.ts
│   │   │   └── worker.ts
│   │   ├── tests/                    # Vitest + Supertest integration tests
│   │   ├── Dockerfile
│   │   └── package.json
│   └── ai/                           # Python 3.12 FastAPI + LangGraph + RAG
│       ├── app/
│       │   ├── api/                  # FastAPI routers (health, rag, agents, mcp)
│       │   ├── core/                 # Settings, auth context, logging
│       │   ├── db/                   # Async psycopg/SQLAlchemy + pgvector queries
│       │   ├── llm/                  # Provider-agnostic LLM + DeterministicMockProvider
│       │   ├── rag/                  # Chunker, embedder, hybrid retriever
│       │   ├── mcp/                  # MCP-compatible tool registry & executor
│       │   └── graphs/               # LangGraph stateful workflows & HITL interrupts
│       ├── tests/                    # pytest + HTTPX async tests
│       ├── Dockerfile
│       └── pyproject.toml
├── packages/
│   └── shared/                       # Shared Zod schemas, role enums, DTOs, error codes
│       ├── src/
│       └── package.json
├── docs/
│   ├── phase-0/                      # Phase 0 architecture, RTM, roadmap, env report
│   └── evidence/                     # Phase test logs & verification evidence
├── docker-compose.yml
├── docker-compose.test.yml
├── .env.example
├── .gitignore
└── package.json                      # npm workspaces root
```
