import {
  courseFilterSchema,
  createCourseSchema,
  createLessonSchema,
  createTopicSchema,
  updateCourseSchema,
  updateLessonSchema,
  UserRole,
} from '@edusphere/shared';
import { Router } from 'express';
import type { z } from 'zod';
import { authenticate, optionalAuthenticate, requireRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { CourseService } from './course.service.js';

export function createCoursesRouter(courseService: CourseService): Router {
  const router = Router();

  router.get(
    '/courses',
    optionalAuthenticate,
    validate({ query: courseFilterSchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof courseFilterSchema>;
        const result = await courseService.listCourses(query, req.user?.role);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/courses/:id', optionalAuthenticate, async (req, res, next) => {
    try {
      const course = await courseService.getCourse(String(req.params.id), req.user?.role);
      res.status(200).json({ course });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/courses',
    authenticate,
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    validate({ body: createCourseSchema }),
    async (req, res, next) => {
      try {
        const course = await courseService.createCourse(req.user!.sub, req.body);
        res.status(201).json({ course });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/courses/:id',
    authenticate,
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    validate({ body: updateCourseSchema }),
    async (req, res, next) => {
      try {
        const course = await courseService.updateCourse(
          String(req.params.id),
          req.user!.sub,
          req.user!.role,
          req.body,
        );
        res.status(200).json({ course });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/courses/:courseId/topics',
    authenticate,
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    validate({ body: createTopicSchema }),
    async (req, res, next) => {
      try {
        const topic = await courseService.addTopic(
          String(req.params.courseId),
          req.user!.sub,
          req.user!.role,
          req.body,
        );
        res.status(201).json({ topic });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/topics/:topicId/lessons',
    authenticate,
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    validate({ body: createLessonSchema }),
    async (req, res, next) => {
      try {
        const lesson = await courseService.addLesson(
          String(req.params.topicId),
          req.user!.sub,
          req.user!.role,
          req.body,
        );
        res.status(201).json({ lesson });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/lessons/:lessonId', optionalAuthenticate, async (req, res, next) => {
    try {
      const lesson = await courseService.getLesson(String(req.params.lessonId), req.user?.role);
      res.status(200).json({ lesson });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/lessons/:lessonId',
    authenticate,
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    validate({ body: updateLessonSchema }),
    async (req, res, next) => {
      try {
        const lesson = await courseService.updateLesson(
          String(req.params.lessonId),
          req.user!.sub,
          req.user!.role,
          req.body,
        );
        res.status(200).json({ lesson });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
