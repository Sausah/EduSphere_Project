import {
  approvalDecisionSchema,
  mcpCallSchema,
  proposeWorkflowSchema,
  ragSearchSchema,
  tutorChatSchema,
  UserRole,
} from '@edusphere/shared';
import { Router, type RequestHandler } from 'express';
import { authenticate, requireRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { AiGatewayService } from './ai.service.js';

export function createAiRouter(
  aiService: AiGatewayService,
  idempotency: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/ai/rag/search',
    authenticate,
    validate({ body: ragSearchSchema }),
    async (req, res, next) => {
    try {
      const result = await aiService.ragSearch(req.user!.sub, req.user!.role, req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/ai/tutor/chat',
    authenticate,
    validate({ body: tutorChatSchema }),
    async (req, res, next) => {
    try {
      const result = await aiService.tutorChat(req.user!.sub, req.user!.role, req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/ai/mcp/tools', authenticate, async (req, res, next) => {
    try {
      const result = await aiService.listMcpTools(req.user!.sub, req.user!.role);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/ai/mcp/tools/call',
    authenticate,
    validate({ body: mcpCallSchema }),
    async (req, res, next) => {
    try {
      const result = await aiService.callMcpTool(req.user!.sub, req.user!.role, req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/ai/workflows/propose',
    authenticate,
    validate({ body: proposeWorkflowSchema }),
    async (req, res, next) => {
      try {
        const approval = await aiService.proposeWorkflow(req.user!.sub, req.user!.role, req.body);
        res.status(201).json({ approval });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/approvals',
    authenticate,
    requireRoles(
      UserRole.INSTRUCTOR,
      UserRole.COURSE_AUTHOR,
      UserRole.ASSESSOR,
      UserRole.ADMIN,
    ),
    async (req, res, next) => {
      try {
        const items = await aiService.listApprovals(req.user!.role);
        res.status(200).json({ items });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/approvals/:id/decision',
    authenticate,
    requireRoles(
      UserRole.INSTRUCTOR,
      UserRole.COURSE_AUTHOR,
      UserRole.ASSESSOR,
      UserRole.ADMIN,
    ),
    idempotency,
    validate({ body: approvalDecisionSchema }),
    async (req, res, next) => {
      try {
        const result = await aiService.decideApproval(
          String(req.params.id),
          req.user!.sub,
          req.user!.role,
          req.body,
          req.requestId,
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
