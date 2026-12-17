import { Router } from 'express';
import { ApiErrorCode } from '@edusphere/shared';
import { checkPostgres } from '../../lib/dbCheck.js';
import { getRedis } from '../../lib/redis.js';

export interface ReadinessProbes {
  postgres: () => Promise<boolean>;
  redis: () => Promise<boolean>;
}

const defaultProbes: ReadinessProbes = {
  postgres: checkPostgres,
  redis: async () => {
    try {
      const redis = getRedis();
      if (redis.status === 'wait') {
        await redis.connect();
      }
      const pong = await redis.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  },
};

export function createHealthRouter(probes: ReadinessProbes = defaultProbes): Router {
  const router = Router();

  router.get('/healthz', (req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'edusphere-api',
      uptimeSeconds: Math.floor(process.uptime()),
      requestId: req.requestId,
    });
  });

  router.get('/readyz', async (req, res) => {
    const [pgOk, redisOk] = await Promise.all([probes.postgres(), probes.redis()]);
    const ready = pgOk && redisOk;

    if (!ready) {
      res.status(503).json({
        status: 'degraded',
        checks: { postgres: pgOk, redis: redisOk },
        error: {
          code: ApiErrorCode.SERVICE_UNAVAILABLE,
          message: 'One or more backing dependencies are unavailable',
          requestId: req.requestId,
        },
      });
      return;
    }

    res.status(200).json({
      status: 'ready',
      checks: { postgres: true, redis: true },
      requestId: req.requestId,
    });
  });

  return router;
}
