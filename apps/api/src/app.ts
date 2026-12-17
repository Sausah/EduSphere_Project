import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { allowedOrigins, env } from './config/env.js';
import { logger } from './config/logger.js';
import { MemoryDb } from './lib/memoryDb.js';
import { getPrisma } from './lib/prisma.js';
import {
  BullMqJobDispatcher,
  InProcessJobDispatcher,
  type JobDispatcher,
} from './jobs/queues.js';
import { createIdempotencyStore, idempotencyMiddleware } from './middleware/idempotency.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createAiRouter } from './modules/ai/ai.router.js';
import {
  AiGatewayService,
  HttpAiServiceClient,
  type AiServiceClient,
} from './modules/ai/ai.service.js';
import {
  MemoryAiApprovalStore,
  PrismaAiApprovalStore,
} from './modules/ai/ai.store.js';
import { createAssessmentsRouter } from './modules/assessments/assessment.router.js';
import { AssessmentService } from './modules/assessments/assessment.service.js';
import {
  MemoryAssessmentStore,
  PrismaAssessmentStore,
} from './modules/assessments/assessment.store.js';
import { createAuthRouter } from './modules/auth/auth.router.js';
import { AuthService } from './modules/auth/auth.service.js';
import {
  MemoryAuthStore,
  PrismaAuthStore,
  type AuthStore,
} from './modules/auth/auth.store.js';
import { createCoursesRouter } from './modules/courses/course.router.js';
import { CourseService } from './modules/courses/course.service.js';
import {
  MemoryCourseStore,
  PrismaCourseStore,
  type CourseStore,
} from './modules/courses/course.store.js';
import { createHealthRouter, type ReadinessProbes } from './modules/health/health.router.js';
import { createLearningRouter } from './modules/learning/learning.router.js';
import { LearningService } from './modules/learning/learning.service.js';
import {
  MemoryLearningStore,
  PrismaLearningStore,
} from './modules/learning/learning.store.js';
import { createOperationsRouter } from './modules/operations/operations.router.js';
import { OperationsService } from './modules/operations/operations.service.js';
import {
  MemoryOperationsStore,
  PrismaOperationsStore,
} from './modules/operations/operations.store.js';
import { createUsersRouter } from './modules/users/users.router.js';

export interface AppOptions {
  readinessProbes?: ReadinessProbes;
  authStore?: AuthStore;
  courseStore?: CourseStore;
  memoryDb?: MemoryDb;
  jobDispatcher?: JobDispatcher;
  aiClient?: AiServiceClient;
}

export function createApp(options: AppOptions = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as express.Request).requestId,
      customProps: (req) => ({ requestId: (req as express.Request).requestId }),
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  const useMemory = env.EDUSPHERE_STORE_MODE === 'memory' || Boolean(options.memoryDb);
  const memoryDb = options.memoryDb ?? (useMemory ? new MemoryDb(true) : null);

  const prisma = memoryDb ? null : getPrisma();
  const authStore =
    options.authStore ??
    (memoryDb ? new MemoryAuthStore(true) : new PrismaAuthStore(prisma!));
  const courseStore =
    options.courseStore ??
    (memoryDb ? new MemoryCourseStore(memoryDb) : new PrismaCourseStore(prisma!));
  const learningStore = memoryDb
    ? new MemoryLearningStore(memoryDb)
    : new PrismaLearningStore(prisma!);
  const assessmentStore = memoryDb
    ? new MemoryAssessmentStore(memoryDb, authStore)
    : new PrismaAssessmentStore(prisma!);
  const opsStore = memoryDb
    ? new MemoryOperationsStore(memoryDb, authStore)
    : new PrismaOperationsStore(prisma!);
  const approvalStore = memoryDb
    ? new MemoryAiApprovalStore(memoryDb)
    : new PrismaAiApprovalStore(prisma!);
  const aiClient = options.aiClient ?? new HttpAiServiceClient();
  const jobDispatcher =
    options.jobDispatcher ??
    (memoryDb
      ? new InProcessJobDispatcher(async (payload) => {
          await opsStore.createNotification(payload);
        })
      : new BullMqJobDispatcher());
  const idempotency = idempotencyMiddleware(createIdempotencyStore(prisma, memoryDb));

  const authService = new AuthService(authStore);
  const courseService = new CourseService(courseStore);
  const learningService = new LearningService(learningStore, courseStore);
  const assessmentService = new AssessmentService(assessmentStore, learningStore, courseStore);
  const opsService = new OperationsService(
    opsStore,
    learningStore,
    assessmentStore,
    courseStore,
    jobDispatcher,
  );
  const aiService = new AiGatewayService(aiClient, approvalStore, authStore, jobDispatcher);

  const healthRouter = createHealthRouter(options.readinessProbes);
  app.use('/', healthRouter);
  app.use('/api/v1', healthRouter);

  app.use('/api/v1/auth', createAuthRouter(authService));
  app.use('/api/v1/users', createUsersRouter(authStore));
  app.use('/api/v1', createCoursesRouter(courseService));
  app.use('/api/v1', createLearningRouter(learningService, idempotency));
  app.use('/api/v1', createAssessmentsRouter(assessmentService, idempotency));
  app.use('/api/v1', createOperationsRouter(opsService, idempotency));
  app.use('/api/v1', createAiRouter(aiService, idempotency));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
