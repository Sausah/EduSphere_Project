# EduSphere – Environment Validation Report (Phase 0)

Validated on: `2026-12-17`  
Workspace path: `c:\Users\saurabh\OneDrive\Desktop\Edusphere`

## 1. Repository Inspection
- **Workspace state**: Empty directory (`0` files).
- **Git status**: Not yet initialized as a Git repository.
- **Assessment Handbook**: No external handbook file is present in the workspace.

## 2. Host Toolchain Validation

| Tool | Requirement | Detected Version / State | Status | Notes / Mitigation |
|---|---|---|---|---|
| **Node.js** | Node LTS (20/22) | `v22.14.0` | Ready | Matches modern Next.js & Express TypeScript needs. |
| **npm / corepack** | Package manager | `npm 11.4.1`, `corepack 0.31.0` | Ready | `pnpm` is not installed; npm workspaces will work reliably without extra global installs (or `pnpm` can be enabled via corepack if desired). |
| **Python** | Python 3.12 | `Python 3.13.2` (`C:\python3.13.2\python.exe`), `pip 25.2`, `uv 0.8.11` | Caution | Host has Python 3.13.2 rather than 3.12. Docker image for `apps/ai` will pin `python:3.12-slim`, and `pyproject.toml` will support `>=3.12,<3.14` (or `uv` can install 3.12) so local pytest & containerized Python 3.12 both run cleanly. |
| **Docker & Compose** | Docker + Compose | `Docker 29.10.1`, `Docker Compose v5.8.1` | Action Needed | CLI binaries are installed, but the sandbox cannot access `//./pipe/docker_engine` or `C:\Users\saurabh\.docker\config.json` (and Docker Desktop may not be running). Postgres (`pgvector`) and Redis will be run via `docker compose` outside the sandbox (or once Docker Desktop is running). |
| **PostgreSQL / Redis** | Postgres + pgvector, Redis | Not installed natively on host PATH | Containerized | Provided via `docker-compose.yml` (`pgvector/pgvector:pg16` and `redis:7-alpine`). |
| **Git** | Version control | `git 2.49.0.windows.1` | Ready | Will run `git init` and configure `.gitignore` in Phase 1. |

## 3. Identified Risks & Mitigations
1. **Docker Daemon Connectivity**:
   - *Risk*: Integration tests requiring PostgreSQL (`pgvector`) and Redis cannot run if Docker Desktop is stopped or inaccessible from the sandbox.
   - *Mitigation*: Run `docker compose up -d postgres redis` with user-approved unsandboxed execution when needed, and also keep unit/mocked tests runnable purely in-memory/sandboxed.
2. **Python 3.12 vs 3.13.2 Host Parity**:
   - *Risk*: Some dependencies (e.g., older `pydantic-core` or `langgraph` pins) may require prebuilt wheels for 3.13 locally while Docker uses 3.12.
   - *Mitigation*: Pin current compatible versions (`fastapi`, `pydantic>=2.9`, `langgraph`, `httpx`, `pytest`) that have wheels on both Python 3.12 and 3.13, and target `python:3.12-slim` in `apps/ai/Dockerfile`.
3. **Prisma + `pgvector` Compatibility**:
   - *Risk*: Prisma schema natively marks `vector(N)` columns as `Unsupported("vector(384)")`.
   - *Mitigation*: Manage vector extension creation, vector columns, HNSW indexes, and cosine similarity queries via explicit Prisma SQL migrations + typed `$queryRaw` / `psycopg` helpers.
4. **OneDrive Sync Path (`OneDrive\Desktop\Edusphere`)**:
   - *Risk*: OneDrive file locking can cause transient `EPERM` or slow indexing on `node_modules` / `.venv`.
   - *Mitigation*: Use clean `.gitignore`, avoid committing build artifacts, and keep Docker volumes named (`pgdata`, `redisdata`) rather than bind-mounting DB data inside OneDrive.
5. **Cookie & CORS Across `localhost:3000` and `localhost:4000`**:
   - *Risk*: Refresh cookies fail in browsers if `SameSite`, `Secure`, `path`, or `CORS` headers are misconfigured.
   - *Mitigation*: Configure `httpOnly: true`, `sameSite: 'lax'`, `secure: NODE_ENV === 'production'`, explicit `Origin` allowlist with `credentials: true`, and test the full cookie rotation flow in Playwright against live servers.
