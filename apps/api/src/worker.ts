import { Worker } from 'bullmq';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { disconnectPrisma, getPrisma } from './lib/prisma.js';
import {
  getBullConnection,
  QUEUE_NAMES,
  type AiIndexJobPayload,
  type NotificationJobPayload,
} from './jobs/queues.js';

const prisma = getPrisma();
const connection = getBullConnection();

const notificationWorker = new Worker<NotificationJobPayload>(
  QUEUE_NAMES.NOTIFICATIONS,
  async (job) => {
    await prisma.notification.create({
      data: {
        userId: job.data.userId,
        type: job.data.type,
        title: job.data.title,
        body: job.data.body,
        metadataJson: (job.data.metadata ?? {}) as object,
      },
    });
    logger.info({ jobId: job.id, userId: job.data.userId }, 'Notification persisted');
  },
  { connection },
);

const aiIndexingWorker = new Worker<AiIndexJobPayload>(
  QUEUE_NAMES.AI_INDEXING,
  async (job) => {
    const course = await prisma.course.findUnique({
      where: { id: job.data.courseId },
      include: { topics: { include: { lessons: true } } },
    });
    if (!course) return;

    const lessons = course.topics.flatMap((t) =>
      t.lessons.map((l) => ({
        courseId: course.id,
        topicId: t.id,
        lessonId: l.id,
        title: l.title,
        content: l.contentMarkdown,
      })),
    );

    const res = await fetch(`${env.AI_SERVICE_URL}/v1/rag/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': env.INTERNAL_SERVICE_SECRET,
        'X-User-Id': course.authorId,
        'X-User-Role': 'COURSE_AUTHOR',
      },
      body: JSON.stringify({ courseId: course.id, courseTitle: course.title, lessons }),
    });
    if (!res.ok) {
      throw new Error(`AI ingest failed with status ${res.status}`);
    }
    logger.info({ courseId: course.id, lessonsCount: lessons.length }, 'Indexed course for RAG');
  },
  { connection },
);

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down EduSphere BullMQ worker');
  await Promise.allSettled([notificationWorker.close(), aiIndexingWorker.close(), disconnectPrisma()]);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

logger.info('EduSphere BullMQ workers started');
