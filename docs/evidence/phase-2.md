# Phase 2 Evidence – Database Schema, Seed & Auth Reliability (A01)

**Date**: 2026-12-17  
**Status**: Completed & Verified

## Implemented Artifacts
- Prisma Schema (`apps/api/prisma/schema.prisma`) & Initial Migration (`apps/api/prisma/migrations/0001_init/migration.sql`) with `pgvector` extension + HNSW index on `CourseChunk(embedding)`.
- Synthetic Seed Data (`apps/api/prisma/seed.ts`, `apps/api/src/lib/demoAccounts.ts`) for all 5 roles (`LEARNER`, `INSTRUCTOR`, `COURSE_AUTHOR`, `ASSESSOR`, `ADMIN`).
- Auth & RBAC Backend (`apps/api/src/lib/password.ts`, `jwt.ts`, `middleware/auth.ts`, `modules/auth/*`, `modules/users/*`):
  - Argon2id password hashing
  - Short-lived access JWT + rotating opaque `httpOnly` refresh cookies (`SHA-256` stored)
  - Reuse detection revoking entire `familyId`
  - Role guards enforced on backend across all 5 roles
- Auth Frontend (`apps/web/src/lib/api-client.ts`, `features/auth/AuthContext.tsx`, `app/login/page.tsx`, `app/register/page.tsx`, `app/dashboard/page.tsx`):
  - Memory-stored access token, single-flight refresh mutex, silent session restore, React Hook Form + Zod validation.

## Executed Verification Commands
1. `npx prisma generate --schema=apps/api/prisma/schema.prisma` -> Exit 0 (`Prisma Client v6.19.3`)
2. `npm run typecheck` -> Exit 0
3. `npm run test`:
   - `@edusphere/api`: `tests/health.test.ts` (4 passed), `tests/auth.test.ts` (6 passed — registration, duplicate/weak validation, all 5 demo logins, expired/missing JWT, refresh rotation + reuse family revocation, logout, 5-role RBAC) -> **10 passed** (using `MemoryAuthStore`)
   - `@edusphere/web`: `tests/home.test.tsx` (1 passed), `tests/auth.test.tsx` (2 passed) -> **3 passed**
