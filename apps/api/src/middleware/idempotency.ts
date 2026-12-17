import type { PrismaClient } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import type { MemoryDb } from '../lib/memoryDb.js';

export interface IdempotencyStore {
  get(key: string, userId: string, method: string, path: string): Promise<{
    responseStatus: number;
    responseBody: unknown;
  } | null>;
  save(
    key: string,
    userId: string,
    method: string,
    path: string,
    responseStatus: number,
    responseBody: unknown,
  ): Promise<void>;
}

export function createIdempotencyStore(
  prisma: PrismaClient | null,
  memoryDb: MemoryDb | null,
): IdempotencyStore {
  if (memoryDb) {
    return {
      async get(key, userId, method, path) {
        const rec = memoryDb.idempotency.get(`${key}:${userId}:${method}:${path}`);
        return rec ? { responseStatus: rec.responseStatus, responseBody: rec.responseBody } : null;
      },
      async save(key, userId, method, path, responseStatus, responseBody) {
        memoryDb.idempotency.set(`${key}:${userId}:${method}:${path}`, {
          key,
          userId,
          method,
          path,
          responseStatus,
          responseBody,
          createdAt: new Date(),
        });
      },
    };
  }

  return {
    async get(key, userId, method, path) {
      const rec = await prisma!.idempotencyRecord.findUnique({
        where: { key_userId_method_path: { key, userId, method, path } },
      });
      return rec ? { responseStatus: rec.responseStatus, responseBody: rec.responseBody } : null;
    },
    async save(key, userId, method, path, responseStatus, responseBody) {
      await prisma!.idempotencyRecord.upsert({
        where: { key_userId_method_path: { key, userId, method, path } },
        update: {},
        create: {
          key,
          userId,
          method,
          path,
          responseStatus,
          responseBody: (responseBody ?? {}) as object,
        },
      });
    },
  };
}

export function idempotencyMiddleware(store: IdempotencyStore) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const key = req.header('idempotency-key');
    if (!key || !req.user) {
      next();
      return;
    }

    const existing = await store.get(key, req.user.sub, req.method, req.originalUrl);
    if (existing) {
      res.setHeader('X-Idempotent-Replay', 'true');
      res.status(existing.responseStatus).json(existing.responseBody);
      return;
    }

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        void store.save(key, req.user!.sub, req.method, req.originalUrl, res.statusCode, body);
      }
      return originalJson(body);
    }) as Response['json'];

    next();
  };
}
