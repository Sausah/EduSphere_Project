import {
  addPrerequisiteSchema,
  updateLessonProgressSchema,
  UserRole,
} from '@edusphere/shared';
import { Router, type RequestHandler } from 'express';
import { authenticate, requireRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { LearningService } from './learning.service.js';

export function createLearningRouter(
  learningService: LearningService,
  idempotency: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/courses/:courseId/enroll',
    authenticate,
    idempotency,
    async (req, res, next) => {
      try {
        const enrollment = await learningService.enroll(
          req.user!.sub,
          String(req.params.courseId),
        );
        res.status(201).json({ enrollment });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/enrollments/my', authenticate, async (req, res, next) => {
    try {
      const enrollments = await learningService.listMyEnrollments(req.user!.sub);
      res.status(200).json({ items: enrollments });
    } catch (err) {
      next(err);
    }
  });

  router.get('/courses/:courseId/learn', authenticate, async (req, res, next) => {
    try {
      const state = await learningService.getCourseLearningState(
        req.user!.sub,
        String(req.params.courseId),
      );
      res.status(200).json(state);
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/courses/:courseId/lessons/:lessonId/progress',
    authenticate,
    validate({ body: updateLessonProgressSchema }),
    async (req, res, next) => {
      try {
        const result = await learningService.updateLessonProgress(
          req.user!.sub,
          String(req.params.courseId),
          String(req.params.lessonId),
          req.body,
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/prerequisites',
    authenticate,
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    validate({ body: addPrerequisiteSchema }),
    async (req, res, next) => {
      try {
        await learningService.addPrerequisite(req.body);
        res.status(201).json({ ok: true });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/courses/:courseId/prerequisites', async (req, res, next) => {
    try {
      const prerequisites = await learningService.getCoursePrerequisites(
        String(req.params.courseId),
      );
      res.status(200).json({ items: prerequisites });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
