import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { DEMO_ACCOUNTS } from '../src/lib/demoAccounts.js';
import { MemoryDb } from '../src/lib/memoryDb.js';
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

async function loginAs(app: ReturnType<typeof createApp>, index: number): Promise<string> {
  const demo = DEMO_ACCOUNTS[index];
  const res = await request(app).post('/api/v1/auth/login').send({
    email: demo.email,
    password: demo.password,
  });
  return res.body.accessToken as string;
}

describe('Course Authoring, Publishing & Content Management (A03, A04)', () => {
  it('hides draft courses from learners/anonymous users but shows them to course authors', async () => {
    const { app } = setup();

    const anonRes = await request(app).get('/api/v1/courses');
    expect(anonRes.status).toBe(200);
    expect(anonRes.body.items.every((c: { status: string }) => c.status === 'PUBLISHED')).toBe(true);
    expect(anonRes.body.items).toHaveLength(2);

    const authorToken = await loginAs(app, 2); // COURSE_AUTHOR
    const authorRes = await request(app)
      .get('/api/v1/courses')
      .set('Authorization', `Bearer ${authorToken}`);
    expect(authorRes.status).toBe(200);
    expect(authorRes.body.items).toHaveLength(3);
  });

  it('prevents learners from creating courses and walks Course Author through create -> topic -> lesson -> publish', async () => {
    const { app } = setup();
    const learnerToken = await loginAs(app, 0);
    const authorToken = await loginAs(app, 2);

    const forbidden = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        title: 'Unauthorized Course',
        description: 'Learners should never create courses',
      });
    expect(forbidden.status).toBe(403);

    // Create draft course
    const created = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        title: 'Observability in Production',
        description: 'OpenTelemetry tracing, Pino structured logs, and Prometheus metrics.',
        category: 'DevOps',
        level: 'Intermediate',
      });
    expect(created.status).toBe(201);
    const courseId = created.body.course.id as string;
    expect(created.body.course.status).toBe('DRAFT');

    // Publishing empty course must fail validation
    const emptyPub = await request(app)
      .patch(`/api/v1/courses/${courseId}`)
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ status: 'PUBLISHED' });
    expect(emptyPub.status).toBe(400);

    // Add topic + video and document lessons
    const topicRes = await request(app)
      .post(`/api/v1/courses/${courseId}/topics`)
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ title: 'Topic 1: Structured Logging', description: 'Pino & Request IDs' });
    expect(topicRes.status).toBe(201);
    const topicId = topicRes.body.topic.id as string;

    const docLesson = await request(app)
      .post(`/api/v1/topics/${topicId}/lessons`)
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        title: 'Request ID Propagation',
        type: 'DOCUMENT',
        contentMarkdown: '# Request IDs\nAttach X-Request-Id across API and AI services.',
        durationSeconds: 300,
      });
    expect(docLesson.status).toBe(201);

    const videoLesson = await request(app)
      .post(`/api/v1/topics/${topicId}/lessons`)
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        title: 'Live Trace Walkthrough',
        type: 'VIDEO',
        videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
        durationSeconds: 240,
      });
    expect(videoLesson.status).toBe(201);

    // Publish course -> REVIEW -> PUBLISHED
    const reviewRes = await request(app)
      .patch(`/api/v1/courses/${courseId}`)
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ status: 'REVIEW' });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.course.status).toBe('REVIEW');

    const pubRes = await request(app)
      .patch(`/api/v1/courses/${courseId}`)
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ status: 'PUBLISHED' });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.course.status).toBe('PUBLISHED');
    expect(pubRes.body.course.lessonCount).toBe(2);
  });
});
