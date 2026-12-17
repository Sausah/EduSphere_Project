import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { DEMO_ACCOUNTS } from '../src/lib/demoAccounts.js';
import { MemoryDb } from '../src/lib/memoryDb.js';
import { SEED_COURSES, SEED_LESSONS, SEED_QUIZ } from '../src/lib/seedData.js';
import { MemoryAuthStore } from '../src/modules/auth/auth.store.js';

function setup() {
  const memoryDb = new MemoryDb(true);
  const authStore = new MemoryAuthStore(true);
  const app = createApp({
    authStore,
    memoryDb,
    readinessProbes: { postgres: async () => true, redis: async () => true },
  });
  return { app };
}

async function loginAs(app: ReturnType<typeof createApp>, idx: number): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').send({
    email: DEMO_ACCOUNTS[idx].email,
    password: DEMO_ACCOUNTS[idx].password,
  });
  return res.body.accessToken as string;
}

describe('Certificates, Notifications & Admin Analytics (A11, A12, A13)', () => {
  it('enforces eligibility for certificate issuance, verifies code, and dispatches notification', async () => {
    const { app } = setup();
    const learnerToken = await loginAs(app, 0);
    const courseId = SEED_COURSES[0].id;

    await request(app)
      .post(`/api/v1/courses/${courseId}/enroll`)
      .set('Authorization', `Bearer ${learnerToken}`);

    // Not eligible before completing lessons + passing quiz
    const earlyCert = await request(app)
      .post(`/api/v1/courses/${courseId}/certificate`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(earlyCert.status).toBe(400);

    // Complete all 3 lessons in Course 1
    for (const lessonId of [SEED_LESSONS[0].id, SEED_LESSONS[1].id, SEED_LESSONS[2].id]) {
      await request(app)
        .put(`/api/v1/courses/${courseId}/lessons/${lessonId}/progress`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ completed: true });
    }

    // Still needs passing quiz
    const beforeQuiz = await request(app)
      .post(`/api/v1/courses/${courseId}/certificate`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(beforeQuiz.status).toBe(400);

    // Pass quiz
    await request(app)
      .post(`/api/v1/quizzes/${SEED_QUIZ.id}/attempts`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ answers: [1, 0] });

    // Issue certificate
    const certRes = await request(app)
      .post(`/api/v1/courses/${courseId}/certificate`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .set('Idempotency-Key', 'cert-1');
    expect(certRes.status).toBe(201);
    const code = certRes.body.certificate.verificationCode as string;
    expect(code).toMatch(/^EDU-/);

    // Public verification
    const verifyRes = await request(app).get(`/api/v1/certificates/verify/${code}`);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verification.valid).toBe(true);
    expect(verifyRes.body.verification.holderName).toBe('Avery Learner');

    // Notification dispatched & mark read
    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.unreadCount).toBe(1);
    const notifId = notifRes.body.items[0].id as string;

    const readRes = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.notification.readAt).toBeTruthy();
  });

  it('serves analytics overview to instructor/admin and exports CSV report for admin only', async () => {
    const { app } = setup();
    const learnerToken = await loginAs(app, 0);
    const instructorToken = await loginAs(app, 1);
    const adminToken = await loginAs(app, 4);

    const forbiddenAnalytics = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(forbiddenAnalytics.status).toBe(403);

    const instructorOverview = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${instructorToken}`);
    expect(instructorOverview.status).toBe(200);
    expect(instructorOverview.body.courses.length).toBeGreaterThanOrEqual(2);

    const instructorCsv = await request(app)
      .get('/api/v1/reports/admin/export?format=csv')
      .set('Authorization', `Bearer ${instructorToken}`);
    expect(instructorCsv.status).toBe(403);

    const adminCsv = await request(app)
      .get('/api/v1/reports/admin/export?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminCsv.status).toBe(200);
    expect(adminCsv.headers['content-type']).toContain('text/csv');
    expect(adminCsv.text).toContain('courseId,courseTitle,enrollments');
  });
});
