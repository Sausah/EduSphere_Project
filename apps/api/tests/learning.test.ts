import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { DEMO_ACCOUNTS } from '../src/lib/demoAccounts.js';
import { MemoryDb } from '../src/lib/memoryDb.js';
import { SEED_COURSES, SEED_LESSONS } from '../src/lib/seedData.js';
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

async function loginLearner(app: ReturnType<typeof createApp>): Promise<string> {
  const demo = DEMO_ACCOUNTS[0];
  const res = await request(app).post('/api/v1/auth/login').send({
    email: demo.email,
    password: demo.password,
  });
  return res.body.accessToken as string;
}

describe('Enrollment, Progress & Prerequisite Engine (A05, A06, A07)', () => {
  it('supports idempotent enrollment and blocks dependent course until prerequisite completed', async () => {
    const { app } = setup();
    const token = await loginLearner(app);

    // Course 2 requires Course 1
    const blockedCourse2 = await request(app)
      .post(`/api/v1/courses/${SEED_COURSES[1].id}/enroll`)
      .set('Authorization', `Bearer ${token}`);
    expect(blockedCourse2.status).toBe(403);
    expect(blockedCourse2.body.error.code).toBe('PREREQUISITE_NOT_MET');

    // Idempotent enrollment in Course 1
    const enr1 = await request(app)
      .post(`/api/v1/courses/${SEED_COURSES[0].id}/enroll`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'enroll-key-1');
    expect(enr1.status).toBe(201);

    const replay = await request(app)
      .post(`/api/v1/courses/${SEED_COURSES[0].id}/enroll`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'enroll-key-1');
    expect(replay.status).toBe(201);
    expect(replay.headers['x-idempotent-replay']).toBe('true');
    expect(replay.body.enrollment.id).toBe(enr1.body.enrollment.id);
  });

  it('enforces topic prerequisites, updates progress rollup, and unlocks dependent course upon 100%', async () => {
    const { app } = setup();
    const token = await loginLearner(app);
    const course1Id = SEED_COURSES[0].id;
    const lesson1 = SEED_LESSONS[0].id; // Topic 1
    const lesson2 = SEED_LESSONS[1].id; // Topic 1
    const lesson3 = SEED_LESSONS[2].id; // Topic 2 (requires Topic 1)

    await request(app)
      .post(`/api/v1/courses/${course1Id}/enroll`)
      .set('Authorization', `Bearer ${token}`);

    // Topic 2 lesson is initially locked
    const initialLearn = await request(app)
      .get(`/api/v1/courses/${course1Id}/learn`)
      .set('Authorization', `Bearer ${token}`);
    expect(initialLearn.status).toBe(200);
    expect(initialLearn.body.topics[0].unlocked).toBe(true);
    expect(initialLearn.body.topics[1].unlocked).toBe(false);

    const lockedAttempt = await request(app)
      .put(`/api/v1/courses/${course1Id}/lessons/${lesson3}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true });
    expect(lockedAttempt.status).toBe(403);
    expect(lockedAttempt.body.error.code).toBe('PREREQUISITE_NOT_MET');

    // Complete Topic 1 lessons -> unlocks Topic 2
    await request(app)
      .put(`/api/v1/courses/${course1Id}/lessons/${lesson1}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true, lastPositionSeconds: 420 });
    await request(app)
      .put(`/api/v1/courses/${course1Id}/lessons/${lesson2}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true, lastPositionSeconds: 300 });

    const midLearn = await request(app)
      .get(`/api/v1/courses/${course1Id}/learn`)
      .set('Authorization', `Bearer ${token}`);
    expect(midLearn.body.topics[1].unlocked).toBe(true);
    expect(midLearn.body.enrollment.progressPercent).toBe(67);

    // Complete Topic 2 lesson -> 100% COMPLETED
    const finalProg = await request(app)
      .put(`/api/v1/courses/${course1Id}/lessons/${lesson3}/progress`)
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true });
    expect(finalProg.status).toBe(200);
    expect(finalProg.body.enrollment.progressPercent).toBe(100);
    expect(finalProg.body.enrollment.status).toBe('COMPLETED');

    // Now Course 2 enrollment succeeds!
    const enrCourse2 = await request(app)
      .post(`/api/v1/courses/${SEED_COURSES[1].id}/enroll`)
      .set('Authorization', `Bearer ${token}`);
    expect(enrCourse2.status).toBe(201);
  });
});
