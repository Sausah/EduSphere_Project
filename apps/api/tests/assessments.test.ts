import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { DEMO_ACCOUNTS } from '../src/lib/demoAccounts.js';
import { MemoryDb } from '../src/lib/memoryDb.js';
import { SEED_ASSIGNMENT, SEED_COURSES, SEED_QUIZ } from '../src/lib/seedData.js';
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

describe('MCQ Assessments, Attempt Limits, Submissions & Rubric Grading (A08, A09, A10)', () => {
  it('hides correctIndex before submission, scores MCQs server-side, and enforces maxAttempts', async () => {
    const { app } = setup();
    const learnerToken = await loginAs(app, 0);
    const courseId = SEED_COURSES[0].id;

    await request(app)
      .post(`/api/v1/courses/${courseId}/enroll`)
      .set('Authorization', `Bearer ${learnerToken}`);

    const quizList = await request(app)
      .get(`/api/v1/courses/${courseId}/quizzes`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(quizList.status).toBe(200);
    expect(quizList.body.items[0].questions[0].correctIndex).toBeUndefined();

    // Attempt 1 (wrong answers -> 0%, failed)
    const a1 = await request(app)
      .post(`/api/v1/quizzes/${SEED_QUIZ.id}/attempts`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ answers: [0, 1] });
    expect(a1.status).toBe(201);
    expect(a1.body.attempt.scorePercent).toBe(0);
    expect(a1.body.attempt.passed).toBe(false);
    expect(a1.body.attempt.explanations).toHaveLength(2);

    // Attempt 2 (correct answers -> 100%, passed)
    const a2 = await request(app)
      .post(`/api/v1/quizzes/${SEED_QUIZ.id}/attempts`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ answers: [1, 0] });
    expect(a2.status).toBe(201);
    expect(a2.body.attempt.scorePercent).toBe(100);
    expect(a2.body.attempt.passed).toBe(true);

    // Attempt 3 (allowed, maxAttempts = 3)
    const a3 = await request(app)
      .post(`/api/v1/quizzes/${SEED_QUIZ.id}/attempts`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ answers: [1, 0] });
    expect(a3.status).toBe(201);

    // Attempt 4 -> blocked with ATTEMPT_LIMIT_REACHED
    const a4 = await request(app)
      .post(`/api/v1/quizzes/${SEED_QUIZ.id}/attempts`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ answers: [1, 0] });
    expect(a4.status).toBe(403);
    expect(a4.body.error.code).toBe('ATTEMPT_LIMIT_REACHED');
  });

  it('handles assignment submission, rubric score bounds, and instructor grading release', async () => {
    const { app } = setup();
    const learnerToken = await loginAs(app, 0);
    const instructorToken = await loginAs(app, 1);

    await request(app)
      .post(`/api/v1/courses/${SEED_COURSES[0].id}/enroll`)
      .set('Authorization', `Bearer ${learnerToken}`);

    const subRes = await request(app)
      .post(`/api/v1/assignments/${SEED_ASSIGNMENT.id}/submissions`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .set('Idempotency-Key', 'sub-1')
      .send({
        contentText:
          'We store idempotency keys keyed by userId, method, and path inside a Prisma transaction and emit BullMQ jobs.',
      });
    expect(subRes.status).toBe(201);
    const submissionId = subRes.body.submission.id as string;

    // Learner cannot grade
    const learnerGrade = await request(app)
      .post(`/api/v1/submissions/${submissionId}/evaluate`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        criterionScores: [
          { criterionId: SEED_ASSIGNMENT.rubric.criteria[0].id, score: 45 },
          { criterionId: SEED_ASSIGNMENT.rubric.criteria[1].id, score: 45 },
        ],
        feedback: 'Self grading attempt',
        release: true,
      });
    expect(learnerGrade.status).toBe(403);

    // Exceeding criterion maxPoints fails validation
    const invalidScore = await request(app)
      .post(`/api/v1/submissions/${submissionId}/evaluate`)
      .set('Authorization', `Bearer ${instructorToken}`)
      .send({
        criterionScores: [
          { criterionId: SEED_ASSIGNMENT.rubric.criteria[0].id, score: 99 },
          { criterionId: SEED_ASSIGNMENT.rubric.criteria[1].id, score: 40 },
        ],
        feedback: 'Score too high',
        release: true,
      });
    expect(invalidScore.status).toBe(400);

    // Valid instructor evaluation & release
    const evalRes = await request(app)
      .post(`/api/v1/submissions/${submissionId}/evaluate`)
      .set('Authorization', `Bearer ${instructorToken}`)
      .send({
        criterionScores: [
          { criterionId: SEED_ASSIGNMENT.rubric.criteria[0].id, score: 46, comment: 'Solid TX boundary' },
          { criterionId: SEED_ASSIGNMENT.rubric.criteria[1].id, score: 44, comment: 'Good retry design' },
        ],
        feedback: 'Well-structured architecture design.',
        release: true,
      });
    expect(evalRes.status).toBe(200);
    expect(evalRes.body.evaluation.totalScore).toBe(90);
    expect(evalRes.body.evaluation.maxScore).toBe(100);

    // Learner sees released evaluation
    const mySubs = await request(app)
      .get(`/api/v1/assignments/${SEED_ASSIGNMENT.id}/submissions/my`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(mySubs.status).toBe(200);
    expect(mySubs.body.items[0].status).toBe('GRADED');
    expect(mySubs.body.items[0].evaluation.totalScore).toBe(90);
  });
});
