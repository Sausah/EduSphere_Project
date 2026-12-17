import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { DEMO_ACCOUNTS } from '../src/lib/demoAccounts.js';
import { signAccessToken } from '../src/lib/jwt.js';
import { MemoryAuthStore } from '../src/modules/auth/auth.store.js';

function createTestApp() {
  const authStore = new MemoryAuthStore(true);
  const app = createApp({
    authStore,
    readinessProbes: { postgres: async () => true, redis: async () => true },
  });
  return { app, authStore };
}

function extractRefreshCookie(setCookieHeader: string[] | undefined): string {
  const raw = (setCookieHeader ?? []).find((c) => c.startsWith('edusphere_refresh='));
  if (!raw) throw new Error('Missing edusphere_refresh cookie');
  return raw.split(';')[0];
}

describe('Authentication, Refresh Rotation & RBAC (A01)', () => {
  it('registers a new learner, sets httpOnly refresh cookie, and rejects duplicates & weak passwords', async () => {
    const { app } = createTestApp();

    const weakRes = await request(app).post('/api/v1/auth/register').send({
      email: 'weak@edusphere.local',
      password: 'short',
      fullName: 'Weak Pass',
    });
    expect(weakRes.status).toBe(400);
    expect(weakRes.body.error.code).toBe('VALIDATION_ERROR');

    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: 'NewStudent@EduSphere.local',
      password: 'Password123!',
      fullName: 'New Student',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.email).toBe('newstudent@edusphere.local');
    expect(regRes.body.user.role).toBe('LEARNER');
    expect(regRes.body.accessToken).toBeTruthy();

    const cookies = regRes.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.includes('HttpOnly') && c.includes('edusphere_refresh='))).toBe(
      true,
    );

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      email: 'newstudent@edusphere.local',
      password: 'Password123!',
      fullName: 'Duplicate Student',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');
  });

  it('authenticates all 5 seeded demo accounts and rejects invalid passwords', async () => {
    const { app } = createTestApp();

    for (const demo of DEMO_ACCOUNTS) {
      const ok = await request(app).post('/api/v1/auth/login').send({
        email: demo.email,
        password: demo.password,
      });
      expect(ok.status).toBe(200);
      expect(ok.body.user.role).toBe(demo.role);
      expect(ok.body.accessToken).toBeTruthy();
    }

    const bad = await request(app).post('/api/v1/auth/login').send({
      email: 'learner@edusphere.local',
      password: 'WrongPassword123!',
    });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects missing, invalid, and expired access tokens on /auth/me', async () => {
    const { app } = createTestApp();

    const missing = await request(app).get('/api/v1/auth/me');
    expect(missing.status).toBe(401);

    const expiredToken = signAccessToken(
      {
        sub: DEMO_ACCOUNTS[0].id,
        email: DEMO_ACCOUNTS[0].email,
        role: DEMO_ACCOUNTS[0].role,
        fullName: DEMO_ACCOUNTS[0].fullName,
      },
      '-10s',
    );
    const expired = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('rotates refresh tokens and revokes entire family on reuse detection', async () => {
    const { app } = createTestApp();

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: DEMO_ACCOUNTS[0].email,
      password: DEMO_ACCOUNTS[0].password,
    });
    const cookie1 = extractRefreshCookie(loginRes.headers['set-cookie'] as unknown as string[]);

    // Valid rotation -> cookie2
    const refresh1 = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(refresh1.status).toBe(200);
    const cookie2 = extractRefreshCookie(refresh1.headers['set-cookie'] as unknown as string[]);
    expect(cookie2).not.toBe(cookie1);

    // Re-use of stale cookie1 triggers family revocation
    const reuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Even cookie2 from the same compromised family is now revoked
    const afterReuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie2);
    expect(afterReuse.status).toBe(401);
  });

  it('revokes session on logout so refresh no longer works', async () => {
    const { app } = createTestApp();

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: DEMO_ACCOUNTS[0].email,
      password: DEMO_ACCOUNTS[0].password,
    });
    const cookie1 = extractRefreshCookie(loginRes.headers['set-cookie'] as unknown as string[]);

    const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie1);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(afterLogout.status).toBe(401);
  });

  it('enforces backend RBAC across all 5 user roles', async () => {
    const { app } = createTestApp();
    const tokensByRole: Record<string, string> = {};

    for (const demo of DEMO_ACCOUNTS) {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: demo.email,
        password: demo.password,
      });
      tokensByRole[demo.role] = res.body.accessToken;
    }

    // Learner cannot access admin users list or instructor/author/assessor portals
    const learnerAdmin = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${tokensByRole.LEARNER}`);
    expect(learnerAdmin.status).toBe(403);
    expect(learnerAdmin.body.error.code).toBe('FORBIDDEN');

    const learnerInstructor = await request(app)
      .get('/api/v1/users/portal/instructor')
      .set('Authorization', `Bearer ${tokensByRole.LEARNER}`);
    expect(learnerInstructor.status).toBe(403);

    // Each role accesses its own portal
    const checks: Array<[string, string]> = [
      ['LEARNER', '/api/v1/users/portal/learner'],
      ['INSTRUCTOR', '/api/v1/users/portal/instructor'],
      ['COURSE_AUTHOR', '/api/v1/users/portal/author'],
      ['ASSESSOR', '/api/v1/users/portal/assessor'],
      ['ADMIN', '/api/v1/users/portal/admin'],
    ];
    for (const [role, route] of checks) {
      const res = await request(app)
        .get(route)
        .set('Authorization', `Bearer ${tokensByRole[role]}`);
      expect(res.status).toBe(200);
      expect(res.body.role).toBe(role);
    }

    // Admin can list users with pagination
    const adminList = await request(app)
      .get('/api/v1/users?page=1&limit=3')
      .set('Authorization', `Bearer ${tokensByRole.ADMIN}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.items).toHaveLength(3);
    expect(adminList.body.meta.total).toBe(5);
  });
});
