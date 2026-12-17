import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('Health & Readiness Endpoints', () => {
  it('GET /healthz returns 200 with requestId header', async () => {
    const app = createApp({
      readinessProbes: { postgres: async () => true, redis: async () => true },
    });

    const res = await request(app).get('/healthz').set('X-Request-Id', 'req-test-123');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('req-test-123');
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'edusphere-api',
      requestId: 'req-test-123',
    });
  });

  it('GET /readyz returns 200 when postgres and redis probes pass', async () => {
    const app = createApp({
      readinessProbes: { postgres: async () => true, redis: async () => true },
    });

    const res = await request(app).get('/api/v1/readyz');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ready',
      checks: { postgres: true, redis: true },
    });
  });

  it('GET /readyz returns 503 when a dependency probe fails', async () => {
    const app = createApp({
      readinessProbes: { postgres: async () => true, redis: async () => false },
    });

    const res = await request(app).get('/readyz');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({
      status: 'degraded',
      checks: { postgres: true, redis: false },
      error: { code: 'SERVICE_UNAVAILABLE' },
    });
  });

  it('returns structured 404 error with requestId for unknown routes', async () => {
    const app = createApp({
      readinessProbes: { postgres: async () => true, redis: async () => true },
    });

    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.requestId).toBeTruthy();
  });
});
