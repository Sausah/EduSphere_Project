import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { DEMO_ACCOUNTS } from '../src/lib/demoAccounts.js';
import { MemoryDb } from '../src/lib/memoryDb.js';
import type { AiServiceClient } from '../src/modules/ai/ai.service.js';
import { MemoryAuthStore } from '../src/modules/auth/auth.store.js';

function createStubAiClient(): AiServiceClient {
  return {
    ragSearch: vi.fn().mockResolvedValue({
      items: [
        {
          chunk_id: 'ch-1',
          course_id: 'aaaa1111-1111-4111-8111-111111111111',
          topic_id: '10000001-1111-4111-8111-111111111111',
          lesson_id: '20000001-1111-4111-8111-111111111111',
          lesson_title: 'Designing Idempotent HTTP APIs',
          content: 'Persist idempotency keys inside the same database transaction.',
          score: 0.91,
        },
      ],
    }),
    tutorChat: vi.fn().mockResolvedValue({
      threadId: 'thread-tutor-1',
      answer: '[EduSphere AI Tutor] Persist idempotency keys inside the same transaction.',
      citations: [
        {
          courseId: 'aaaa1111-1111-4111-8111-111111111111',
          lessonId: '20000001-1111-4111-8111-111111111111',
          lessonTitle: 'Designing Idempotent HTTP APIs',
          score: 0.91,
        },
      ],
      provider: 'mock',
      model: 'edusphere-deterministic-v1',
    }),
    listMcpTools: vi.fn().mockResolvedValue({ tools: [] }),
    callMcpTool: vi.fn().mockResolvedValue({ ok: true }),
    runHitlWorkflow: vi.fn().mockResolvedValue({
      threadId: 'thread-hitl-1',
      status: 'PENDING_APPROVAL',
    }),
    resumeHitlWorkflow: vi.fn().mockResolvedValue({
      threadId: 'thread-hitl-1',
      status: 'APPROVED',
      resultMessage: 'Consequential action approved and executed.',
    }),
  };
}

function setup() {
  const memoryDb = new MemoryDb(true);
  const authStore = new MemoryAuthStore(true);
  const aiClient = createStubAiClient();
  const app = createApp({
    authStore,
    memoryDb,
    aiClient,
    readinessProbes: { postgres: async () => true, redis: async () => true },
  });
  return { app, aiClient };
}

async function loginAs(app: ReturnType<typeof createApp>, idx: number): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').send({
    email: DEMO_ACCOUNTS[idx].email,
    password: DEMO_ACCOUNTS[idx].password,
  });
  return res.body.accessToken as string;
}

describe('AI Gateway, RAG Search & HITL Approvals (A14, A15)', () => {
  it('proxies RAG search and Tutor chat with authenticated user context', async () => {
    const { app, aiClient } = setup();
    const learnerToken = await loginAs(app, 0);

    const search = await request(app)
      .post('/api/v1/ai/rag/search')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ query: 'idempotency keys', limit: 3 });
    expect(search.status).toBe(200);
    expect(search.body.items[0].lesson_title).toBe('Designing Idempotent HTTP APIs');

    const chat = await request(app)
      .post('/api/v1/ai/tutor/chat')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ query: 'Explain idempotency' });
    expect(chat.status).toBe(200);
    expect(chat.body.citations).toHaveLength(1);
    expect(aiClient.tutorChat).toHaveBeenCalled();
  });

  it('creates HITL approval request, blocks learner decision, and lets instructor approve + resume LangGraph', async () => {
    const { app, aiClient } = setup();
    const learnerToken = await loginAs(app, 0);
    const instructorToken = await loginAs(app, 1);

    const propRes = await request(app)
      .post('/api/v1/ai/workflows/propose')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        workflowType: 'GRADE_FEEDBACK_DRAFT',
        targetId: 'sub-99',
        summary: 'AI Draft Grade: 88/100 for Idempotency Design',
        proposedPayload: { score: 88 },
      });
    expect(propRes.status).toBe(201);
    const approvalId = propRes.body.approval.id as string;
    expect(propRes.body.approval.status).toBe('PENDING');
    expect(propRes.body.approval.requiredRole).toBe('INSTRUCTOR');

    // Learner cannot decide approvals
    const learnerDecide = await request(app)
      .post(`/api/v1/approvals/${approvalId}/decision`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ approved: true, note: 'Self approve' });
    expect(learnerDecide.status).toBe(403);

    // Instructor sees pending approval and approves it
    const queue = await request(app)
      .get('/api/v1/approvals')
      .set('Authorization', `Bearer ${instructorToken}`);
    expect(queue.status).toBe(200);
    expect(queue.body.items).toHaveLength(1);

    const approve = await request(app)
      .post(`/api/v1/approvals/${approvalId}/decision`)
      .set('Authorization', `Bearer ${instructorToken}`)
      .set('Idempotency-Key', 'approve-1')
      .send({ approved: true, note: 'Reviewed and approved' });
    expect(approve.status).toBe(200);
    expect(approve.body.approval.status).toBe('APPROVED');
    expect(approve.body.workflow.status).toBe('APPROVED');
    expect(aiClient.resumeHitlWorkflow).toHaveBeenCalled();

    // Duplicate decision on already-decided approval without idempotency key returns 409
    const duplicate = await request(app)
      .post(`/api/v1/approvals/${approvalId}/decision`)
      .set('Authorization', `Bearer ${instructorToken}`)
      .send({ approved: false });
    expect(duplicate.status).toBe(409);
  });
});
