import {
  createAssignmentSchema,
  createQuizSchema,
  evaluateSubmissionSchema,
  paginationSchema,
  submitAssignmentSchema,
  submitQuizSchema,
  UserRole,
} from '@edusphere/shared';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { authenticate, requireRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { AssessmentService } from './assessment.service.js';

export function createAssessmentsRouter(
  assessmentService: AssessmentService,
  idempotency: RequestHandler,
): Router {
  const router = Router();

  router.get('/courses/:courseId/quizzes', authenticate, async (req, res, next) => {
    try {
      const items = await assessmentService.listQuizzes(String(req.params.courseId));
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/courses/:courseId/quizzes',
    authenticate,
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    validate({ body: createQuizSchema }),
    async (req, res, next) => {
      try {
        const quiz = await assessmentService.createQuiz(String(req.params.courseId), req.body);
        res.status(201).json({ quiz });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/quizzes/:quizId/attempts',
    authenticate,
    idempotency,
    validate({ body: submitQuizSchema }),
    async (req, res, next) => {
      try {
        const attempt = await assessmentService.submitQuizAttempt(
          req.user!.sub,
          String(req.params.quizId),
          req.body,
        );
        res.status(201).json({ attempt });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/quizzes/:quizId/attempts/my', authenticate, async (req, res, next) => {
    try {
      const items = await assessmentService.listMyAttempts(
        req.user!.sub,
        String(req.params.quizId),
      );
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/courses/:courseId/assignments', authenticate, async (req, res, next) => {
    try {
      const items = await assessmentService.listAssignments(String(req.params.courseId));
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/courses/:courseId/assignments',
    authenticate,
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    validate({ body: createAssignmentSchema }),
    async (req, res, next) => {
      try {
        const assignment = await assessmentService.createAssignment(
          String(req.params.courseId),
          req.body,
        );
        res.status(201).json({ assignment });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/assignments/:assignmentId/submissions',
    authenticate,
    idempotency,
    validate({ body: submitAssignmentSchema }),
    async (req, res, next) => {
      try {
        const submission = await assessmentService.submitAssignment(
          req.user!.sub,
          String(req.params.assignmentId),
          req.body,
        );
        res.status(201).json({ submission });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/assignments/:assignmentId/submissions/my',
    authenticate,
    async (req, res, next) => {
      try {
        const items = await assessmentService.listMySubmissions(
          req.user!.sub,
          String(req.params.assignmentId),
        );
        res.status(200).json({ items });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/grading/queue',
    authenticate,
    requireRoles(UserRole.INSTRUCTOR, UserRole.ASSESSOR, UserRole.ADMIN),
    validate({ query: paginationSchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof paginationSchema>;
        const result = await assessmentService.listGradingQueue(query.page, query.limit);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/submissions/:submissionId/evaluate',
    authenticate,
    requireRoles(UserRole.INSTRUCTOR, UserRole.ASSESSOR, UserRole.ADMIN),
    validate({ body: evaluateSubmissionSchema }),
    async (req, res, next) => {
      try {
        const evaluation = await assessmentService.evaluateSubmission(
          req.user!.sub,
          String(req.params.submissionId),
          req.body,
        );
        res.status(200).json({ evaluation });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
