import { paginationSchema, UserRole } from '@edusphere/shared';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { authenticate, requireRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { OperationsService } from './operations.service.js';

export function createOperationsRouter(
  opsService: OperationsService,
  idempotency: RequestHandler,
): Router {
  const router = Router();

  // Certificates (A11)
  router.post(
    '/courses/:courseId/certificate',
    authenticate,
    idempotency,
    async (req, res, next) => {
      try {
        const certificate = await opsService.issueCertificate(
          req.user!.sub,
          String(req.params.courseId),
        );
        res.status(201).json({ certificate });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/certificates/my', authenticate, async (req, res, next) => {
    try {
      const items = await opsService.listMyCertificates(req.user!.sub);
      res.status(200).json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/certificates/verify/:code', async (req, res, next) => {
    try {
      const verification = await opsService.verifyCertificate(String(req.params.code));
      res.status(200).json({ verification });
    } catch (err) {
      next(err);
    }
  });

  // Notifications (A12)
  router.get(
    '/notifications',
    authenticate,
    validate({ query: paginationSchema }),
    async (req, res, next) => {
      try {
        const q = req.query as unknown as z.infer<typeof paginationSchema>;
        const result = await opsService.listNotifications(req.user!.sub, q.page, q.limit);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch('/notifications/:id/read', authenticate, async (req, res, next) => {
    try {
      const notification = await opsService.markNotificationRead(
        req.user!.sub,
        String(req.params.id),
      );
      res.status(200).json({ notification });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/read-all', authenticate, async (req, res, next) => {
    try {
      await opsService.markAllNotificationsRead(req.user!.sub);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Analytics & Admin Reporting (A13)
  router.get(
    '/analytics/overview',
    authenticate,
    requireRoles(UserRole.INSTRUCTOR, UserRole.ADMIN),
    async (_req, res, next) => {
      try {
        const overview = await opsService.getAnalyticsOverview();
        res.status(200).json(overview);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/reports/admin/export',
    authenticate,
    requireRoles(UserRole.ADMIN),
    async (req, res, next) => {
      try {
        const format = String(req.query.format ?? 'json').toLowerCase();
        if (format === 'csv') {
          const csv = await opsService.exportAdminCsvReport();
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="edusphere-report.csv"');
          res.status(200).send(csv);
          return;
        }
        const overview = await opsService.getAnalyticsOverview();
        res.status(200).json(overview);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/audit-logs',
    authenticate,
    requireRoles(UserRole.ADMIN),
    validate({ query: paginationSchema }),
    async (req, res, next) => {
      try {
        const q = req.query as unknown as z.infer<typeof paginationSchema>;
        const result = await opsService.listAuditLogs(q.page, q.limit);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
