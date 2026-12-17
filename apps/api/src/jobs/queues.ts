import { Queue, type ConnectionOptions } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export const QUEUE_NAMES = {
  CERTIFICATES: 'edusphere-certificates',
  NOTIFICATIONS: 'edusphere-notifications',
  AI_INDEXING: 'edusphere-ai-indexing',
} as const;

export interface NotificationJobPayload {
  userId: string;
  type: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}

export interface AiIndexJobPayload {
  courseId: string;
  lessonId?: string;
}

export interface JobDispatcher {
  enqueueNotification(payload: NotificationJobPayload): Promise<void>;
  enqueueAiIndexing(payload: AiIndexJobPayload): Promise<void>;
  close(): Promise<void>;
}

export function getBullConnection(): ConnectionOptions {
  const parsed = new URL(env.REDIS_URL);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    password: parsed.password || undefined,
    maxRetriesPerRequest: null,
  };
}

export class BullMqJobDispatcher implements JobDispatcher {
  private readonly notificationQueue: Queue;
  private readonly aiIndexQueue: Queue;

  constructor() {
    const connection = getBullConnection();
    this.notificationQueue = new Queue(QUEUE_NAMES.NOTIFICATIONS, { connection });
    this.aiIndexQueue = new Queue(QUEUE_NAMES.AI_INDEXING, { connection });
  }

  async enqueueNotification(payload: NotificationJobPayload): Promise<void> {
    await this.notificationQueue.add('notify', payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: 100,
    });
  }

  async enqueueAiIndexing(payload: AiIndexJobPayload): Promise<void> {
    await this.aiIndexQueue.add('index-course', payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
    });
  }

  async close(): Promise<void> {
    await Promise.allSettled([this.notificationQueue.close(), this.aiIndexQueue.close()]);
  }
}

export class InProcessJobDispatcher implements JobDispatcher {
  constructor(
    private readonly onNotification: (payload: NotificationJobPayload) => Promise<void>,
    private readonly onAiIndex?: (payload: AiIndexJobPayload) => Promise<void>,
  ) {}

  async enqueueNotification(payload: NotificationJobPayload): Promise<void> {
    await this.onNotification(payload);
  }

  async enqueueAiIndexing(payload: AiIndexJobPayload): Promise<void> {
    if (this.onAiIndex) {
      await this.onAiIndex(payload);
    } else {
      logger.debug({ payload }, 'In-process AI indexing skipped (no handler)');
    }
  }

  async close(): Promise<void> {
    // No-op for in-process dispatcher
  }
}
