import { loginSchema, registerSchema } from '@edusphere/shared';
import { Router, type Response } from 'express';
import { env } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { AuthService } from './auth.service.js';

export const REFRESH_COOKIE_NAME = 'edusphere_refresh';

function setRefreshCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/v1/auth',
    expires: expiresAt,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/v1/auth',
  });
}

export function createAuthRouter(authService: AuthService): Router {
  const router = Router();

  router.post('/register', validate({ body: registerSchema }), async (req, res, next) => {
    try {
      const result = await authService.register(req.body, req.requestId);
      setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
      res.status(201).json(result.session);
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', validate({ body: loginSchema }), async (req, res, next) => {
    try {
      const result = await authService.login(req.body, req.requestId);
      setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
      res.status(200).json(result.session);
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', async (req, res, next) => {
    try {
      const rawCookie = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const result = await authService.refresh(rawCookie, req.requestId);
      setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
      res.status(200).json(result.session);
    } catch (err) {
      clearRefreshCookie(res);
      next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const rawCookie = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await authService.logout(rawCookie, req.requestId);
      clearRefreshCookie(res);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      const user = await authService.getMe(req.user!.sub);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
