import { ApiErrorCode, paginationSchema, UserRole } from '@edusphere/shared';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { authenticate, requireRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { AuthStore } from '../auth/auth.store.js';

const listUsersQuerySchema = paginationSchema.extend({
  role: z.nativeEnum(UserRole).optional(),
});

const updateRoleBodySchema = z.object({
  role: z.nativeEnum(UserRole),
});

export function createUsersRouter(store: AuthStore): Router {
  const router = Router();

  router.use(authenticate);

  router.get(
    '/',
    requireRoles(UserRole.ADMIN),
    validate({ query: listUsersQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof listUsersQuerySchema>;
        const { items, total } = await store.listUsers({
          page: query.page,
          limit: query.limit,
          role: query.role,
          search: query.search,
        });
        res.status(200).json({
          items: items.map((u) => ({
            id: u.id,
            email: u.email,
            fullName: u.fullName,
            role: u.role,
            isActive: u.isActive,
            createdAt: u.createdAt.toISOString(),
          })),
          meta: {
            page: query.page,
            limit: query.limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / query.limit)),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:id/role',
    requireRoles(UserRole.ADMIN),
    validate({ body: updateRoleBodySchema }),
    async (req, res, next) => {
      try {
        const updated = await store.updateUserRole(String(req.params.id), req.body.role);
        if (!updated) {
          throw new AppError(404, ApiErrorCode.NOT_FOUND, 'User not found');
        }
        await store.recordAuditLog({
          actorId: req.user!.sub,
          action: 'USER_ROLE_UPDATED',
          resourceType: 'User',
          resourceId: updated.id,
          requestId: req.requestId,
          metadata: { newRole: updated.role },
        });
        res.status(200).json({
          user: {
            id: updated.id,
            email: updated.email,
            fullName: updated.fullName,
            role: updated.role,
            isActive: updated.isActive,
            createdAt: updated.createdAt.toISOString(),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // Role-gated endpoints verifying backend RBAC enforcement across all 5 roles
  router.get('/portal/learner', requireRoles(UserRole.LEARNER, UserRole.ADMIN), (req, res) => {
    res.status(200).json({ portal: 'learner', role: req.user!.role });
  });
  router.get(
    '/portal/instructor',
    requireRoles(UserRole.INSTRUCTOR, UserRole.ADMIN),
    (req, res) => {
      res.status(200).json({ portal: 'instructor', role: req.user!.role });
    },
  );
  router.get(
    '/portal/author',
    requireRoles(UserRole.COURSE_AUTHOR, UserRole.ADMIN),
    (req, res) => {
      res.status(200).json({ portal: 'course_author', role: req.user!.role });
    },
  );
  router.get('/portal/assessor', requireRoles(UserRole.ASSESSOR, UserRole.ADMIN), (req, res) => {
    res.status(200).json({ portal: 'assessor', role: req.user!.role });
  });
  router.get('/portal/admin', requireRoles(UserRole.ADMIN), (req, res) => {
    res.status(200).json({ portal: 'admin', role: req.user!.role });
  });

  return router;
}
